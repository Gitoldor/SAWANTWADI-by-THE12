import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 10000);
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
const CF_DATABASE_ID = process.env.CF_DATABASE_ID;
const CF_API_TOKEN = process.env.CF_API_TOKEN;
const AUTH_SESSION_SECRET = process.env.AUTH_SESSION_SECRET || "";
let shareActivitySchemaPromise = null;

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization",
  "Cache-Control": "no-store"
};

function send(res, status, body) {
  res.writeHead(status, { ...headers, "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function verifyAccessCredential(credential) {
  if (typeof credential !== "string" || credential.length < 100 || credential.length > 12000) return null;
  const response = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential));
  if (!response.ok) return null;
  const identity = await response.json();
  const expectedClientId = "89011073863-98b4vrionc2nvimj6ffec9b99qi6qjdt.apps.googleusercontent.com";
  if (identity.aud !== expectedClientId || identity.email_verified !== "true" ||
      !identity.email || !identity.sub || Number(identity.exp) * 1000 <= Date.now()) return null;
  return { email: String(identity.email).trim().toLowerCase() };
}


function createAppSession(email) {
  if (!AUTH_SESSION_SECRET || AUTH_SESSION_SECRET.length < 32) throw new Error("App session signing is not configured");
  const payload = Buffer.from(JSON.stringify({ email, typ: "sho1re1-session", exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60 })).toString("base64url");
  const signature = crypto.createHmac("sha256", AUTH_SESSION_SECRET).update(payload).digest("base64url");
  return payload + "." + signature;
}
function verifyAppSession(token) {
  if (!AUTH_SESSION_SECRET || typeof token !== "string" || token.length > 2000) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac("sha256", AUTH_SESSION_SECRET).update(parts[0]).digest();
  let actual;
  try { actual = Buffer.from(parts[1], "base64url"); } catch (_) { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (payload.typ !== "sho1re1-session" || !payload.email || Number(payload.exp) * 1000 <= Date.now()) return null;
    return { email: String(payload.email).trim().toLowerCase(), exp: Number(payload.exp) };
  } catch (_) { return null; }
}
async function resolveIdentity(body) {
  const session = verifyAppSession(body && body.sessionToken);
  if (session) return session;
  return verifyAccessCredential(body && body.credential);
}

async function queryD1(sql, params = []) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(CF_ACCOUNT_ID)}/d1/database/${encodeURIComponent(CF_DATABASE_ID)}/query`;
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${CF_API_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ sql, params })
  });

  const payload = await upstream.json();
  if (!upstream.ok || payload.success !== true) {
    console.error("Cloudflare D1 query failed", { status: upstream.status, errors: payload.errors || [] });
    throw new Error("D1 query failed");
  }
  return payload.result || [];
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, headers);
    return res.end();
  }

  const path = new URL(req.url || "/", "http://localhost").pathname;

  if (req.method === "GET" && path === "/health") {
    return send(res, 200, { success: true, service: "sawantwadi-render-read-api" });
  }



  if (req.method === "POST" && path === "/auth-session") {
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 20000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const identity = await verifyAccessCredential(body.credential);
      if (!identity) return send(res, 401, { success: false, error: "Valid Google sign-in required" });
      const sessionToken = createAppSession(identity.email);
      const payload = JSON.parse(Buffer.from(sessionToken.split(".")[0], "base64url").toString("utf8"));
      return send(res, 200, { success: true, sessionToken, expiresAt: payload.exp });
    } catch (error) {
      console.error("App session creation failed", error?.message || "Unknown error");
      return send(res, 503, { success: false, error: "Persistent sign-in is temporarily unavailable" });
    }
  }


  // Anonymous public uploader. Apply per-IP throttling before accepting file bodies.
  const uploadWindows = new Map();
  function allowAnonymousUpload(request) {
    const forwarded = String(request.headers["x-forwarded-for"] || "");
    const ip = (forwarded.split(",")[0].trim() || request.socket.remoteAddress || "unknown").slice(0, 100);
    const now = Date.now();
    const windowMs = 60 * 60 * 1000;
    const limit = 5;
    const entry = uploadWindows.get(ip);
    if (!entry || now - entry.startedAt >= windowMs) {
      uploadWindows.set(ip, { startedAt: now, count: 1 });
      return true;
    }
    if (entry.count >= limit) return false;
    entry.count += 1;
    if (uploadWindows.size > 5000) {
      for (const [key, value] of uploadWindows) if (now - value.startedAt >= windowMs) uploadWindows.delete(key);
    }
    return true;
  }

  async function readLimitedBody(request, maxBytes) {
    const chunks = [];
    let total = 0;
    for await (const chunk of request) {
      total += chunk.length;
      if (total > maxBytes) {
        const error = new Error("Upload is too large");
        error.statusCode = 413;
        throw error;
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, total);
  }

  async function ensureImageUploadsTable() {
    await queryD1(`
      CREATE TABLE IF NOT EXISTS image_uploads (
        id TEXT PRIMARY KEY,
        image_url TEXT NOT NULL,
        page_url TEXT,
        file_name TEXT,
        mime_type TEXT,
        size_bytes INTEGER,
        width INTEGER,
        height INTEGER,
        delete_key TEXT,
        created_at TEXT NOT NULL
      )
    `);
  }

  if (path === "/image-upload" && req.method === "POST") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
      return send(res, 503, { success: false, error: "D1 connection is not configured" });
    }
    if (!allowAnonymousUpload(req)) {
      return send(res, 429, { success: false, error: "Upload limit reached. Try again in about an hour." });
    }

    try {
      const contentType = String(req.headers["content-type"] || "");
      if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
        return send(res, 415, { success: false, error: "Send an image as multipart form data" });
      }
      const raw = await readLimitedBody(req, 16 * 1024 * 1024 + 128 * 1024);
      const incoming = new Response(raw, { headers: { "Content-Type": contentType } });
      const incomingForm = await incoming.formData();
      const file = incomingForm.get("image");
      if (!file || typeof file.arrayBuffer !== "function") {
        return send(res, 400, { success: false, error: "Choose an image file first" });
      }
      if (file.size < 1 || file.size > 16 * 1024 * 1024) {
        return send(res, 413, { success: false, error: "Images must be 16 MB or smaller" });
      }

      const fileName = String(file.name || "upload-image").replaceAll("/", "_").replaceAll("\\\\", "_").replaceAll("\\0", "").slice(0, 180) || "upload-image";
      const extensionAllowed = /\\.(jpe?g|png|webp|gif|heic|heif|avif|tiff?)$/i.test(fileName);
      const mimeType = String(file.type || "").toLowerCase();
      if ((!mimeType.startsWith("image/") || mimeType === "image/svg+xml") && !extensionAllowed) {
        return send(res, 415, { success: false, error: "Only image files are supported" });
      }

      const bytes = Buffer.from(await file.arrayBuffer());
      const basePicForm = new FormData();
      basePicForm.append("image", new Blob([bytes], { type: mimeType || "application/octet-stream" }), fileName);
      const basePicResponse = await fetch("https://basepic.com/api/v1/images", {
        method: "POST",
        body: basePicForm
      });
      const basePicData = await basePicResponse.json().catch(() => ({}));
      if (!basePicResponse.ok || typeof basePicData.image_url !== "string") {
        console.error("BasePic upload failed", { status: basePicResponse.status, error: basePicData.error || "Unknown error" });
        return send(res, 502, { success: false, error: "BasePic could not complete the image upload" });
      }

      await ensureImageUploadsTable();
      const record = {
        id: crypto.randomUUID(),
        image_url: basePicData.image_url,
        page_url: typeof basePicData.page_url === "string" ? basePicData.page_url : null,
        file_name: fileName,
        mime_type: mimeType || null,
        size_bytes: Number(basePicData.size_bytes || file.size),
        width: Number.isFinite(Number(basePicData.width)) ? Number(basePicData.width) : null,
        height: Number.isFinite(Number(basePicData.height)) ? Number(basePicData.height) : null,
        delete_key: typeof basePicData.delete_key === "string" ? basePicData.delete_key : null,
        created_at: new Date().toISOString()
      };
      await queryD1(
        "INSERT INTO image_uploads (id,image_url,page_url,file_name,mime_type,size_bytes,width,height,delete_key,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
        [record.id, record.image_url, record.page_url, record.file_name, record.mime_type, record.size_bytes, record.width, record.height, record.delete_key, record.created_at]
      );

      return send(res, 201, {
        success: true,
        savedToDatabase: true,
        image: {
          id: record.id,
          image_url: record.image_url,
          page_url: record.page_url,
          file_name: record.file_name,
          mime_type: record.mime_type,
          size_bytes: record.size_bytes,
          width: record.width,
          height: record.height,
          created_at: record.created_at
        }
      });
    } catch (error) {
      console.error("Image upload failed", error?.message || "Unknown error");
      return send(res, error.statusCode || 500, {
        success: false,
        error: error.statusCode === 413 ? "Images must be 16 MB or smaller" : "Unable to upload and save this image"
      });
    }
  }

  if (path === "/image-uploads" && req.method === "GET") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
      return send(res, 503, { success: false, error: "D1 connection is not configured" });
    }

    try {
      await ensureImageUploadsTable();
      const result = await queryD1(
        "SELECT id,image_url,page_url,file_name,mime_type,size_bytes,width,height,created_at FROM image_uploads ORDER BY created_at DESC LIMIT 100"
      );
      return send(res, 200, { success: true, images: result[0]?.results || [] });
    } catch (error) {
      console.error("Image upload history failed", error?.message || "Unknown error");
      return send(res, 500, { success: false, error: "Unable to load image history" });
    }
  }

  // MAX-only cloud saves. Identity comes from a verified Google token or signed app session.
  if (req.method === "POST" && path === "/max-saved-posts") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
      return send(res, 503, { success: false, error: "D1 connection is not configured" });
    }
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 12000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const identity = await resolveIdentity(body);
      if (!identity) return send(res, 401, { success: false, error: "Valid sign-in required" });
      const requestedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (requestedEmail && requestedEmail !== identity.email) {
        return send(res, 403, { success: false, error: "Signed-in account mismatch" });
      }

      const membershipResult = await queryD1(
        "SELECT plan,enabled,expires_at FROM pro WHERE email = ? COLLATE NOCASE LIMIT 1",
        [identity.email]
      );
      const membership = membershipResult[0]?.results?.[0] || {};
      const now = Math.floor(Date.now() / 1000);
      const maxActive = ["MAX_30D", "BUSINESS_MAX"].includes(String(membership.plan || "").trim().toUpperCase()) &&
        Number(membership.enabled) === 1 && Number(membership.expires_at) > now;
      if (!maxActive) {
        return send(res, 403, { success: false, maxActive: false, error: "Active MAX membership required" });
      }

      const action = String(body.action || "list");
      if (action === "list") {
        const result = await queryD1(
          "SELECT post_id,created_at FROM max_saved_posts WHERE email = ? COLLATE NOCASE ORDER BY created_at DESC",
          [identity.email]
        );
        return send(res, 200, { success: true, maxActive: true, plan: String(membership.plan || "MAX_30D").trim().toUpperCase(), saved: result[0]?.results || [] });
      }

      const postId = typeof body.postId === "string" ? body.postId.trim() : "";
      if (!postId || postId.length > 180 || Array.from(postId).some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) {
        return send(res, 400, { success: false, error: "Valid post ID required" });
      }
      if (action === "save") {
        await queryD1(
          "INSERT OR IGNORE INTO max_saved_posts (email,post_id,created_at) VALUES (?,?,?)",
          [identity.email, postId, now]
        );
        return send(res, 200, { success: true, maxActive: true, saved: true, postId });
      }
      if (action === "remove") {
        await queryD1(
          "DELETE FROM max_saved_posts WHERE email = ? COLLATE NOCASE AND post_id = ?",
          [identity.email, postId]
        );
        return send(res, 200, { success: true, maxActive: true, saved: false, postId });
      }
      return send(res, 400, { success: false, error: "Unsupported action" });
    } catch (error) {
      console.error("MAX cloud saves failed", error?.message || "Unknown error");
      return send(res, 500, { success: false, error: "Unable to sync cloud saves" });
    }
  }

  if (req.method === "POST" && path === "/location-custom-access") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
      return send(res, 503, { success: false, error: "D1 connection is not configured" });
    }

    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 20000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const credential = typeof body.credential === "string" ? body.credential : "";
      const identity = await resolveIdentity(body);
      if (!identity) return send(res, 401, { success: false, allowed: false, error: "Valid sign-in required" });
      const requestedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (requestedEmail && requestedEmail !== identity.email) {
        return send(res, 403, { success: false, allowed: false, error: "Signed-in account mismatch" });
      }

      await queryD1("UPDATE pro SET plan=COALESCE(plan,'PRO_7D'), expires_at=COALESCE(expires_at, ?) WHERE enabled=1 AND (plan IS NULL OR (plan='PRO_7D' AND expires_at IS NULL))", [Math.floor(Date.now() / 1000) + 7 * 86400]);
      const result = await queryD1(
        "SELECT * FROM pro WHERE email = ? COLLATE NOCASE LIMIT 1",
        [identity.email]
      );
      const rows = result[0]?.results || [];
      const row = rows[0] || {};
      const now = Math.floor(Date.now() / 1000);
      const plan = row.plan || row.business_plan_id || row.personal_plan_id || (Number(row.enabled) === 1 ? "PRO_7D" : null);
      const expiry = row.expires_at ?? (row.business_plan_id ? row.business_expires_at : row.personal_expires_at);
      const active = Number(row.enabled) === 1 && Number(expiry) > now;
      const businessActive = active && String(plan || "").startsWith("BUSINESS_");
      const personalActive = active && !businessActive;
      return send(res, 200, { success: true, allowed: active, personalActive, businessActive });
    } catch (error) {
      console.error("Location customization access check failed", error?.message || "Unknown error");
      return send(res, 500, { success: false, allowed: false, error: "Unable to verify access" });
    }
  }

  // Display-only PRO badge status. This endpoint does not authorize PRO features.
  if (req.method === "POST" && path === "/pro-status") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
      return send(res, 503, { success: false, active: false, error: "D1 connection is not configured" });
    }
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2000) return send(res, 413, { success: false, active: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const identity = await resolveIdentity(body);
      if (!identity) return send(res, 401, { success: false, active: false, error: "Valid sign-in required" });
      await queryD1("UPDATE pro SET plan=COALESCE(plan,'PRO_7D'), expires_at=COALESCE(expires_at, ?) WHERE enabled=1 AND (plan IS NULL OR (plan='PRO_7D' AND expires_at IS NULL))", [Math.floor(Date.now() / 1000) + 7 * 86400]);
      const result = await queryD1(
        "SELECT enabled,plan,expires_at FROM pro WHERE email = ? COLLATE NOCASE LIMIT 1",
        [identity.email]
      );
      const rows = result[0]?.results || [];
      const row = rows[0] || {};
      const now = Math.floor(Date.now() / 1000);
      const plan = row.plan || row.business_plan_id || row.personal_plan_id || (Number(row.enabled) === 1 ? "PRO_7D" : null);
      const expiry = row.expires_at ?? (row.business_plan_id ? row.business_expires_at : row.personal_expires_at);
      const active = Number(row.enabled) === 1 && Number(expiry) > now;
      const businessActive = active && String(plan || "").startsWith("BUSINESS_");
      const personalActive = active && !businessActive;
      return send(res, 200, { success: true, active, planId: active ? (plan || "PRO_7D") : null, personalActive, businessActive });
    } catch (error) {
      console.error("PRO badge status check failed", error?.message || "Unknown error");
      return send(res, 500, { success: false, active: false, error: "Unable to check PRO status" });
    }
  }


  // Read-only share activity. All account identities are resolved server-side.
  if (req.method === "POST" && path === "/share-activity") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
      return send(res, 503, { success: false, error: "D1 connection is not configured" });
    }
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 12000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const action = String(body.action || "");
      const ensureShareActivityTables = async () => {
        if (!shareActivitySchemaPromise) {
          shareActivitySchemaPromise = (async () => {
            await queryD1(`
              CREATE TABLE IF NOT EXISTS share_links (
                share_id TEXT PRIMARY KEY,
                owner_email TEXT NOT NULL,
                content_type TEXT NOT NULL,
                content_id TEXT NOT NULL,
                title TEXT,
                image TEXT,
                created_at TEXT NOT NULL
              )
            `);
            await queryD1(`
              CREATE TABLE IF NOT EXISTS share_visits (
                share_id TEXT NOT NULL,
                visitor_email TEXT NOT NULL DEFAULT '',
                visitor_key TEXT NOT NULL DEFAULT '',
                visitor_name TEXT,
                visitor_photo TEXT,
                first_opened TEXT NOT NULL,
                last_opened TEXT NOT NULL,
                open_count INTEGER NOT NULL DEFAULT 1,
                PRIMARY KEY (share_id, visitor_email)
              )
            `);
            await queryD1("CREATE INDEX IF NOT EXISTS idx_share_links_owner ON share_links(owner_email, created_at)");
            await queryD1("CREATE INDEX IF NOT EXISTS idx_share_visits_visitor ON share_visits(visitor_email, last_opened)");
          })().catch(error => {
            shareActivitySchemaPromise = null;
            throw error;
          });
        }
        return shareActivitySchemaPromise;
      };
      const cleanText = (value, max) => typeof value === "string"
        ? value.trim().split("").filter(ch => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127).join("").slice(0, max)
        : "";
      const safeImage = value => {
        const image = cleanText(value, 1500);
        return image.startsWith("https://") ? image : "";
      };
      await ensureShareActivityTables();

      if (action === "create") {
        const identity = await resolveIdentity(body);
        if (!identity) return send(res, 401, { success: false, error: "Sign in to create tracked share links" });
        const contentType = cleanText(body.contentType, 24);
        const contentId = cleanText(body.contentId, 180);
        if (!["post", "collection", "notification"].includes(contentType) || !contentId) {
          return send(res, 400, { success: false, error: "Valid shared content is required" });
        }
        const shareId = crypto.randomUUID();
        await queryD1(
          "INSERT INTO share_links (share_id,owner_email,content_type,content_id,title,image,created_at) VALUES (?,?,?,?,?,?,?)",
          [shareId, identity.email, contentType, contentId, cleanText(body.title, 200) || "Shared item", safeImage(body.image) || null, new Date().toISOString()]
        );
        return send(res, 201, { success: true, shareId });
      }

      if (action === "visit") {
        const shareId = cleanText(body.shareId, 64);
        if (!/^[0-9a-f-]{36}$/i.test(shareId)) return send(res, 400, { success: false, error: "Invalid share link" });
        const linkResult = await queryD1(
          "SELECT share_id,owner_email FROM share_links WHERE share_id=? LIMIT 1",
          [shareId]
        );
        const link = linkResult[0]?.results?.[0];
        if (!link) return send(res, 404, { success: false, error: "Share link not found" });
        const identity = await resolveIdentity(body);
        if (identity && identity.email === String(link.owner_email).toLowerCase()) {
          return send(res, 200, { success: true, skipped: "owner" });
        }
        const visitorEmail = identity ? identity.email : "";
        const visitorKey = identity ? crypto.createHmac("sha256", AUTH_SESSION_SECRET || CF_API_TOKEN).update(identity.email).digest("hex") : "";
        const visitorName = identity ? (cleanText(body.visitorName, 48) || "Sho1re1 member") : "Anonymous";
        const visitorPhoto = identity ? (safeImage(body.visitorPhoto) || null) : null;
        const now = new Date().toISOString();
        await queryD1(
          "INSERT INTO share_visits (share_id,visitor_email,visitor_key,visitor_name,visitor_photo,first_opened,last_opened,open_count) VALUES (?,?,?,?,?,?,?,1) ON CONFLICT(share_id,visitor_email) DO UPDATE SET visitor_key=excluded.visitor_key,visitor_name=excluded.visitor_name,visitor_photo=excluded.visitor_photo,last_opened=excluded.last_opened,open_count=share_visits.open_count+1",
          [shareId, visitorEmail, visitorKey, visitorName, visitorPhoto, now, now]
        );
        return send(res, 200, { success: true, anonymous: !identity });
      }

      if (action === "list" || action === "detail") {
        const identity = await resolveIdentity(body);
        if (!identity) return send(res, 401, { success: false, error: "Sign in to view your share activity" });
        if (action === "list") {
          const [visitorsResult, anonymousResult] = await Promise.all([
            queryD1(
              "SELECT v.visitor_key,v.visitor_name,v.visitor_photo,MAX(v.last_opened) AS last_opened,SUM(v.open_count) AS open_count,COUNT(DISTINCT v.share_id) AS shared_count FROM share_visits v INNER JOIN share_links s ON s.share_id=v.share_id WHERE s.owner_email=? COLLATE NOCASE AND v.visitor_email<>'' GROUP BY v.visitor_email ORDER BY last_opened DESC",
              [identity.email]
            ),
            queryD1(
              "SELECT COALESCE(SUM(v.open_count),0) AS open_count FROM share_visits v INNER JOIN share_links s ON s.share_id=v.share_id WHERE s.owner_email=? COLLATE NOCASE AND v.visitor_email=''",
              [identity.email]
            )
          ]);
          return send(res, 200, {
            success: true,
            visitors: visitorsResult[0]?.results || [],
            anonymousOpens: Number(anonymousResult[0]?.results?.[0]?.open_count || 0)
          });
        }
        const visitorKey = cleanText(body.visitorKey, 128);
        if (!/^[0-9a-f]{64}$/i.test(visitorKey)) {
          return send(res, 400, { success: false, error: "Valid visitor required" });
        }
        const result = await queryD1(
          "SELECT s.share_id,s.content_type,s.content_id,s.title,s.image,s.created_at,v.first_opened,v.last_opened,v.open_count FROM share_links s INNER JOIN share_visits v ON v.share_id=s.share_id WHERE s.owner_email=? COLLATE NOCASE AND v.visitor_key=? ORDER BY v.last_opened DESC",
          [identity.email, visitorKey]
        );
        return send(res, 200, { success: true, items: result[0]?.results || [] });
      }
      return send(res, 400, { success: false, error: "Unsupported share activity action" });
    } catch (error) {
      console.error("Share activity failed", error?.message || "Unknown error");
      return send(res, 500, { success: false, error: "Unable to process share activity" });
    }
  }

  if (req.method !== "GET" || !["/places", "/media", "/notifications", "/posts-by-email"].includes(path)) {
    return send(res, 404, { success: false, error: "Not found" });
  }

  if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
    return send(res, 503, { success: false, error: "D1 connection is not configured" });
  }

  try {
    if (path === "/posts-by-email") {
      const requestedUrl = new URL(req.url || "/", "http://localhost");
      const email = String(requestedUrl.searchParams.get("email") || "").trim().toLowerCase();
      if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return send(res, 400, { success: false, error: "Valid email required" });
      }
      const result = await queryD1(
        "SELECT id,title,topic,type,subtype,plan,lat,lng,image,link,plan2,createdOn,email FROM places WHERE email = ? COLLATE NOCASE ORDER BY id DESC",
        [email]
      );
      const rows = result[0]?.results;
      if (!Array.isArray(rows)) {
        return send(res, 502, { success: false, error: "Unexpected D1 response" });
      }
      return send(res, 200, { success: true, places: rows });
    }

    if (path === "/media") {
      const columns = "id,title,topic,type,subtype,plan,lat,lng,image,link,plan2,createdOn,paymentOrderId,paymentUtr,paymentAmount,postCode,email";
      const [postsResult, reelsResult, longFormsResult] = await Promise.all([
        queryD1("SELECT " + columns + " FROM posts ORDER BY id DESC"),
        queryD1("SELECT " + columns + " FROM reels ORDER BY id DESC"),
        queryD1("SELECT " + columns + " FROM long_forms ORDER BY id DESC")
      ]);

      const normalizeMedia = (result, kind) => {
        const rows = result[0]?.results;
        if (!Array.isArray(rows)) throw new Error("Unexpected D1 " + kind + " response");
        return rows.map(row => ({ ...row, sourceId: row.id, id: kind + "-" + row.id, contentKind: kind }));
      };

      return send(res, 200, {
        success: true,
        posts: normalizeMedia(postsResult, "post"),
        reels: normalizeMedia(reelsResult, "reel"),
        long_forms: normalizeMedia(longFormsResult, "long_form")
      });
    }
    if (path === "/notifications") {
      // Preserve the previous 24-hour notification lifetime.
      await queryD1(
        "DELETE FROM notifications WHERE julianday(createdAt) <= julianday('now', '-24 hours')"
      );

      const result = await queryD1(
        "SELECT id,image,title,message,link,createdAt FROM notifications ORDER BY createdAt DESC"
      );
      const notifications = result[0]?.results;

      if (!Array.isArray(notifications)) {
        console.error("Unexpected D1 notifications response shape");
        return send(res, 502, { success: false, error: "Unexpected D1 response" });
      }

      return send(res, 200, { success: true, notifications });
    }

    const result = await queryD1(
      "SELECT id,title,topic,type,subtype,plan,lat,lng,image,link,plan2,createdOn FROM places ORDER BY id DESC"
    );
    const rows = result[0]?.results;

    if (!Array.isArray(rows)) {
      console.error("Unexpected D1 places response shape");
      return send(res, 502, { success: false, error: "Unexpected D1 response" });
    }

    const places = rows.map((row) => {
      const place = { ...row };
      if (place.plan2 == null) delete place.plan2;
      if (place.createdOn == null) delete place.createdOn;
      return place;
    });

    return send(res, 200, { success: true, places });
  } catch (error) {
    console.error("Database request failed", error?.message || "Unknown error");
    return send(res, 500, { success: false, error: "Unable to load data" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Sawantwadi read API listening on port ${PORT}`);
});
