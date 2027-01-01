import http from "node:http";
import crypto from "node:crypto";
import { hasActiveBusinessPlan } from "./business-plan-access.js";
import { normalizeHashtags } from "./hashtags.js";
import { readRecommendationTags } from "./recommendation-profile-core.js";

const PORT = Number(process.env.PORT || 10000);
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
const CF_DATABASE_ID = process.env.CF_DATABASE_ID;
const CF_API_TOKEN = process.env.CF_API_TOKEN;
const AUTH_SESSION_SECRET = process.env.AUTH_SESSION_SECRET || "";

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
  if (session) return { ...session, identityType: "google" };
  const guest = verifyGuestSession(body && body.guestSessionToken);
  if (guest) return { ...guest, identityType: "guest" };
  const google = await verifyAccessCredential(body && body.credential);
  return google ? { ...google, identityType: "google" } : null;
}


// A guest code is an identifier, not a password. The signed token is the proof that
// this browser owns the guest session; clients must never authenticate with the 6 digits alone.
function createGuestSession(guestCode) {
  if (!AUTH_SESSION_SECRET || AUTH_SESSION_SECRET.length < 32) throw new Error("Guest session signing is not configured");
  const payload = Buffer.from(JSON.stringify({ guestCode, typ: "sho1re1-guest-session", exp: Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60 })).toString("base64url");
  const signature = crypto.createHmac("sha256", AUTH_SESSION_SECRET).update(payload).digest("base64url");
  return payload + "." + signature;
}
function verifyGuestSession(token) {
  if (!AUTH_SESSION_SECRET || typeof token !== "string" || token.length > 2000) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac("sha256", AUTH_SESSION_SECRET).update(parts[0]).digest();
  let actual;
  try { actual = Buffer.from(parts[1], "base64url"); } catch (_) { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (payload.typ !== "sho1re1-guest-session" || !/^\d{6}$/.test(String(payload.guestCode || "")) || Number(payload.exp) * 1000 <= Date.now()) return null;
    return { guestCode: String(payload.guestCode), exp: Number(payload.exp) };
  } catch (_) { return null; }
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

async function queryD1Batch(statements) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(CF_ACCOUNT_ID)}/d1/database/${encodeURIComponent(CF_DATABASE_ID)}/query`;
  const upstream = await fetch(endpoint, { method: "POST", headers: { "Authorization": `Bearer ${CF_API_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ batch: statements }) });
  const payload = await upstream.json();
  if (!upstream.ok || payload.success !== true) { console.error("Cloudflare D1 batch failed", { status: upstream.status, errors: payload.errors || [] }); throw new Error("D1 batch failed"); }
  return payload.result || [];
}

let postAnalyticsSchemaPromise=null;
async function ensurePostAnalyticsSchema(){
  if(postAnalyticsSchemaPromise)return postAnalyticsSchemaPromise;
  postAnalyticsSchemaPromise=(async()=>{
    const info=await queryD1("PRAGMA table_info(posts)");
    const columns=new Set((info[0]?.results||[]).map(column=>column.name));
    for(const name of ["views","likes","shares"]) if(!columns.has(name)) await queryD1("ALTER TABLE posts ADD COLUMN "+name+" INTEGER NOT NULL DEFAULT 0");
    if(!columns.has("hashtags")) await queryD1("ALTER TABLE posts ADD COLUMN hashtags TEXT");
    if(!columns.has("author_picture")) await queryD1("ALTER TABLE posts ADD COLUMN author_picture TEXT");
    await queryD1("CREATE TABLE IF NOT EXISTS post_analytics_events (event_id TEXT PRIMARY KEY,post_id TEXT NOT NULL,event_type TEXT NOT NULL,visitor_id TEXT NOT NULL,created_at INTEGER NOT NULL)");
    await queryD1("CREATE INDEX IF NOT EXISTS idx_post_analytics_post ON post_analytics_events(post_id,event_type)");
    await queryD1("CREATE TABLE IF NOT EXISTS post_likes (post_id TEXT NOT NULL,visitor_id TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(post_id,visitor_id))");
    await queryD1("CREATE INDEX IF NOT EXISTS idx_post_likes_post ON post_likes(post_id)");
  })().catch(error=>{postAnalyticsSchemaPromise=null;throw error;});
  return postAnalyticsSchemaPromise;
}

let usersTablePromise = null;
async function ensureUsersTable() {
  if (usersTablePromise) return usersTablePromise;
  usersTablePromise = (async () => {
    await queryD1(
      "CREATE TABLE IF NOT EXISTS users (" +
      "id TEXT PRIMARY KEY," +
      "email TEXT COLLATE NOCASE UNIQUE," +
      "guest_code TEXT UNIQUE," +
      "identity_type TEXT NOT NULL," +
      "plan TEXT," +
      "enabled INTEGER NOT NULL DEFAULT 0," +
      "created_at INTEGER NOT NULL," +
      "updated_at INTEGER NOT NULL," +
      "last_seen_at INTEGER NOT NULL," +
      "expires_at INTEGER," +
      "logger TEXT," +
      "hash_recom TEXT NOT NULL DEFAULT '[]'," +
      "CHECK ((identity_type = 'guest' AND guest_code IS NOT NULL AND email IS NULL) OR (identity_type = 'google' AND email IS NOT NULL AND guest_code IS NULL))" +
      ")"
    );
    const userInfo = await queryD1("PRAGMA table_info(users)");
    const userColumns = new Set((userInfo[0]?.results || []).map(column => column.name));
    if (!userColumns.has("hash_recom")) await queryD1("ALTER TABLE users ADD COLUMN hash_recom TEXT NOT NULL DEFAULT '[]'");
    if (!userColumns.has("name")) await queryD1("ALTER TABLE users ADD COLUMN name TEXT");
    if (!userColumns.has("pfp")) await queryD1("ALTER TABLE users ADD COLUMN pfp TEXT");
    if (!userColumns.has("profile_updated_at")) await queryD1("ALTER TABLE users ADD COLUMN profile_updated_at INTEGER NOT NULL DEFAULT 0");

    await queryD1(
      "CREATE TABLE IF NOT EXISTS user_follows (" +
      "follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE," +
      "following_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE," +
      "created_at INTEGER NOT NULL," +
      "PRIMARY KEY(follower_id,following_id)," +
      "CHECK(follower_id<>following_id)" +
      ")"
    );
    await queryD1("CREATE INDEX IF NOT EXISTS idx_user_follows_following ON user_follows(following_id,created_at DESC)");
    await queryD1("CREATE INDEX IF NOT EXISTS idx_user_follows_follower ON user_follows(follower_id,created_at DESC)");

    await queryD1("CREATE TABLE IF NOT EXISTS dots_weekly_packages (package_id TEXT PRIMARY KEY, dots_per_week INTEGER NOT NULL CHECK(dots_per_week>0), price_paise INTEGER NOT NULL DEFAULT 0 CHECK(price_paise>=0), features_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_weekly_subscriptions (email TEXT NOT NULL PRIMARY KEY COLLATE NOCASE, package_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', started_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_order_id TEXT NOT NULL, updated_at INTEGER NOT NULL)");
    const now = Math.floor(Date.now() / 1000);

    const oldAppUsers = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='app_users' LIMIT 1");
    if (oldAppUsers[0]?.results?.length) {
      await queryD1(
        "INSERT OR IGNORE INTO users (id,email,guest_code,identity_type,plan,enabled,created_at,updated_at,last_seen_at,expires_at,logger) " +
        "SELECT id,email,guest_code,identity_type,NULL,0,created_at,updated_at,last_seen_at,NULL,NULL FROM app_users"
      );
      await queryD1("DROP TABLE IF EXISTS app_users");
    }

    const oldPro = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='pro' LIMIT 1");
    if (oldPro[0]?.results?.length) {
      const info = await queryD1("PRAGMA table_info(pro)");
      const columns = new Set((info[0]?.results || []).map(column => column.name));
      if (!columns.has("email")) throw new Error("The old membership table has no email column");
      const planColumns = ["plan", "business_plan_id", "personal_plan_id"].filter(name => columns.has(name));
      const expiryColumns = ["expires_at", "business_expires_at", "personal_expires_at"].filter(name => columns.has(name));
      const planFallback = columns.has("enabled") ? "CASE WHEN COALESCE(enabled,0)=1 THEN 'PRO_7D' END" : "NULL";
      const planExpr = planColumns.length ? "COALESCE(" + planColumns.join(",") + "," + planFallback + ")" : planFallback;
      const expiryExpr = expiryColumns.length > 1
        ? "COALESCE(" + expiryColumns.join(",") + ")"
        : (expiryColumns[0] || "NULL");
      const enabledExpr = columns.has("enabled") ? "COALESCE(enabled,0)" : "0";
      const createdExpr = columns.has("created_at")
        ? "CASE WHEN CAST(created_at AS INTEGER)>1000000000 THEN CAST(created_at AS INTEGER) ELSE " + now + " END"
        : String(now);
      const loggerExpr = columns.has("logger") ? "logger" : "NULL";
      await queryD1(
        "INSERT INTO users (id,email,guest_code,identity_type,plan,enabled,created_at,updated_at,last_seen_at,expires_at,logger) " +
        "SELECT lower(hex(randomblob(16))),lower(trim(email)),NULL,'google'," + planExpr + "," + enabledExpr + "," +
        createdExpr + "," + now + "," + now + "," + expiryExpr + "," + loggerExpr +
        " FROM pro WHERE email IS NOT NULL AND trim(email)<>'' " +
        "ON CONFLICT(email) DO UPDATE SET " +
        "plan=COALESCE(users.plan,excluded.plan)," +
        "enabled=CASE WHEN users.plan IS NULL THEN excluded.enabled ELSE users.enabled END," +
        "expires_at=COALESCE(users.expires_at,excluded.expires_at)," +
        "logger=COALESCE(users.logger,excluded.logger)," +
        "updated_at=excluded.updated_at," +
        "last_seen_at=MAX(users.last_seen_at,excluded.last_seen_at)"
      );
      await queryD1("DROP TABLE IF EXISTS pro");
    }

    await queryD1("DROP TABLE IF EXISTS app_user_migrations");
    await queryD1(
      "UPDATE users SET plan=COALESCE(plan,'PRO_7D'),expires_at=COALESCE(expires_at,?) " +
      "WHERE enabled=1 AND plan='PRO_7D' AND expires_at IS NULL",
      [now + 7 * 86400]
    );
  })().catch(error => { usersTablePromise = null; throw error; });
  return usersTablePromise;
}

async function registerGoogleIdentity(email, guestCode) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length > 320) throw new Error("Verified Google email is required");
  await ensureUsersTable();
  const now = Math.floor(Date.now() / 1000);

  if (/^\d{6}$/.test(String(guestCode || ""))) {
    const existingEmail = await queryD1(
      "SELECT id FROM users WHERE email = ? COLLATE NOCASE LIMIT 1",
      [normalizedEmail]
    );
    if (existingEmail[0]?.results?.length) {
      await queryD1("DELETE FROM users WHERE guest_code = ? AND identity_type = 'guest'", [String(guestCode)]);
    } else {
      await queryD1(
        "UPDATE users SET email = ?, guest_code = NULL, identity_type = 'google', updated_at = ?, last_seen_at = ? WHERE guest_code = ? AND identity_type = 'guest'",
        [normalizedEmail, now, now, String(guestCode)]
      );
    }
  }

  await queryD1(
    "INSERT OR IGNORE INTO users (id,email,guest_code,identity_type,plan,enabled,created_at,updated_at,last_seen_at,expires_at,logger) VALUES (?, ?, NULL, 'google', NULL, 0, ?, ?, ?, NULL, NULL)",
    [crypto.randomUUID(), normalizedEmail, now, now, now]
  );
  await queryD1(
    "UPDATE users SET identity_type = 'google', updated_at = ?, last_seen_at = ? WHERE email = ? COLLATE NOCASE",
    [now, now, normalizedEmail]
  );
}

const guestCreationWindows = new Map();
function allowGuestCreation(request) {
  const forwarded = String(request.headers["x-forwarded-for"] || "");
  const ip = (forwarded.split(",")[0].trim() || request.socket.remoteAddress || "unknown").slice(0, 100);
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const limit = 30;
  const entry = guestCreationWindows.get(ip);
  if (!entry || now - entry.startedAt >= windowMs) {
    guestCreationWindows.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  if (guestCreationWindows.size > 5000) {
    for (const [key, value] of guestCreationWindows) if (now - value.startedAt >= windowMs) guestCreationWindows.delete(key);
  }
  return true;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, headers);
    return res.end();
  }

  const path = new URL(req.url || "/", "http://localhost").pathname;

  if (req.method === "GET" && path === "/health") {
    return send(res, 200, { success: true, service: "sawantwadi-render-read-api", features: { productAttachments: true, multipleProductAttachments: true, hashtags: true } });
  }



  if (req.method === "POST" && path === "/guest-session") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
      return send(res, 503, { success: false, error: "D1 connection is not configured" });
    }
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      await ensureUsersTable();

      const previous = verifyGuestSession(body.guestSessionToken);
      if (previous) {
        const found = await queryD1(
          "SELECT id FROM users WHERE guest_code = ? AND identity_type = 'guest' LIMIT 1",
          [previous.guestCode]
        );
        if (found[0]?.results?.length) {
          const now = Math.floor(Date.now() / 1000);
          await queryD1(
            "UPDATE users SET last_seen_at = ?, updated_at = ? WHERE guest_code = ? AND identity_type = 'guest'",
            [now, now, previous.guestCode]
          );
          const guestSessionToken = createGuestSession(previous.guestCode);
          const payload = JSON.parse(Buffer.from(guestSessionToken.split(".")[0], "base64url").toString("utf8"));
          return send(res, 200, { success: true, reused: true, guestCode: previous.guestCode, guestSessionToken, expiresAt: payload.exp });
        }
      }

      if (!allowGuestCreation(req)) {
        return send(res, 429, { success: false, error: "Too many new guest sessions from this connection. Please try again later." });
      }

      const now = Math.floor(Date.now() / 1000);
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const guestCode = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
        const inserted = await queryD1(
          "INSERT OR IGNORE INTO users (id,email,guest_code,identity_type,plan,enabled,created_at,updated_at,last_seen_at,expires_at,logger) VALUES (?,NULL,?,'guest',NULL,0,?,?,?,NULL,NULL) RETURNING id",
          [crypto.randomUUID(), guestCode, now, now, now]
        );
        if (inserted[0]?.results?.length) {
          const guestSessionToken = createGuestSession(guestCode);
          const payload = JSON.parse(Buffer.from(guestSessionToken.split(".")[0], "base64url").toString("utf8"));
          return send(res, 201, { success: true, reused: false, guestCode, guestSessionToken, expiresAt: payload.exp });
        }
      }
      return send(res, 503, { success: false, error: "Could not allocate a guest code. Please retry." });
    } catch (error) {
      console.error("Guest session creation failed", error?.message || "Unknown error");
      return send(res, 503, { success: false, error: "Guest access is temporarily unavailable" });
    }
  }
  if (req.method === "POST" && path === "/auth-session") {
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 20000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      // New sign-ins use Google's verified credential. Returning users may re-register
      // their existing signed app session without another Google prompt.
      const identity = body.credential
        ? await verifyAccessCredential(body.credential)
        : verifyAppSession(body.sessionToken);
      if (!identity) return send(res, 401, { success: false, error: "Valid Google sign-in or app session required" });
      const guest = verifyGuestSession(body.guestSessionToken);
      await registerGoogleIdentity(identity.email, guest && guest.guestCode);
      const sessionToken = verifyAppSession(body.sessionToken) ? body.sessionToken : createAppSession(identity.email);
      const payload = JSON.parse(Buffer.from(sessionToken.split(".")[0], "base64url").toString("utf8"));
      return send(res, 200, { success: true, sessionToken, expiresAt: payload.exp, identityType: "google" });
    } catch (error) {
      console.error("App session creation failed", error?.message || "Unknown error");
      return send(res, 503, { success: false, error: "Persistent sign-in is temporarily unavailable" });
    }
  }



  if (req.method === "POST" && path === "/follow") {
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 12000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const action = String(body.action || "status");
      const targetUserId = String(body.targetUserId || "").trim();
      let targetEmail = String(body.targetEmail || "").trim().toLowerCase();
      if ((!targetUserId && !targetEmail) || targetEmail.length > 320 || (targetEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail))) {
        return send(res, 400, { success: false, error: "Profile target is required" });
      }
      await ensureUsersTable();
      const targetResult = targetUserId
        ? await queryD1("SELECT id,name,pfp,email FROM users WHERE id=? LIMIT 1", [targetUserId])
        : await queryD1("SELECT id,name,pfp,email FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [targetEmail]);
      const target = targetResult[0]?.results?.[0];
      if (!target) return send(res, 404, { success: false, error: "Profile account not found" });
      targetEmail = String(target.email || "").trim().toLowerCase();

      let identity = null;
      if (body.sessionToken || body.guestSessionToken || body.credential) identity = await resolveIdentity(body);
      let viewerId = "";
      let viewerName = "Someone";
      let viewerPfp = "";
      if (identity?.identityType === "google" && identity.email) {
        const viewerResult = await queryD1("SELECT id,COALESCE(name,'Sawantwadi user') AS name,COALESCE(pfp,'') AS pfp FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
        viewerId = String(viewerResult[0]?.results?.[0]?.id || "");
        viewerName = String(viewerResult[0]?.results?.[0]?.name || "Sawantwadi user").trim().slice(0, 32) || "Sawantwadi user";
         viewerPfp = String(viewerResult[0]?.results?.[0]?.pfp || "").trim();
      }

      if (action === "follow" || action === "unfollow") {
        if (!viewerId) return send(res, 401, { success: false, error: "Sign in with Google to follow people" });
        if (viewerId === target.id) return send(res, 400, { success: false, error: "You cannot follow your own profile" });
        if (action === "follow") {
          const createdAt = Math.floor(Date.now() / 1000);
          const inserted = await queryD1(
            "INSERT OR IGNORE INTO user_follows(follower_id,following_id,created_at) VALUES(?,?,?) RETURNING follower_id",
            [viewerId, target.id, createdAt]
          );
          // Only a genuinely new follow sends a push; repeated taps/status refreshes
          // never notify, and the existing notification sender reaches every device.
          if (inserted[0]?.results?.length) {
            const internalSecret = String(process.env.DOTS_CREDIT_CRON_SECRET || "");
            if (internalSecret) {
              try {
                const pushResponse = await fetch("https://sho1re1-payments.onrender.com/api/internal/new-follower", {
                  method: "POST",
                  headers: { "Content-Type": "application/json", "x-dots-cron-secret": internalSecret },
                  body: JSON.stringify({
                    email: targetEmail,
                    followerName: viewerName,
                    followerEmail: String(identity.email).trim().toLowerCase(),
                    followerPfp: viewerPfp,
                    eventId: crypto.randomUUID()
                  })
                });
                if (!pushResponse.ok) console.warn("New-follower push request was rejected:", pushResponse.status);
              } catch (error) {
                console.warn("New-follower push request failed:", error?.message || "unknown error");
              }
            }
          }
        } else {
          await queryD1("DELETE FROM user_follows WHERE follower_id=? AND following_id=?", [viewerId, target.id]);
        }
      } else if (action !== "status" && action !== "list") {
        return send(res, 400, { success: false, error: "Unknown follow action" });
      }

      const statsResult = await queryD1(
        "SELECT " +
        "(SELECT COUNT(*) FROM user_follows WHERE following_id=?) AS followers," +
        "(SELECT COUNT(*) FROM user_follows WHERE follower_id=?) AS following," +
        "EXISTS(SELECT 1 FROM user_follows WHERE follower_id=? AND following_id=?) AS isFollowing",
        [target.id, target.id, viewerId || "__anonymous__", target.id]
      );
      const stats = statsResult[0]?.results?.[0] || { followers: 0, following: 0, isFollowing: 0 };
      if (action === "list") {
        const listType = body.listType === "following" ? "following" : "followers";
        const sql = listType === "followers"
          ? "SELECT u.id,COALESCE(u.name,'Sawantwadi user') AS name,COALESCE(u.pfp,'') AS pfp FROM user_follows f JOIN users u ON u.id=f.follower_id WHERE f.following_id=? ORDER BY f.created_at DESC LIMIT 100"
          : (viewerId && viewerId === target.id
            ? "SELECT u.id,COALESCE(u.name,'Sawantwadi user') AS name,COALESCE(u.pfp,'') AS pfp,LOWER(u.email) AS email FROM user_follows f JOIN users u ON u.id=f.following_id WHERE f.follower_id=? ORDER BY f.created_at DESC LIMIT 100"
            : "SELECT u.id,COALESCE(u.name,'Sawantwadi user') AS name,COALESCE(u.pfp,'') AS pfp FROM user_follows f JOIN users u ON u.id=f.following_id WHERE f.follower_id=? ORDER BY f.created_at DESC LIMIT 100");
        const listResult = await queryD1(sql, [target.id]);
        return send(res, 200, { success: true, stats, listType, users: listResult[0]?.results || [] });
      }
      return send(res, 200, { success: true, stats, isOwnProfile: !!viewerId && viewerId === target.id });
    } catch (error) {
      if (error instanceof SyntaxError) return send(res, 400, { success: false, error: "Invalid request body" });
      console.error("Follow request failed", error?.message || "Unknown error");
      return send(res, 503, { success: false, error: "Follow service is temporarily unavailable" });
    }
  }

  if (req.method === "POST" && path === "/profile") {
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 12000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const identity = await resolveIdentity(body);
      if (!identity || identity.identityType !== "google" || !identity.email) {
        return send(res, 401, { success: false, error: "Sign in with Google to manage your profile" });
      }
      await ensureUsersTable();
      const email = String(identity.email).trim().toLowerCase();
      if (body.action === "get") {
        const result = await queryD1("SELECT name,pfp,profile_updated_at FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [email]);
        const row = result[0]?.results?.[0] || {};
        return send(res, 200, { success: true, profile: { name: row.name || "", pfp: row.pfp || "", version: Number(row.profile_updated_at) || 0 } });
      }
      const name = String(body.name || "").trim().replace(/\s+/g, " ").slice(0, 32);
      if (!name) return send(res, 400, { success: false, error: "Enter a profile name" });
      let pfp = null;
      const rawPfp = String(body.pfp || "").trim().slice(0, 2048);
      if (rawPfp) {
        try {
          const parsed = new URL(rawPfp);
          const host = parsed.hostname.toLowerCase();
          if (parsed.protocol !== "https:" || !(host === "basepic.com" || host === "i.basepic.com" || host.endsWith(".basepic.com"))) throw new Error();
          pfp = parsed.href;
        } catch (_) {
          return send(res, 400, { success: false, error: "Choose a valid BasePic profile image" });
        }
      }
      const now = Math.floor(Date.now() / 1000);
      await queryD1("UPDATE users SET name=?,pfp=?,updated_at=?,profile_updated_at=? WHERE email=? COLLATE NOCASE", [name, pfp, now, now, email]);
      return send(res, 200, { success: true, profile: { name, pfp: pfp || "", version: now } });
    } catch (error) {
      if (error instanceof SyntaxError) return send(res, 400, { success: false, error: "Invalid request body" });
      console.error("Profile update failed", error?.message || "Unknown error");
      return send(res, 503, { success: false, error: "Unable to save your profile right now" });
    }
  }

  if (req.method === "POST" && path === "/recommendation-profile") {
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 20000) return send(res, 413, { success: false, error: "Request too large" });
      }
      const body = JSON.parse(raw || "{}");
      const identity = await resolveIdentity(body);
      if (!identity) return send(res, 401, { success: false, error: "A valid signed-in or guest session is required" });
      const hashtags = await readRecommendationTags(identity, queryD1, ensureUsersTable);
      return send(res, 200, { success: true, hashtags });
    } catch (error) {
      if (error instanceof SyntaxError) return send(res, 400, { success: false, error: "Invalid request body" });
      console.error("Recommendation profile lookup failed", error?.message || "Unknown error");
      return send(res, 503, { success: false, error: "Recommendations are temporarily unavailable" });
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

  // Video upload proxy: the browser sends the file to this API, and the
  // server forwards it to FileDitch so browser CORS restrictions do not apply.
  if (path === "/video-upload" && req.method === "POST") {
    if (!allowAnonymousUpload(req)) return send(res, 429, { success: false, error: "Upload limit reached. Try again later." });
    try {
      const fileName = String(new URL(req.url || "/", "http://localhost").searchParams.get("filename") || "studio-video.mp4")
        .replaceAll("/", "_").replaceAll("\\\\", "_").replaceAll("\\0", "").slice(0, 180) || "studio-video.mp4";
      const mimeType = String(req.headers["content-type"] || "application/octet-stream").toLowerCase().slice(0, 120);
      if (!/^video\/(mp4|webm|quicktime|x-matroska)|^application\/octet-stream$/.test(mimeType)) {
        return send(res, 415, { success: false, error: "Choose an MP4, WebM or MOV video." });
      }
      const bytes = await readLimitedBody(req, 100 * 1024 * 1024);
      if (!bytes.length) return send(res, 400, { success: false, error: "Choose a video file first." });
      const upstream = await fetch("https://new.fileditch.com/upload.php?filename=" + encodeURIComponent(fileName), {
        method: "PUT",
        headers: { "Content-Type": mimeType },
        body: bytes
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok || data.success !== true || typeof data.url !== "string") {
        console.error("FileDitch video upload failed", { status: upstream.status, error: data.error || "Unknown error" });
        return send(res, 502, { success: false, error: data.error || "Video host could not complete the upload." });
      }
      let parsed;
      try { parsed = new URL(data.url); } catch (_) {}
      const host = parsed?.hostname?.toLowerCase();
      if (!parsed || parsed.protocol !== "https:" || !["fileditchvids.st", "itsfileditchfiles.st"].includes(host) ||
          !/\\.(mp4|webm)$/i.test(parsed.pathname)) {
        return send(res, 502, { success: false, error: "Video host returned an invalid video link." });
      }
      return send(res, 200, { success: true, url: parsed.href, filename: fileName, size: bytes.length });
    } catch (error) {
      console.error("Video upload proxy failed", error?.message || "Unknown error");
      return send(res, error.statusCode || 502, {
        success: false,
        error: error.statusCode === 413 ? "Videos must be 100 MB or smaller." : "Could not send the video to the video host."
      });
    }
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
      if (!identity || identity.identityType !== "google" || !identity.email) return send(res, 401, { success: false, error: "Valid Google sign-in required" });
      await ensureUsersTable();
      const requestedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (requestedEmail && requestedEmail !== identity.email) {
        return send(res, 403, { success: false, error: "Signed-in account mismatch" });
      }

      const membershipResult = await queryD1(
        "SELECT plan,enabled,expires_at FROM users WHERE email = ? COLLATE NOCASE LIMIT 1",
        [identity.email]
      );
      const membership = membershipResult[0]?.results?.[0] || {};
      const now = Math.floor(Date.now() / 1000);
      const maxActive = ["MAX_30D", "BUSINESS_MAX", "BUSINESS_30D"].includes(String(membership.plan || "").trim().toUpperCase()) &&
        Number(membership.enabled) === 1 && Number(membership.expires_at) > now;
      const dotsResult = await queryD1("SELECT s.package_id,s.expires_at,p.features_json FROM dots_weekly_subscriptions s JOIN dots_weekly_packages p ON p.package_id=s.package_id WHERE s.email=? COLLATE NOCASE AND s.status IN ('active','pending','halted','paused') LIMIT 1", [identity.email]);
      let dotFeatures = [];
      try { const parsed = JSON.parse(dotsResult[0]?.results?.[0]?.features_json || "[]"); if (Array.isArray(parsed)) dotFeatures = parsed; } catch (_) {}
      const cloudSavePass = Number(dotsResult[0]?.results?.[0]?.expires_at) > now && dotFeatures.includes("cloud_saves");
      if (!maxActive && !cloudSavePass) {
        return send(res, 403, { success: false, maxActive: false, error: "An active MAX membership or eligible weekly Dots package is required" });
      }

      const action = String(body.action || "list");
      if (action === "list") {
        const result = await queryD1(
          "SELECT post_id,created_at FROM max_saved_posts WHERE email = ? COLLATE NOCASE ORDER BY created_at DESC",
          [identity.email]
        );
        return send(res, 200, { success: true, maxActive: true, plan: String(membership.plan || (cloudSavePass ? "DOTS_159_CREATOR" : "MAX_30D")).trim().toUpperCase(), saved: result[0]?.results || [] });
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
      if (!identity || identity.identityType !== "google" || !identity.email) return send(res, 401, { success: false, allowed: false, error: "Valid Google sign-in required" });
      await ensureUsersTable();
      const requestedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (requestedEmail && requestedEmail !== identity.email) {
        return send(res, 403, { success: false, allowed: false, error: "Signed-in account mismatch" });
      }

      await queryD1("UPDATE users SET plan=COALESCE(plan,'PRO_7D'), expires_at=COALESCE(expires_at, ?) WHERE enabled=1 AND plan='PRO_7D' AND expires_at IS NULL", [Math.floor(Date.now() / 1000) + 7 * 86400]);
      const result = await queryD1(
        "SELECT enabled,plan,expires_at FROM users WHERE email = ? COLLATE NOCASE LIMIT 1",
        [identity.email]
      );
      const rows = result[0]?.results || [];
      const row = rows[0] || {};
      const now = Math.floor(Date.now() / 1000);
      const plan = row.plan || (Number(row.enabled) === 1 ? "PRO_7D" : null);
      const expiry = row.expires_at;
      const active = Number(row.enabled) === 1 && Number(expiry) > now;
      const businessActive = active && String(plan || "").startsWith("BUSINESS_");
      const personalActive = active && !businessActive;
      const dotsResult = await queryD1("SELECT s.expires_at,p.features_json FROM dots_weekly_subscriptions s JOIN dots_weekly_packages p ON p.package_id=s.package_id WHERE s.email=? COLLATE NOCASE AND s.status IN ('active','pending','halted','paused') LIMIT 1", [identity.email]);
      let dotFeatures = [];
      try { const parsed = JSON.parse(dotsResult[0]?.results?.[0]?.features_json || "[]"); if (Array.isArray(parsed)) dotFeatures = parsed; } catch (_) {}
      const dotsLocationAllowed = Number(dotsResult[0]?.results?.[0]?.expires_at) > now && dotFeatures.includes("location_customization");
      return send(res, 200, { success: true, allowed: active || dotsLocationAllowed, personalActive: personalActive || dotsLocationAllowed, businessActive, dotsPackageActive: dotsLocationAllowed });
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
      if (!identity) return send(res, 401, { success: false, active: false, error: "Valid app session required" });
      await ensureUsersTable();
      if (identity.identityType === "guest") {
        const guestRow = await queryD1("SELECT id FROM users WHERE guest_code = ? AND identity_type = 'guest' LIMIT 1", [identity.guestCode]);
        if (!guestRow[0]?.results?.length) return send(res, 401, { success: false, active: false, error: "Guest session no longer exists" });
        const now = Math.floor(Date.now() / 1000);
        await queryD1("UPDATE users SET last_seen_at=?,updated_at=? WHERE guest_code=? AND identity_type='guest'", [now, now, identity.guestCode]);
        return send(res, 200, { success: true, active: false, planId: null, expiresAt: null, email: null, personalActive: false, businessActive: false, identityType: "guest" });
      }
      await queryD1("UPDATE users SET plan=COALESCE(plan,'PRO_7D'), expires_at=COALESCE(expires_at, ?) WHERE enabled=1 AND plan='PRO_7D' AND expires_at IS NULL", [Math.floor(Date.now() / 1000) + 7 * 86400]);
      const result = await queryD1(
        "SELECT enabled,plan,expires_at FROM users WHERE email = ? COLLATE NOCASE LIMIT 1",
        [identity.email]
      );
      const rows = result[0]?.results || [];
      const row = rows[0] || {};
      const now = Math.floor(Date.now() / 1000);
      const plan = row.plan || (Number(row.enabled) === 1 ? "PRO_7D" : null);
      const expiry = row.expires_at;
      const membershipActive = Number(row.enabled) === 1 && Number(expiry) > now;
      const dotResult = await queryD1("SELECT s.package_id,s.expires_at,p.dots_per_week,p.features_json FROM dots_weekly_subscriptions s JOIN dots_weekly_packages p ON p.package_id=s.package_id WHERE s.email=? COLLATE NOCASE AND s.status IN ('active','pending','halted','paused') LIMIT 1", [identity.email]);
      const dotRow = dotResult[0]?.results?.[0] || {};
      const dotsActive = Number(dotRow.expires_at) > now;
      let dotFeatures = [];
      try { const parsed = JSON.parse(dotRow.features_json || "[]"); if (Array.isArray(parsed)) dotFeatures = parsed; } catch (_) {}
      const features = new Set();
      if (membershipActive) {
        ["photoswipe_pro","notification_swipe","location_customization"].forEach(feature => features.add(feature));
        if (String(plan || "").includes("MAX") || String(plan || "").trim().toUpperCase() === "BUSINESS_30D") ["marker_studio","cloud_saves","max_drive","multiplayer","max_3d"].forEach(feature => features.add(feature));
      }
      if (dotsActive) dotFeatures.forEach(feature => features.add(feature));
      const active = membershipActive || dotsActive;
      const businessActive = membershipActive && String(plan || "").startsWith("BUSINESS_");
      const personalActive = active && !businessActive;
      const dotPlanIds = { dots_109: "DOTS_109_PRO", dots_124: "DOTS_124_PRO", dots_159: "DOTS_159_CREATOR", dots_199: "DOTS_199_MAX" };
      const effectivePlanId = membershipActive && (String(plan || "").includes("MAX") || String(plan || "").trim().toUpperCase() === "BUSINESS_30D") ? plan : (dotsActive ? dotPlanIds[dotRow.package_id] : (membershipActive ? (plan || "PRO_7D") : null));
      const effectiveExpiry = dotsActive && (!membershipActive || effectivePlanId === dotPlanIds[dotRow.package_id]) ? Number(dotRow.expires_at) : Number(expiry || 0);
      return send(res, 200, {
        success: true, active, planId: effectivePlanId || null,
        expiresAt: effectiveExpiry ? new Date(effectiveExpiry * 1000).toISOString() : null,
        email: identity.email, personalActive, businessActive, features: Array.from(features),
        dotPackage: dotsActive ? { packageId: dotRow.package_id, dotsPerWeek: Number(dotRow.dots_per_week)||0, expiresAt: new Date(Number(dotRow.expires_at)*1000).toISOString() } : null
      });
    } catch (error) {
      console.error("PRO badge status check failed", error?.message || "Unknown error");
      return send(res, 500, { success: false, active: false, error: "Unable to check PRO status" });
    }
  }




  // Studio publishing: all content is written to the unified posts table.
  if (req.method === "POST" && path === "/studio/publish") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) return send(res,503,{success:false,error:"D1 connection is not configured"});
    try {
      let raw="";
      for await (const chunk of req) { raw+=chunk; if(raw.length>16000) return send(res,413,{success:false,error:"Request too large"}); }
      const body=JSON.parse(raw||"{}");
      const identity=await resolveIdentity(body);
      if(!identity || identity.identityType!=="google" || !identity.email) return send(res,401,{success:false,error:"Sign in with Google to publish"});
      const contentKind=String(body.contentKind||"").trim().toLowerCase();
      const title=String(body.title||"").trim().slice(0,180);
      const topic=String(body.topic||"").trim().slice(0,100);
      let hashtags="";
      try{hashtags=normalizeHashtags(body.hashtags||"");}catch(error){return send(res,400,{success:false,error:error.message});}
      const link=String(body.link||"").trim();
      const legacyProduct={title:String(body.productTitle||"").trim(),image:String(body.productImage||"").trim(),link:String(body.productLink||"").trim()};
      const rawProducts=Array.isArray(body.products)?body.products:(legacyProduct.title||legacyProduct.image||legacyProduct.link?[legacyProduct]:[]);
      if(rawProducts.length>10)return send(res,400,{success:false,error:"Add up to 10 products per post"});
      const products=[];
      for(const rawProduct of rawProducts){
        const productTitle=String(rawProduct?.title||"").trim().slice(0,100);
        const productImageRaw=String(rawProduct?.image||rawProduct?.productImage||"").trim();
        const productLinkRaw=String(rawProduct?.link||rawProduct?.productLink||"").trim();
        if(!productTitle&&!productImageRaw&&!productLinkRaw)continue;
        if(!productTitle||!productImageRaw||!productLinkRaw)return send(res,400,{success:false,error:"Complete every product title, photo and page link"});
        let productImage,productLink;
        try{const parsed=new URL(productImageRaw);if(parsed.protocol!=="https:"||!parsed.hostname)throw new Error();productImage=parsed.href;}catch(_){return send(res,400,{success:false,error:"Use a valid HTTPS product photo URL"});}
        try{const parsed=new URL(productLinkRaw);if(parsed.protocol!=="https:"||!parsed.hostname)throw new Error();productLink=parsed.href;}catch(_){return send(res,400,{success:false,error:"Use a valid HTTPS product page link"});}
        products.push({title:productTitle,image:productImage,link:productLink});
      }
      const hasAnyProduct=products.length>0;
      const productCost=products.length*10;
      const productTitle=products[0]?.title||"";
      const productImage=products[0]?.image||null;
      const productLink=products[0]?.link||null;
      if(hasAnyProduct&&!["post","reel","long_form"].includes(contentKind))return send(res,400,{success:false,error:"Products can only be attached to Posts, Reels and Long-form videos"});
      const placeType=String(body.type||"").trim().slice(0,80);
      const placeSubtype=String(body.subtype||"").trim().slice(0,120);
      const rawAuthorPicture=String(body.authorPicture||"").trim().slice(0,2048);
      let authorPicture=null;
      if(rawAuthorPicture){
        try {
          const parsedPicture=new URL(rawAuthorPicture);
          const host=parsedPicture.hostname.toLowerCase();
          if(parsedPicture.protocol==="https:" && (host==="googleusercontent.com" || host.endsWith(".googleusercontent.com"))) {
            authorPicture=parsedPicture.href;
          }
        } catch (_) {
          // Profile photos are optional metadata; an invalid photo must never block publishing.
        }
      }
      const lat=body.lat===null||body.lat===undefined||body.lat===""?null:Number(body.lat);
      const lng=body.lng===null||body.lng===undefined||body.lng===""?null:Number(body.lng);
      const isPlace=contentKind==="place";
      if(isPlace){
        await ensureUsersTable();
        const membershipResult=await queryD1("SELECT plan,enabled,expires_at FROM users WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]);
        const membership=membershipResult[0]?.results?.[0]||null;
        if(!hasActiveBusinessPlan(membership)){
          return send(res,403,{success:false,error:"Adding places requires an active Business plan"});
        }
      }
      if(!["post","reel","long_form","place"].includes(contentKind)) return send(res,400,{success:false,error:"Choose Post, Reel, Long-form or Place"});
      if(!title || !topic) return send(res,400,{success:false,error:"A title and topic are required"});
      if((lat===null)!==(lng===null) || (isPlace && (lat===null||lng===null)) ||
         (lat!==null && (!Number.isFinite(lat)||lat < -90||lat > 90)) ||
         (lng!==null && (!Number.isFinite(lng)||lng < -180||lng > 180))) return send(res,400,{success:false,error:isPlace?"A place needs valid latitude and longitude":"Enter valid latitude and longitude coordinates"});
      if(link.length>2048) return send(res,400,{success:false,error:"Link is too long"});
      let mediaUrl;
      try { mediaUrl=new URL(link); } catch (_) { return send(res,400,{success:false,error:"Enter a valid HTTPS link"}); }
      if(mediaUrl.protocol!=="https:" || !mediaUrl.hostname) return send(res,400,{success:false,error:"Use an HTTPS link"});
      const now=Math.floor(Date.now()/1000);
      const createdOn=new Date(now*1000).toISOString();
      const requestId=String(body.requestId||"");
      const id=contentKind+"-"+(/^[A-Za-z0-9_-]{8,80}$/.test(requestId)?requestId:crypto.randomUUID());
      let imageUrl=null, postType="", subtype="";
      if(isPlace) {
        if(!placeType || !placeSubtype) return send(res,400,{success:false,error:"Place type and subtype are required"});
        const rawImage=String(body.image||"").trim();
        try { const parsedImage=new URL(rawImage); if(parsedImage.protocol!=="https:" || !parsedImage.hostname) throw new Error(); imageUrl=parsedImage.href; }
        catch (_) { return send(res,400,{success:false,error:"Enter a valid HTTPS place image URL"}); }
        postType=placeType;
        subtype=placeSubtype;
      } else {
        const rawHost=mediaUrl.hostname.toLowerCase();
        const host=rawHost.startsWith("www.")?rawHost.slice(4):rawHost;
        const isBasepic=host==="basepic.com"||host==="i.basepic.com";
        const isYoutube=host==="youtube.com"||host==="youtu.be"||host==="m.youtube.com";
        const isFileDitchVideo=(host==="fileditchvids.st"||host==="itsfileditchfiles.st")&&/\.(mp4|webm)$/i.test(mediaUrl.pathname);
        if(!isBasepic && !isYoutube && !isFileDitchVideo) return send(res,400,{success:false,error:"Use a YouTube, BasePic or uploaded FileDitch video link"});
        postType=isFileDitchVideo?(contentKind==="post"?"fileditch":contentKind):(isBasepic?(contentKind==="post"?"basepic":contentKind):"youtube");
        subtype=isFileDitchVideo?"fileditch_video":(isBasepic?(contentKind==="post"?"image_post":"basepic"):(contentKind==="post"?"video_post":(contentKind==="reel"?"youtube_short":"long_form")));
        if(isBasepic) imageUrl=mediaUrl.href;
        else if(isFileDitchVideo){
          try {
            const candidate=new URL(String(body.videoThumbnail||""));
            const thumbHost=candidate.hostname.toLowerCase();
            if(candidate.protocol==="https:"&&(thumbHost==="fileditchvids.st"||thumbHost==="itsfileditchfiles.st")) imageUrl=candidate.href;
          } catch (_) {}
        }
        else {
          const segments=mediaUrl.pathname.split("/").filter(Boolean);
          const videoId=mediaUrl.hostname.toLowerCase().includes("youtu.be")?segments[0]:
            (mediaUrl.searchParams.get("v")||((segments[0]==="shorts"||segments[0]==="embed")?segments[1]:""));
          if(/^[A-Za-z0-9_-]{6,20}$/.test(videoId||"")) imageUrl="https://img.youtube.com/vi/"+videoId+"/hqdefault.jpg";
        }
      }
      await ensurePostAnalyticsSchema();
      let info=await queryD1("PRAGMA table_info(posts)");
      let columns=new Set((info[0]?.results||[]).map(column=>column.name));
      if(!columns.has("products_json")){
        await queryD1("ALTER TABLE posts ADD COLUMN products_json TEXT");
        info=await queryD1("PRAGMA table_info(posts)");
        columns=new Set((info[0]?.results||[]).map(column=>column.name));
      }
      const required=["id","content_kind","title","topic","type","subtype","plan","lat","lng","image","link","plan2","createdOn","email","expiry_days","expires_at","source_table","source_id","post_code","created_at","updated_at","hashtags","product_title","product_image","product_link","products_json","author_picture"];
      if(required.some(column=>!columns.has(column))) return send(res,409,{success:false,error:"Unified posts storage is missing required columns"});
      const productTransactionId="product-attach:"+id;
      const insertSql="INSERT OR IGNORE INTO posts (id,content_kind,title,topic,hashtags,type,subtype,plan,lat,lng,image,link,plan2,createdOn,email,expiry_days,expires_at,source_table,source_id,post_code,created_at,updated_at,product_title,product_image,product_link,products_json,author_picture) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ?=0 OR EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?) RETURNING id";
      const statements=[];
      if(hasAnyProduct)statements.push({sql:"INSERT OR IGNORE INTO balance (email,amount) VALUES (?,100)",params:[identity.email]});
      statements.push({sql:insertSql,params:[id,contentKind,title,topic,hashtags||null,postType,subtype,"FREE",lat,lng,imageUrl,mediaUrl.href,"30D",createdOn,identity.email,30,now+30*86400,isPlace?"places":"studio",id,null,now,now,productTitle||null,productImage,productLink,hasAnyProduct?JSON.stringify(products):null,authorPicture,hasAnyProduct?1:0,identity.email,productCost]});
      if(hasAnyProduct){
        statements.push({sql:"UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM posts WHERE id=? AND email=? COLLATE NOCASE AND products_json IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=?)",params:[productCost,identity.email,productCost,id,identity.email,productTransactionId]});
        statements.push({sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'product_attachment',?,?,?,1 WHERE EXISTS (SELECT 1 FROM posts WHERE id=? AND email=? COLLATE NOCASE AND products_json IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=?)",params:[productTransactionId,identity.email,-productCost,"Product attachments ("+products.length+") · "+title,now,id,identity.email,productTransactionId]});
      }
      const batchResults=await queryD1Batch(statements);
      const insertResult=batchResults[hasAnyProduct?1:0];
      const insertedRows=Array.isArray(insertResult?.results)?insertResult.results:[];
      const isNewPost=insertedRows.some(row=>String(row.id||"")===id);
      const saved=await queryD1("SELECT id,content_kind,title,topic,hashtags,type,subtype,image,link,lat,lng,createdOn,email,product_title,product_image,product_link,products_json,author_picture FROM posts WHERE id=? AND email=? COLLATE NOCASE LIMIT 1",[id,identity.email]);
      if(!saved.length){
        const wallet=hasAnyProduct?await queryD1("SELECT amount FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]):[];
        if(hasAnyProduct)return send(res,402,{success:false,error:"You need "+productCost+" Dots to attach "+products.length+" product"+(products.length===1?"":"s")+".",balance:Number(wallet[0]?.amount)||0,requiredDots:productCost});
        return send(res,409,{success:false,error:"This publish request could not be saved. Please retry."});
      }
      if(isNewPost){
        void (async()=>{
          await ensureUsersTable();
          const profileRows=await queryD1("SELECT COALESCE(NULLIF(trim(name),''),substr(email,1,instr(email,'@')-1)) AS creator_name FROM users WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]);
          const creatorName=String(profileRows[0]?.results?.[0]?.creator_name||identity.email.split("@")[0]||"Creator").trim().slice(0,64);
          const followerRows=await queryD1(
            "SELECT follower.email AS email FROM user_follows follow JOIN users creator ON creator.id=follow.following_id JOIN users follower ON follower.id=follow.follower_id WHERE creator.email=? COLLATE NOCASE AND follower.email IS NOT NULL AND trim(follower.email)<>'' ORDER BY follow.created_at DESC",
            [identity.email]
          );
          const followerEmails=Array.from(new Set((followerRows[0]?.results||[]).map(row=>String(row.email||"").trim().toLowerCase()).filter(email=>email&&email!==identity.email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))));
          const secret=String(process.env.DOTS_CREDIT_CRON_SECRET||"");
          if(!secret||!followerEmails.length)return;
          const batches=[];
          for(let i=0;i<followerEmails.length;i+=100)batches.push(followerEmails.slice(i,i+100));
          await Promise.all(batches.map(async emails=>{
            const response=await fetch("https://sho1re1-payments.onrender.com/api/internal/followed-post",{
              method:"POST",
              headers:{"Content-Type":"application/json","x-dots-cron-secret":secret},
              body:JSON.stringify({postId:id,creatorName,thumbnail:imageUrl||"",emails}),
              signal:AbortSignal.timeout(15000)
            });
            const result=await response.json().catch(()=>({}));
            if(!response.ok||result.success!==true)console.warn("Followed-post push batch failed",{postId:id,status:response.status,delivered:result.delivered||0});
            else console.log("Followed-post push batch",{postId:id,recipients:emails.length,delivered:result.delivered||0});
          }));
        })().catch(error=>console.warn("Followed-post push dispatch failed",{postId:id,error:error?.message||"unknown"}));
      }
      return send(res,201,{success:true,chargedDots:hasAnyProduct?productCost:0,post:saved[0]});
    } catch(error) {
      console.error("Studio publish failed",error?.message||"Unknown error");
      return send(res,500,{success:false,error:"Unable to publish this item"});
    }
  }

  if (req.method === "POST" && path === "/post-analytics") {
    if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) return send(res,503,{success:false,error:"D1 connection is not configured"});
    try {
      let raw="";
      for await (const chunk of req) { raw+=chunk; if(raw.length>5000) return send(res,413,{success:false,error:"Request too large"}); }
      const body=JSON.parse(raw||"{}");
      const postId=String(body.postId||"").trim();
      const visitorId=String(body.visitorId||"").trim();
      const identity=await resolveIdentity(body);
      const likeVisitorId=identity?(identity.identityType==="google"?"google:"+identity.email:"guest:"+identity.guestCode):visitorId;
      const action=String(body.action||"").toLowerCase();
      if(!postId||postId.length>180||!visitorId||visitorId.length>100||!likeVisitorId||likeVisitorId.length>340||!["view","share","like","unlike","counts"].includes(action)) return send(res,400,{success:false,error:"Valid post, visitor and action are required"});
      await ensurePostAnalyticsSchema();
      const exists=await queryD1("SELECT id FROM posts WHERE id=? LIMIT 1",[postId]);
      if(!exists[0]?.results?.length) return send(res,404,{success:false,error:"Post not found"});
      if(action==="view"||action==="share"){
        const eventId=String(body.eventId||"").trim();
        if(!eventId||eventId.length>100) return send(res,400,{success:false,error:"Event ID required"});
        const event=await queryD1("INSERT OR IGNORE INTO post_analytics_events (event_id,post_id,event_type,visitor_id,created_at) VALUES (?,?,?,?,?) RETURNING event_id",[eventId,postId,action,visitorId,Math.floor(Date.now()/1000)]);
        if(event[0]?.results?.length) await queryD1("UPDATE posts SET "+(action==="view"?"views":"shares")+"=COALESCE("+(action==="view"?"views":"shares")+",0)+1 WHERE id=?",[postId]);
      } else if(action==="like"){
        const insertedLike=await queryD1("INSERT OR IGNORE INTO post_likes (post_id,visitor_id,created_at) VALUES (?,?,?) RETURNING post_id",[postId,likeVisitorId,Math.floor(Date.now()/1000)]);
        if(insertedLike[0]?.results?.length){
          const ownerRows=await queryD1("SELECT email,title FROM posts WHERE id=? LIMIT 1",[postId]);
          const ownerEmail=String(ownerRows[0]?.results?.[0]?.email||"").trim().toLowerCase();
          const postTitle=String(ownerRows[0]?.results?.[0]?.title||"your post").trim().slice(0,100);
          const isOwnerLiking=identity?.identityType==="google" && identity.email===ownerEmail;
          const internalSecret=String(process.env.DOTS_CREDIT_CRON_SECRET||"");
          if(ownerEmail && internalSecret){
            const ownerLikeId="google:"+ownerEmail;
            const likeCountRows=await queryD1("SELECT COUNT(*) AS total FROM post_likes WHERE post_id=? AND visitor_id<>?",[postId,ownerLikeId]);
            const nonOwnerLikeCount=Number(likeCountRows[0]?.results?.[0]?.total||0);
            const milestone=nonOwnerLikeCount===1?1:(nonOwnerLikeCount===3?3:0);
            if(milestone && !isOwnerLiking){
              fetch("https://sho1re1-payments.onrender.com/api/internal/post-like-milestone",{
                method:"POST",
                headers:{"Content-Type":"application/json","x-dots-cron-secret":internalSecret},
                body:JSON.stringify({email:ownerEmail,postId,title:postTitle,milestone})
              }).then(async response=>{
                if(!response.ok) console.warn("Post-like push request was rejected:",response.status);
              }).catch(error=>console.warn("Post-like push request failed:",error?.message||"unknown error"));
            }
          }
        }
        if(identity){
          await ensureUsersTable();
          const postTagsResult=await queryD1("SELECT hashtags FROM posts WHERE id=? LIMIT 1",[postId]);
          const rawPostTags=postTagsResult[0]?.results?.[0]?.hashtags||"";
          let postTagValues=[];
          try {
            const parsed=typeof rawPostTags==="string"?JSON.parse(rawPostTags):rawPostTags;
            postTagValues=Array.isArray(parsed)?parsed:String(rawPostTags).split(/[\s,]+/);
          } catch (_) {
            postTagValues=String(rawPostTags).split(/[\s,]+/);
          }
          const postTags=[];
          const postTagSeen=new Set();
          for(const value of postTagValues){
            const tag=String(value||"").replace(/^#+/,"").trim();
            const key=tag.toLowerCase();
            if(tag&&/^[\p{L}\p{N}_]{1,30}$/u.test(tag)&&!postTagSeen.has(key)){
              postTags.push(tag);
              postTagSeen.add(key);
              if(postTags.length>=10)break;
            }
          }
          if(postTags.length){
            const userWhere=identity.identityType==="google"?"email = ? COLLATE NOCASE":"guest_code = ?";
            const userKey=identity.identityType==="google"?identity.email:identity.guestCode;
            const userResult=await queryD1("SELECT hash_recom FROM users WHERE "+userWhere+" LIMIT 1",[userKey]);
            if(userResult[0]?.results?.length){
              let existing=[];
              try { const parsed=JSON.parse(userResult[0].results[0].hash_recom||"[]"); if(Array.isArray(parsed)) existing=parsed; } catch (_) {}
              const seen=new Set(existing.map(tag=>String(tag).replace(/^#+/,"").trim().toLowerCase()));
              for(const tag of postTags){const key=tag.toLowerCase();if(!seen.has(key)){existing.push("#"+tag);seen.add(key);}}
              existing=existing.slice(-50);
              await queryD1("UPDATE users SET hash_recom=?,updated_at=? WHERE "+userWhere,[JSON.stringify(existing),Math.floor(Date.now()/1000),userKey]);
            }
          }
        }
        await queryD1("UPDATE posts SET likes=(SELECT COUNT(*) FROM post_likes WHERE post_id=?) WHERE id=?",[postId,postId]);
      } else if(action==="unlike"){
        await queryD1("DELETE FROM post_likes WHERE post_id=? AND visitor_id=?",[postId,likeVisitorId]);
        await queryD1("UPDATE posts SET likes=(SELECT COUNT(*) FROM post_likes WHERE post_id=?) WHERE id=?",[postId,postId]);
      }
      const result=await queryD1("SELECT COALESCE(views,0) AS views,COALESCE(likes,0) AS likes,COALESCE(shares,0) AS shares,(SELECT 1 FROM post_likes WHERE post_id=? AND visitor_id=? LIMIT 1) AS liked FROM posts WHERE id=? LIMIT 1",[postId,likeVisitorId,postId]);
      return send(res,200,{success:true,postId,...(result[0]?.results?.[0]||{views:0,likes:0,shares:0,liked:0})});
    } catch(error) {
      console.error("Post analytics write failed",error?.message||"Unknown error");
      return send(res,500,{success:false,error:"Unable to update post analytics"});
    }
  }

  if (req.method !== "GET" || !["/places", "/media", "/notifications", "/posts-by-email", "/public-profile", "/map-index", "/feed-by-ids"].includes(path)) {
    return send(res, 404, { success: false, error: "Not found" });
  }

  if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_API_TOKEN) {
    return send(res, 503, { success: false, error: "D1 connection is not configured" });
  }

  try {
    if (path === "/notifications") {
      await queryD1("DELETE FROM notifications WHERE julianday(createdAt) <= julianday('now', '-24 hours')");
      const result = await queryD1("SELECT id,image,title,message,link,createdAt FROM notifications ORDER BY createdAt DESC");
      const notifications = result[0]?.results;
      if (!Array.isArray(notifications)) return send(res, 502, { success: false, error: "Unexpected D1 response" });
      return send(res, 200, { success: true, notifications });
    }

    const schemaResult = await queryD1("PRAGMA table_info(posts)");
    const postColumns = new Set((schemaResult[0]?.results || []).map(column => column.name));
    const unifiedPosts = postColumns.has("content_kind") && postColumns.has("expires_at");

    if (unifiedPosts) {
      await ensurePostAnalyticsSchema();
      await ensureUsersTable();
      const now = Math.floor(Date.now() / 1000);
      await queryD1("DELETE FROM posts WHERE expires_at IS NOT NULL AND expires_at <= ?", [now]);
      const productsJsonSelect=postColumns.has("products_json")?",products_json":",NULL AS products_json";
      const columns = "id,title,topic,type,subtype,plan,lat,lng,image,link,plan2,createdOn,email,content_kind,expiry_days,expires_at,post_code,COALESCE(views,0) AS views,COALESCE(likes,0) AS likes,COALESCE(shares,0) AS shares,hashtags,product_title,product_image,product_link,COALESCE((SELECT pfp FROM users WHERE users.email=posts.email COLLATE NOCASE LIMIT 1),author_picture) AS author_picture,(SELECT name FROM users WHERE users.email=posts.email COLLATE NOCASE LIMIT 1) AS author_name"+productsJsonSelect;

      function normalizeFeedRow(row, includeProducts) {
        const item = { ...row, sourceId: row.id };
        if (row.content_kind && row.content_kind !== "place") item.contentKind = row.content_kind;
        delete item.content_kind;
        delete item.expiry_days;
        delete item.expires_at;
        delete item.post_code;
        if (!includeProducts) delete item.products_json;
        return item;
      }

      // Small map index: enough for filters, nearby ranking and marker placement.
      // Full post payloads are fetched separately in 10-item carousel batches.
      if (path === "/map-index") {
        const mapColumns = "id,title,topic,type,subtype,plan,lat,lng,image,link,createdOn,email,content_kind,COALESCE(views,0) AS views,COALESCE(likes,0) AS likes,COALESCE(shares,0) AS shares,hashtags,product_title,product_image,product_link,COALESCE((SELECT pfp FROM users WHERE users.email=posts.email COLLATE NOCASE LIMIT 1),author_picture) AS author_picture,(SELECT name FROM users WHERE users.email=posts.email COLLATE NOCASE LIMIT 1) AS author_name";
        const result = await queryD1("SELECT " + mapColumns + " FROM posts ORDER BY createdOn DESC,id DESC");
        const rows = result[0]?.results;
        if (!Array.isArray(rows)) return send(res, 502, { success: false, error: "Unexpected D1 map index response" });
        return send(res, 200, { success: true, items: rows.map(row => normalizeFeedRow(row, false)) });
      }

      // Fetch exactly the requested carousel slice. IDs are supplied in the
      // client's current nearby/recommendation order and are never interpolated
      // into SQL; prepared parameters keep this endpoint injection-safe.
      if (path === "/feed-by-ids") {
        const requestedUrl = new URL(req.url || "/", "http://localhost");
        const rawIds = String(requestedUrl.searchParams.get("ids") || "");
        const ids = Array.from(new Set(rawIds.split(",").map(value => value.trim()).filter(Boolean)));
        if (!ids.length || ids.length > 10 || ids.some(id =>
          id.length > 180 || Array.from(id).some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)
        )) {
          return send(res, 400, { success: false, error: "Request between 1 and 10 valid post IDs" });
        }
        const placeholders = ids.map(() => "?").join(",");
        const result = await queryD1(
          "SELECT " + columns + " FROM posts WHERE id IN (" + placeholders + ")",
          ids
        );
        const rows = result[0]?.results;
        if (!Array.isArray(rows)) return send(res, 502, { success: false, error: "Unexpected D1 feed response" });
        const byId = new Map(rows.map(row => [String(row.id), normalizeFeedRow(row, true)]));
        const items = ids.map(id => byId.get(id)).filter(Boolean);
        return send(res, 200, { success: true, items });
      }

      if (path === "/public-profile") {
        const requestedUrl = new URL(req.url || "/", "http://localhost");
        const name = String(requestedUrl.searchParams.get("name") || "").trim().replace(/\s+/g, " ").slice(0, 32);
        if (!name) return send(res, 400, { success: false, error: "Profile name is required" });
        const usersResult = await queryD1(
          "SELECT id,name,pfp,email FROM users WHERE lower(trim(name))=lower(trim(?)) ORDER BY created_at ASC LIMIT 3",
          [name]
        );
        const users = usersResult[0]?.results || [];
        if (!users.length) return send(res, 404, { success: false, error: "Profile not found" });
        if (users.length > 1) return send(res, 409, { success: false, error: "More than one account uses this profile name. Ask the owner to choose a unique profile name." });
        const user = users[0];
        const postsResult = await queryD1(
          "SELECT " + columns + " FROM posts WHERE email=? COLLATE NOCASE ORDER BY createdOn DESC,id DESC",
          [String(user.email || "")]
        );
        return send(res, 200, {
          success: true,
          profile: { id: user.id, name: user.name || "Sawantwadi user", pfp: user.pfp || "" },
          posts: postsResult[0]?.results || []
        });
      }

      if (path === "/posts-by-email") {
        const requestedUrl = new URL(req.url || "/", "http://localhost");
        const email = String(requestedUrl.searchParams.get("email") || "").trim().toLowerCase();
        if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return send(res, 400, { success: false, error: "Valid email required" });
        }
        const result = await queryD1("SELECT " + columns + " FROM posts WHERE email = ? COLLATE NOCASE ORDER BY createdOn DESC", [email]);
        return send(res, 200, { success: true, posts: result[0]?.results || [], places: result[0]?.results || [] });
      }

      const result = await queryD1("SELECT " + columns + " FROM posts ORDER BY createdOn DESC, id DESC");
      const rows = result[0]?.results;
      if (!Array.isArray(rows)) return send(res, 502, { success: false, error: "Unexpected D1 response" });

      if (path === "/places") {
        const places = rows.filter(row => row.content_kind === "place").map(row => {
          const place = { ...row };
          delete place.content_kind; delete place.expiry_days; delete place.expires_at; delete place.post_code;
          return place;
        });
        return send(res, 200, { success: true, places });
      }

      const normalize = kind => rows.filter(row => row.content_kind === kind).map(row => {
        const item = { ...row, sourceId: row.source_id || row.id, contentKind: kind };
        delete item.content_kind; delete item.expiry_days; delete item.expires_at; delete item.post_code;
        return item;
      });
      return send(res, 200, {
        success: true,
        posts: normalize("post"),
        reels: normalize("reel"),
        long_forms: normalize("long_form")
      });
    }

    // Backward-compatible reads while the one-time D1 migration is pending.
    if (path === "/posts-by-email") {
      const requestedUrl = new URL(req.url || "/", "http://localhost");
      const email = String(requestedUrl.searchParams.get("email") || "").trim().toLowerCase();
      if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\\.[^\s@]+$/.test(email)) {
        return send(res, 400, { success: false, error: "Valid email required" });
      }
      const result = await queryD1(
        "SELECT id,title,topic,type,subtype,plan,lat,lng,image,link,plan2,createdOn,email FROM places WHERE email = ? COLLATE NOCASE ORDER BY id DESC",
        [email]
      );
      return send(res, 200, { success: true, places: result[0]?.results || [] });
    }

    if (path === "/media") {
      const columns = "id,title,topic,type,subtype,plan,lat,lng,image,link,plan2,createdOn,paymentOrderId,paymentUtr,paymentAmount,postCode,email";
      const [postsResult, reelsResult, longFormsResult] = await Promise.all([
        queryD1("SELECT " + columns + " FROM posts ORDER BY id DESC"),
        queryD1("SELECT " + columns + " FROM reels ORDER BY id DESC"),
        queryD1("SELECT " + columns + " FROM long_forms ORDER BY id DESC")
      ]);
      const normalizeMedia = (result, kind) => {
        const items = result[0]?.results;
        if (!Array.isArray(items)) throw new Error("Unexpected D1 " + kind + " response");
        return items.map(row => ({ ...row, sourceId: row.id, id: kind + "-" + row.id, contentKind: kind }));
      };
      return send(res, 200, {
        success: true,
        posts: normalizeMedia(postsResult, "post"),
        reels: normalizeMedia(reelsResult, "reel"),
        long_forms: normalizeMedia(longFormsResult, "long_form")
      });
    }

    const result = await queryD1(
      "SELECT id,title,topic,type,subtype,plan,lat,lng,image,link,plan2,createdOn FROM places ORDER BY id DESC"
    );
    const rows = result[0]?.results;
    if (!Array.isArray(rows)) return send(res, 502, { success: false, error: "Unexpected D1 response" });
    const places = rows.map(row => {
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
