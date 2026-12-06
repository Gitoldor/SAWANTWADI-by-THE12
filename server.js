import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 10000);
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
const CF_DATABASE_ID = process.env.CF_DATABASE_ID;
const CF_API_TOKEN = process.env.CF_API_TOKEN;
const AUTH_SESSION_SECRET = process.env.AUTH_SESSION_SECRET || "";
const IMAGE_UPLOAD_ADMIN_TOKEN = process.env.IMAGE_UPLOAD_ADMIN_TOKEN || "";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, X-Image-Session",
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


  // Private BasePic uploader: Google sign-in is exchanged for a short-lived signed session.
  const IMAGE_UPLOAD_ADMIN_EMAILS = String(process.env.IMAGE_UPLOAD_ADMIN_EMAILS || "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);

  function createImageUploadSession(email) {
    if (!AUTH_SESSION_SECRET || AUTH_SESSION_SECRET.length < 32) throw new Error("Session signing is not configured");
    const payload = Buffer.from(JSON.stringify({
      email, typ: "image-uploader-session", exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60
    })).toString("base64url");
    const signature = crypto.createHmac("sha256", AUTH_SESSION_SECRET).update(payload).digest("base64url");
    return payload + "." + signature;
  }
  function verifyImageUploadSession(token) {
    if (!AUTH_SESSION_SECRET || typeof token !== "string" || token.length > 2000) return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const expected = crypto.createHmac("sha256", AUTH_SESSION_SECRET).update(parts[0]).digest();
    let actual;
    try { actual = Buffer.from(parts[1], "base64url"); } catch (_) { return null; }
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    try {
      const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
      const email = String(payload.email || "").trim().toLowerCase();
      if (payload.typ !== "image-uploader-session" || !IMAGE_UPLOAD_ADMIN_EMAILS.includes(email) ||
          Number(payload.exp) * 1000 <= Date.now()) return null;
      return { email };
    } catch (_) { return null; }
  }
  function imageUploadAuthorized(request) {
    return Boolean(verifyImageUploadSession(String(request.headers["x-image-session"] || "")));
  }

  if (req.method === "POST" && path === "/image-upload-auth") {
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 20000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const identity = await verifyAccessCredential(body.credential);
      if (!identity) return send(res, 401, { success: false, error: "Valid Google sign-in required" });
      if (!IMAGE_UPLOAD_ADMIN_EMAILS.includes(identity.email)) {
        return send(res, 403, { success: false, error: "This Google account is not authorised for the uploader" });
      }
      const sessionToken = createImageUploadSession(identity.email);
      return send(res, 200, { success: true, sessionToken, email: identity.email, expiresIn: 43200 });
    } catch (error) {
      console.error("Image uploader sign-in failed", error?.message || "Unknown error");
      return send(res, 503, { success: false, error: "Secure uploader sign-in is temporarily unavailable" });
    }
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
    if (!AUTH_SESSION_SECRET || AUTH_SESSION_SECRET.length < 32 || IMAGE_UPLOAD_ADMIN_EMAILS.length === 0) {
      return send(res, 503, { success: false, error: "Google uploader access is not configured" });
    }
    if (!imageUploadAuthorized(req)) {
      return send(res, 401, { success: false, error: "Sign in again to continue" });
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
    if (!AUTH_SESSION_SECRET || AUTH_SESSION_SECRET.length < 32 || IMAGE_UPLOAD_ADMIN_EMAILS.length === 0) {
      return send(res, 503, { success: false, error: "Google uploader access is not configured" });
    }
    if (!imageUploadAuthorized(req)) {
      return send(res, 401, { success: false, error: "Sign in again to continue" });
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
