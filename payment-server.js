import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 10000);
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
const CF_DATABASE_ID = process.env.CF_DATABASE_ID;
const CF_API_TOKEN = process.env.CF_API_TOKEN;
const FAMGATEWAY_API_KEY = process.env.FAMGATEWAY_API_KEY2 || process.env.FAMGATEWAY_API_KEY3 || process.env.FAMGATEWAY_API_KEY;
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "";
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "";
const RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "";
const RAZORPAY_WEEKLY_CYCLES = Math.min(520, Math.max(1, Number(process.env.RAZORPAY_WEEKLY_CYCLES || 520)));
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "89011073863-98b4vrionc2nvimj6ffec9b99qi6qjdt.apps.googleusercontent.com";
const APP_ORIGIN = process.env.APP_ORIGIN || "https://sawantwadi-by-the12.pages.dev";

const PLANS = Object.freeze({
  PRO_7D:       { coins: 50,  days: 7,  label: "PRO" },
  MAX_30D:      { coins: 200, days: 30, label: "MAX" },
  BUSINESS_PRO: { coins: 100, days: 7,  label: "BUSINESS PRO" },
  BUSINESS_MAX: { coins: 300, days: 30, label: "BUSINESS MAX" }
});

const DOTS_WEEKLY_PACKAGES = Object.freeze({
  dots_109: { dots: 109, priceEnv: "DOTS_WEEKLY_109_PRICE_PAISE", features: ["photoswipe_pro", "notification_swipe"] },
  dots_124: { dots: 124, priceEnv: "DOTS_WEEKLY_124_PRICE_PAISE", features: ["photoswipe_pro", "notification_swipe", "location_customization"] },
  dots_159: { dots: 159, priceEnv: "DOTS_WEEKLY_159_PRICE_PAISE", features: ["photoswipe_pro", "notification_swipe", "location_customization", "marker_studio", "cloud_saves"] },
  dots_199: { dots: 199, priceEnv: "DOTS_WEEKLY_199_PRICE_PAISE", features: ["photoswipe_pro", "notification_swipe", "location_customization", "marker_studio", "cloud_saves", "max_drive", "multiplayer", "max_3d"] }
});
function dotsWeeklyPricePaise(packageId) {
  const pack = DOTS_WEEKLY_PACKAGES[packageId];
  if (!pack) return 0;
  const amount = Number(process.env[pack.priceEnv] || 0);
  return Number.isSafeInteger(amount) && amount >= 100 ? amount : 0;
}

const GARAGE_CARS = Object.freeze({
  city_compact: { name: "City Compact", amount: 5, speedKmh: 140, className: "COMPACT" },
  sport_coupe: { name: "Sport Coupe", amount: 10, speedKmh: 180, className: "SPORT" },
  performance_sedan: { name: "Performance Sedan", amount: 20, speedKmh: 220, className: "PERFORMANCE" },
  supercar: { name: "Supercar", amount: 35, speedKmh: 280, className: "SUPERCAR" },
  hypercar: { name: "Hypercar", amount: 50, speedKmh: 350, className: "HYPERCAR" }
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Vary": "Origin",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Cache-Control": "no-store"
};

function send(res, status, body) {
  res.writeHead(status, { ...cors, "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}
function readBody(req, limit = 20000) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > limit) {
        reject(Object.assign(new Error("Request too large"), { status: 413 }));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); }
      catch { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}
function readRawBody(req, limit = 30000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("Request too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(Buffer.from(chunk));
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
function razorpayConfigured() {
  return process.env.DOTS_WEEKLY_AUTOPAY_ENABLED === "true" &&
    Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET && RAZORPAY_WEBHOOK_SECRET);
}
async function razorpayRequest(path, options = {}) {
  const auth = Buffer.from(RAZORPAY_KEY_ID + ":" + RAZORPAY_KEY_SECRET).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1" + path, {
    ...options,
    headers: {
      Authorization: "Basic " + auth,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Razorpay API returned HTTP", response.status, payload.error?.code || "");
    throw Object.assign(new Error(payload.error?.description || "Razorpay request failed"), { status: response.status >= 400 && response.status < 500 ? 400 : 502 });
  }
  return payload;
}
function validRazorpayWebhook(raw, supplied) {
  if (!RAZORPAY_WEBHOOK_SECRET || typeof supplied !== "string") return false;
  const expected = crypto.createHmac("sha256", RAZORPAY_WEBHOOK_SECRET).update(raw).digest();
  let actual;
  try { actual = Buffer.from(supplied, "hex"); } catch (_) { return false; }
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
function databaseConfigured() {
  return Boolean(CF_ACCOUNT_ID && CF_DATABASE_ID && CF_API_TOKEN);
}
function gatewayConfigured() {
  return Boolean(FAMGATEWAY_API_KEY);
}
function configured() {
  return databaseConfigured() && gatewayConfigured();
}
async function queryD1(sql, params = []) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(CF_ACCOUNT_ID)}/d1/database/${encodeURIComponent(CF_DATABASE_ID)}/query`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${CF_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql, params })
  });
  const payload = await response.json();
  if (!response.ok || payload.success !== true) {
    console.error("D1 request failed", response.status, payload.errors || []);
    throw new Error("Membership database request failed");
  }
  return payload.result?.[0]?.results || [];
}
async function queryD1Batch(statements) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(CF_ACCOUNT_ID)}/d1/database/${encodeURIComponent(CF_DATABASE_ID)}/query`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${CF_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ batch: statements })
  });
  const payload = await response.json();
  if (!response.ok || payload.success !== true) {
    console.error("D1 batch failed", response.status, payload.errors || []);
    throw new Error("Wallet update failed");
  }
  return payload.result || [];
}

async function ensureGoogleUser(identity) {
  const email = String(identity && identity.email || "").trim().toLowerCase();
  if (!email || email.length > 320) throw Object.assign(new Error("Verified Google email is required"), { status: 401 });
  const now = Math.floor(Date.now() / 1000);
  await queryD1(
    "INSERT OR IGNORE INTO users (id,email,guest_code,identity_type,plan,enabled,created_at,updated_at,last_seen_at,expires_at,logger) " +
    "VALUES (?, ?, NULL, 'google', NULL, 0, ?, ?, ?, NULL, NULL)",
    [crypto.randomUUID(), email, now, now, now]
  );
  await queryD1(
    "UPDATE users SET identity_type='google',updated_at=?,last_seen_at=? WHERE email=? COLLATE NOCASE",
    [now, now, email]
  );
}

let schemaReady;
async function ensureSchema() {
  if (!schemaReady) schemaReady = (async () => {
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
      "CHECK ((identity_type = 'guest' AND guest_code IS NOT NULL AND email IS NULL) OR (identity_type = 'google' AND email IS NOT NULL AND guest_code IS NULL))" +
      ")"
    );
    await queryD1("DROP TABLE IF EXISTS sho1re1_payment_orders");
    await queryD1("DROP TABLE IF EXISTS sho1re1_auth_sessions");
    await queryD1("CREATE TABLE IF NOT EXISTS sho1re1_garage_vehicles (email TEXT NOT NULL COLLATE NOCASE, vehicle_id TEXT NOT NULL, unlocked_at INTEGER NOT NULL, maintenance_until INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(email,vehicle_id))");
    await queryD1("CREATE TABLE IF NOT EXISTS sho1re1_garage_orders (order_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, vehicle_id TEXT NOT NULL, action TEXT NOT NULL, amount INTEGER NOT NULL, issued_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending')");
    // One case-insensitive, non-null row per Google email stores the live total.
    await queryD1("CREATE TABLE IF NOT EXISTS balance (email TEXT NOT NULL PRIMARY KEY COLLATE NOCASE, amount INTEGER NOT NULL DEFAULT 0 CHECK(amount >= 0))");
    let balanceColumns = await queryD1("PRAGMA table_info(balance)");
    const emailColumn = balanceColumns.find(column => column.name === "email");
    if (emailColumn && Number(emailColumn.notnull) !== 1) {
      await queryD1("CREATE TABLE IF NOT EXISTS balance_next (email TEXT NOT NULL PRIMARY KEY COLLATE NOCASE, amount INTEGER NOT NULL DEFAULT 0 CHECK(amount >= 0))");
      await queryD1("INSERT OR REPLACE INTO balance_next (email,amount) SELECT email,amount FROM balance WHERE email IS NOT NULL AND trim(email)<>''");
      await queryD1("DROP TABLE balance");
      await queryD1("ALTER TABLE balance_next RENAME TO balance");
    }
    const legacyLedger = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='sho1re1_coin_ledger' LIMIT 1");
    if (legacyLedger.length) await queryD1("INSERT OR IGNORE INTO balance (email,amount) SELECT email,COALESCE(SUM(delta),0) FROM sho1re1_coin_ledger GROUP BY email");
    await queryD1("CREATE TABLE IF NOT EXISTS orders (order_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, pack_id TEXT NOT NULL, coins INTEGER NOT NULL, amount INTEGER NOT NULL, issued_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', credited INTEGER NOT NULL DEFAULT 0)");
    const legacyOrders = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='sho1re1_coin_orders' LIMIT 1");
    if (legacyOrders.length) await queryD1("INSERT OR IGNORE INTO orders (order_id,email,pack_id,coins,amount,issued_at,status,credited) SELECT order_id,email,pack_id,coins,amount,issued_at,status,CASE WHEN status='paid' THEN 1 ELSE 0 END FROM sho1re1_coin_orders");
    await queryD1("CREATE INDEX IF NOT EXISTS orders_email_issued ON orders(email,issued_at DESC)");
    await queryD1("CREATE TABLE IF NOT EXISTS coin_plan_purchases (purchase_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, plan_id TEXT NOT NULL, coins INTEGER NOT NULL, days INTEGER NOT NULL, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending')");
    await queryD1("CREATE INDEX IF NOT EXISTS coin_plan_purchases_email_created ON coin_plan_purchases(email,created_at DESC)");
    await queryD1("DROP TABLE IF EXISTS daily_open_claims");
    await queryD1("CREATE TABLE IF NOT EXISTS coin_withdrawals (withdrawal_id TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE, email TEXT NOT NULL COLLATE NOCASE, coins INTEGER NOT NULL CHECK(coins>0), created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', claimed_at INTEGER, claim_id TEXT)");
    await queryD1("CREATE INDEX IF NOT EXISTS coin_withdrawals_email_created ON coin_withdrawals(email,created_at DESC)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_weekly_packages (package_id TEXT PRIMARY KEY, dots_per_week INTEGER NOT NULL CHECK(dots_per_week>0), price_paise INTEGER NOT NULL DEFAULT 0 CHECK(price_paise>=0), features_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_weekly_subscriptions (email TEXT NOT NULL PRIMARY KEY COLLATE NOCASE, package_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', started_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_order_id TEXT NOT NULL, updated_at INTEGER NOT NULL)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_weekly_orders (order_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, package_id TEXT NOT NULL, dots INTEGER NOT NULL, amount_paise INTEGER NOT NULL, issued_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', credited INTEGER NOT NULL DEFAULT 0, utr TEXT UNIQUE)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_weekly_orders_email_issued ON dots_weekly_orders(email,issued_at DESC)");
    const weeklyPackageColumns = await queryD1("PRAGMA table_info(dots_weekly_packages)");
    const weeklyPackageNames = new Set(weeklyPackageColumns.map(column => column.name));
    if (!weeklyPackageNames.has("razorpay_plan_id")) await queryD1("ALTER TABLE dots_weekly_packages ADD COLUMN razorpay_plan_id TEXT");
    if (!weeklyPackageNames.has("razorpay_plan_price_paise")) await queryD1("ALTER TABLE dots_weekly_packages ADD COLUMN razorpay_plan_price_paise INTEGER NOT NULL DEFAULT 0");
    const weeklySubscriptionColumns = await queryD1("PRAGMA table_info(dots_weekly_subscriptions)");
    const weeklySubscriptionNames = new Set(weeklySubscriptionColumns.map(column => column.name));
    if (!weeklySubscriptionNames.has("razorpay_subscription_id")) await queryD1("ALTER TABLE dots_weekly_subscriptions ADD COLUMN razorpay_subscription_id TEXT");
    if (!weeklySubscriptionNames.has("billing_provider")) await queryD1("ALTER TABLE dots_weekly_subscriptions ADD COLUMN billing_provider TEXT NOT NULL DEFAULT 'famgateway'");
    if (!weeklySubscriptionNames.has("auto_renew")) await queryD1("ALTER TABLE dots_weekly_subscriptions ADD COLUMN auto_renew INTEGER NOT NULL DEFAULT 0");
    if (!weeklySubscriptionNames.has("cancel_at_cycle_end")) await queryD1("ALTER TABLE dots_weekly_subscriptions ADD COLUMN cancel_at_cycle_end INTEGER NOT NULL DEFAULT 0");
    await queryD1("CREATE UNIQUE INDEX IF NOT EXISTS dots_weekly_subscriptions_razorpay_id ON dots_weekly_subscriptions(razorpay_subscription_id) WHERE razorpay_subscription_id IS NOT NULL");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_weekly_payments (payment_id TEXT PRIMARY KEY, subscription_id TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE, package_id TEXT NOT NULL, dots INTEGER NOT NULL, amount_paise INTEGER NOT NULL, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'paid', credited INTEGER NOT NULL DEFAULT 0, subscription_applied INTEGER NOT NULL DEFAULT 0)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_weekly_payments_email_created ON dots_weekly_payments(email,created_at DESC)");
    for (const [packageId, pack] of Object.entries(DOTS_WEEKLY_PACKAGES)) {
      await queryD1(
        "INSERT INTO dots_weekly_packages (package_id,dots_per_week,price_paise,features_json,active) VALUES (?,?,?,?,1) " +
        "ON CONFLICT(package_id) DO UPDATE SET dots_per_week=excluded.dots_per_week,price_paise=excluded.price_paise,features_json=excluded.features_json,active=1",
        [packageId,pack.dots,dotsWeeklyPricePaise(packageId),JSON.stringify(pack.features)]
      );
    }
    await queryD1("DROP TABLE IF EXISTS sho1re1_coin_ledger");
    await queryD1("DROP TABLE IF EXISTS sho1re1_coin_orders");
  })().catch(error => { schemaReady = null; throw error; });
  return schemaReady;
}

async function verifyGoogleCredential(token) {
  if (typeof token !== "string" || token.length < 100 || token.length > 12000) throw Object.assign(new Error("Google sign-in required"), { status: 401 });
  const response = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(token));
  if (!response.ok) throw Object.assign(new Error("Google sign-in expired. Sign in again."), { status: 401 });
  const identity = await response.json();
  if (identity.aud !== GOOGLE_CLIENT_ID || identity.email_verified !== "true" || !identity.email || !identity.sub || Number(identity.exp) * 1000 <= Date.now()) throw Object.assign(new Error("Google account could not be verified"), { status: 401 });
  return { sub: String(identity.sub), email: String(identity.email).trim().toLowerCase(), name: String(identity.name || "Sho1re1 user").slice(0, 80) };
}
async function verifyGarageIdentity(body) {
  if (body && body.credential) {
    const identity = await verifyGoogleCredential(body.credential);
    await ensureGoogleUser(identity);
    return identity;
  }
  const email = String(body && body.email || "").trim().toLowerCase();
  const sessionToken = String(body && body.sessionToken || "");
  if (!email || !sessionToken || sessionToken.length > 12000) throw Object.assign(new Error("Saved Sho1re1 sign-in required"), { status: 401 });
  let response;
  try {
    response = await fetch("https://sawantwadi-read-api.onrender.com/pro-status", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ email, sessionToken }), cache: "no-store" });
  } catch (_) { throw Object.assign(new Error("Could not validate your saved Sho1re1 session. Check your connection."), { status: 503 }); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success !== true || (result.email && String(result.email).trim().toLowerCase() !== email)) throw Object.assign(new Error("Your saved Sho1re1 session expired. Please sign in again."), { status: 401 });
  const identity = { sub: String(body.sub || email), email, name: String(body.name || email.split("@")[0]).slice(0, 80) };
  await ensureGoogleUser(identity);
  return identity;
}
function signContinuation(data) {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  const signature = crypto.createHmac("sha256", FAMGATEWAY_API_KEY).update(payload).digest("base64url");
  return payload + "." + signature;
}
function verifyContinuation(token, orderId) {
  if (typeof token !== "string" || token.length > 3000) throw Object.assign(new Error("Payment details are missing. Return to the plan page and retry."), { status: 401 });
  const parts = token.split(".");
  if (parts.length !== 2) throw Object.assign(new Error("Invalid payment details"), { status: 401 });
  const expected = crypto.createHmac("sha256", FAMGATEWAY_API_KEY).update(parts[0]).digest();
  let supplied;
  try { supplied = Buffer.from(parts[1], "base64url"); } catch { supplied = Buffer.alloc(0); }
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) throw Object.assign(new Error("Invalid payment details"), { status: 401 });
  let data;
  try { data = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")); } catch { throw Object.assign(new Error("Invalid payment details"), { status: 401 }); }
  if (data.orderId !== orderId || !data.sub || !data.email || !PLANS[data.planId] || !Number.isFinite(Number(data.payableAmount)) || !Number.isFinite(Number(data.issuedAt)) || Number(data.tokenExpiresAt) * 1000 <= Date.now()) throw Object.assign(new Error("Payment session expired. Choose your plan again."), { status: 401 });
  return data;
}
async function gatewayRequest(path, options = {}) {
  const response = await fetch("https://famgateway.in" + path, { ...options, headers: { "X-Api-Key": FAMGATEWAY_API_KEY, Accept: "application/json", ...(options.headers || {}) } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { console.error("FamGateway returned HTTP", response.status); throw new Error("Payment gateway request failed"); }
  return payload;
}
function gatewayData(payload) { return payload?.data || payload || {}; }
function paidStatus(payload) {
  const d = gatewayData(payload);
  return String(payload?.status || d?.status || "").toLowerCase() === "success" || String(d?.payment_status || "").toLowerCase() === "success";
}
async function authoritativeVerify(orderId) { return gatewayRequest("/api/verify-order.php?order_id=" + encodeURIComponent(orderId)); }

async function activatePaidOrder(data, verified) {
  const d = gatewayData(verified), utr = String(d.utr || d.bank_utr || d.transaction_id || "").trim(), amount = Number(d.payable_amount || d.amount || 0);
  if (!paidStatus(verified) || !utr || amount !== Number(data.payableAmount)) throw Object.assign(new Error("Payment is not confirmed for the expected amount"), { status: 409 });
  const now = Math.floor(Date.now() / 1000), plan = PLANS[data.planId];
  await ensureGoogleUser({ email: data.email });
  const rows = await queryD1("SELECT plan,enabled,created_at,expires_at,logger FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [data.email]);
  const current = rows[0] || null, orderStamp = String(data.issuedAt);
  if (current && String(current.created_at) === orderStamp) {
    const expiry = Number(current.expires_at) || 0;
    return { active: Number(current.enabled) === 1 && expiry > now, planId: current.plan, expiresAt: expiry ? new Date(expiry * 1000).toISOString() : null };
  }
  const oldExpiry = current && Number(current.enabled) === 1 ? Number(current.expires_at) || 0 : 0, expiry = Math.max(now, oldExpiry) + plan.days * 86400;
  await queryD1("UPDATE users SET plan=?,enabled=1,created_at=?,updated_at=?,last_seen_at=?,expires_at=?,logger=? WHERE email=? COLLATE NOCASE", [data.planId, orderStamp, now, now, expiry, data.sub, data.email]);
  return { active: true, planId: data.planId, expiresAt: new Date(expiry * 1000).toISOString() };
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  const url = new URL(req.url || "/", "http://localhost");
  if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { success: true, service: "sho1re1-payments", configured: configured() });
  if (!databaseConfigured()) return send(res, 503, { success: false, error: "Wallet database is not configured" });
  try {
    await ensureSchema();
    if (req.method === "POST" && url.pathname === "/api/dots/razorpay/webhook") {
      if (!RAZORPAY_WEBHOOK_SECRET) return send(res,503,{success:false,error:"Razorpay webhook secret is not configured."});
      const raw=await readRawBody(req),signature=String(req.headers["x-razorpay-signature"]||"");
      if(!validRazorpayWebhook(raw,signature))return send(res,401,{success:false,error:"Invalid Razorpay webhook signature."});
      let event;try{event=JSON.parse(raw)}catch(_){return send(res,400,{success:false,error:"Invalid webhook JSON."})}
      const eventName=String(event.event||""),sub=event.payload?.subscription?.entity||{},payment=event.payload?.payment?.entity||{};
      const subscriptionId=String(sub.id||"");
      if(!subscriptionId)return send(res,200,{success:true,ignored:true});
      const subRows=await queryD1("SELECT email,package_id,razorpay_subscription_id FROM dots_weekly_subscriptions WHERE razorpay_subscription_id=? LIMIT 1",[subscriptionId]);
      const linked=subRows[0];
      if(!linked)return send(res,200,{success:true,ignored:true});
      const now=Math.floor(Date.now()/1000);
      if(eventName==="subscription.charged"){
        const paymentId=String(payment.id||""),amountPaise=Number(payment.amount||0);
        const paymentStatus=String(payment.status||"").toLowerCase();
        if(!paymentId||paymentStatus!=="captured"||String(payment.currency||"").toUpperCase()!=="INR")return send(res,400,{success:false,error:"Razorpay charge is missing a captured INR payment."});
        const packageRows=await queryD1("SELECT dots_per_week,price_paise,razorpay_plan_id FROM dots_weekly_packages WHERE package_id=? AND active=1 LIMIT 1",[linked.package_id]);
        const packageRow=packageRows[0];
        if(!packageRow||amountPaise!==Number(packageRow.price_paise)||String(sub.plan_id||"")!==String(packageRow.razorpay_plan_id||""))return send(res,409,{success:false,error:"Razorpay weekly charge does not match the registered package."});
        const dots=Number(packageRow.dots_per_week)||0;
        await queryD1Batch([
          {sql:"INSERT OR IGNORE INTO dots_weekly_payments (payment_id,subscription_id,email,package_id,dots,amount_paise,created_at,status,credited,subscription_applied) VALUES (?,?,?,?,?,?,?,'paid',0,0)",params:[paymentId,subscriptionId,linked.email,linked.package_id,dots,amountPaise,Number(payment.created_at)||now]},
          {sql:"INSERT INTO balance (email,amount) SELECT email,dots FROM dots_weekly_payments WHERE payment_id=? AND credited=0 ON CONFLICT(email) DO UPDATE SET amount=amount+excluded.amount",params:[paymentId]},
          {sql:"UPDATE dots_weekly_payments SET credited=1 WHERE payment_id=? AND credited=0",params:[paymentId]},
          {sql:"INSERT INTO dots_weekly_subscriptions (email,package_id,status,started_at,expires_at,last_order_id,updated_at,razorpay_subscription_id,billing_provider,auto_renew,cancel_at_cycle_end) SELECT email,package_id,'active',?,?+604800,payment_id,?,subscription_id,'razorpay',1,0 FROM dots_weekly_payments WHERE payment_id=? AND credited=1 AND subscription_applied=0 AND subscription_id=? ON CONFLICT(email) DO UPDATE SET package_id=excluded.package_id,status='active',started_at=CASE WHEN dots_weekly_subscriptions.expires_at<=excluded.started_at THEN excluded.started_at ELSE dots_weekly_subscriptions.started_at END,expires_at=MAX(dots_weekly_subscriptions.expires_at,excluded.started_at)+604800,last_order_id=excluded.last_order_id,updated_at=excluded.updated_at,razorpay_subscription_id=excluded.razorpay_subscription_id,billing_provider='razorpay',auto_renew=CASE WHEN dots_weekly_subscriptions.cancel_at_cycle_end=1 THEN 0 ELSE 1 END,cancel_at_cycle_end=dots_weekly_subscriptions.cancel_at_cycle_end",params:[now,now,now,paymentId,subscriptionId]},
          {sql:"UPDATE dots_weekly_payments SET subscription_applied=1 WHERE payment_id=? AND credited=1 AND subscription_applied=0",params:[paymentId]}
        ]);
        return send(res,200,{success:true,credited:true});
      }
      const stateMap={"subscription.authenticated":"authenticated","subscription.activated":"active","subscription.pending":"pending","subscription.halted":"halted","subscription.paused":"paused","subscription.resumed":"active","subscription.cancelled":"cancelled","subscription.completed":"completed"};
      if(stateMap[eventName]){
        await queryD1("UPDATE dots_weekly_subscriptions SET status=?,auto_renew=CASE WHEN ? IN ('cancelled','completed','halted') THEN 0 WHEN ? IN ('active','resumed') AND cancel_at_cycle_end=0 THEN 1 ELSE auto_renew END,updated_at=? WHERE razorpay_subscription_id=?",[stateMap[eventName],stateMap[eventName],stateMap[eventName],now,subscriptionId]);
      }
      return send(res,200,{success:true,received:true});
    }

    if (req.method === "POST" && url.pathname === "/api/coins/app-open") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      await queryD1("INSERT OR IGNORE INTO balance (email,amount) VALUES (?,100)", [identity.email]);
      await queryD1("UPDATE balance SET amount=amount+10 WHERE email=? COLLATE NOCASE", [identity.email]);
      const rows = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      return send(res, 200, { success: true, awarded: true, coinsAwarded: 10, balance: Number(rows[0]?.balance) || 0 });
    }

    if (req.method === "POST" && url.pathname === "/api/coins") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      // Give each Google account its welcome grant exactly once. The unique
      // ledger reference makes retries and simultaneous requests safe.
      await queryD1("INSERT OR IGNORE INTO balance (email,amount) VALUES (?,100)", [identity.email]);
      const now = Math.floor(Date.now() / 1000);
      await queryD1Batch([
        { sql: "UPDATE balance SET amount=amount+(SELECT COALESCE(SUM(coins),0) FROM coin_withdrawals WHERE email=? COLLATE NOCASE AND status='pending' AND expires_at<=?) WHERE email=? COLLATE NOCASE", params: [identity.email,now,identity.email] },
        { sql: "UPDATE coin_withdrawals SET status='expired' WHERE email=? COLLATE NOCASE AND status='pending' AND expires_at<=?", params: [identity.email,now] }
      ]);
      const rows = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const transactions = await queryD1("SELECT delta,kind,note,created_at FROM (SELECT coins AS delta,'topup' AS kind,('Dots top-up · ' || pack_id) AS note,CAST(issued_at / 1000 AS INTEGER) AS created_at FROM orders WHERE email=? COLLATE NOCASE AND status='paid' UNION ALL SELECT -coins AS delta,'withdrawal' AS kind,'External redeem link created' AS note,created_at FROM coin_withdrawals WHERE email=? COLLATE NOCASE AND status IN ('pending','claimed','expired') UNION ALL SELECT coins AS delta,'withdrawal_refund' AS kind,'Expired redeem link refunded' AS note,expires_at AS created_at FROM coin_withdrawals WHERE email=? COLLATE NOCASE AND status='expired' UNION ALL SELECT -amount AS delta,'garage' AS kind,('Drive garage · ' || vehicle_id || ' · ' || action) AS note,CAST(issued_at / 1000 AS INTEGER) AS created_at FROM sho1re1_garage_orders WHERE email=? COLLATE NOCASE AND status='paid' UNION ALL SELECT -coins AS delta,'plan' AS kind,('Membership · ' || plan_id) AS note,created_at FROM coin_plan_purchases WHERE email=? COLLATE NOCASE AND status='paid' UNION ALL SELECT dots AS delta,'weekly_package' AS kind,('Weekly Dots package · ' || package_id) AS note,CAST(issued_at / 1000 AS INTEGER) AS created_at FROM dots_weekly_orders WHERE email=? COLLATE NOCASE AND status='paid' UNION ALL SELECT dots AS delta,'weekly_autopay' AS kind,('Weekly Dots AutoPay · ' || package_id) AS note,created_at FROM dots_weekly_payments WHERE email=? COLLATE NOCASE AND status='paid' AND credited=1) ORDER BY created_at DESC LIMIT 30", [identity.email, identity.email, identity.email, identity.email, identity.email, identity.email, identity.email]);
      const weeklyRows = await queryD1("SELECT s.package_id,s.status,s.started_at,s.expires_at,s.billing_provider,s.auto_renew,s.cancel_at_cycle_end,p.dots_per_week,p.features_json FROM dots_weekly_subscriptions s LEFT JOIN dots_weekly_packages p ON p.package_id=s.package_id WHERE s.email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const weekly = weeklyRows[0] || null;
      const weeklyActive = !!(weekly && ["active","pending","halted","paused"].includes(String(weekly.status)) && Number(weekly.expires_at) > now);
      let weeklyFeatures = [];
      try { const parsed = JSON.parse(weekly?.features_json || "[]"); if (Array.isArray(parsed)) weeklyFeatures = parsed; } catch (_) {}
      return send(res, 200, { success: true, email: identity.email, balance: Number(rows[0]?.balance) || 0, transactions: transactions.map(row => ({ delta: Number(row.delta), kind: row.kind, note: row.note, createdAt: Number(row.created_at) })), weeklyPackage: weekly ? { packageId: weekly.package_id, dotsPerWeek: Number(weekly.dots_per_week)||0, status: String(weekly.status||"expired"), active: weeklyActive, startedAt: Number(weekly.started_at)||0, expiresAt: Number(weekly.expires_at)||0, features: weeklyFeatures, billingProvider: weekly.billing_provider || "famgateway", autoRenew: Number(weekly.auto_renew)===1, cancelAtCycleEnd: Number(weekly.cancel_at_cycle_end)===1 } : null, topupsEnabled: process.env.COIN_TOPUPS_ENABLED === "true" && gatewayConfigured() });
    }

    if (req.method === "POST" && url.pathname === "/api/coins/withdrawals") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const coins = Number(body.coins);
      if (!Number.isSafeInteger(coins) || coins < 10 || coins > 1000000) return send(res, 400, { success: false, error: "Enter between 10 and 1,000,000 Dots." });
      const withdrawalId = crypto.randomUUID(), rawCode = crypto.randomBytes(32).toString("base64url");
      const codeHash = crypto.createHash("sha256").update(rawCode).digest("hex");
      const now = Math.floor(Date.now() / 1000), expiresAt = now + 7 * 86400;
      await queryD1Batch([
        { sql: "INSERT INTO coin_withdrawals (withdrawal_id,code_hash,email,coins,created_at,expires_at,status) SELECT ?,?,?,?,?,?,'pending' WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?)", params: [withdrawalId,codeHash,identity.email,coins,now,expiresAt,identity.email,coins] },
        { sql: "UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM coin_withdrawals WHERE withdrawal_id=? AND email=? COLLATE NOCASE)", params: [coins,identity.email,coins,withdrawalId,identity.email] }
      ]);
      const created = await queryD1("SELECT coins FROM coin_withdrawals WHERE withdrawal_id=? AND email=? COLLATE NOCASE LIMIT 1", [withdrawalId,identity.email]);
      if (!created.length) return send(res, 409, { success: false, error: "Insufficient Dot balance." });
      return send(res, 200, { success: true, withdrawal: { id: withdrawalId, code: rawCode, coins, email: identity.email, expiresAt, redeemUrl: APP_ORIGIN + "/redeem.html?code=" + encodeURIComponent(rawCode) } });
    }
    if (req.method === "POST" && url.pathname === "/api/coins/withdrawals/claim") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const code = String(body.code || "");
      if (!/^[A-Za-z0-9_-]{40,60}$/.test(code)) return send(res, 400, { success: false, error: "Invalid redeem code." });
      const codeHash = crypto.createHash("sha256").update(code).digest("hex"), now = Math.floor(Date.now() / 1000);
      const rows = await queryD1("SELECT withdrawal_id,email,coins,expires_at,status FROM coin_withdrawals WHERE code_hash=? LIMIT 1", [codeHash]), item = rows[0];
      if (!item) return send(res, 404, { success: false, error: "This redeem link is invalid." });
      if (String(item.email).toLowerCase() !== identity.email) return send(res, 403, { success: false, error: "This link belongs to a different Google account." });
      if (item.status === "claimed" && item.claim_id) return send(res, 200, { success: true, claim: { claimId: item.claim_id, email: identity.email, coins: Number(item.coins), status: "claimed", claimedAt: Number(item.claimed_at) || now, repeated: true } });
      if (Number(item.expires_at) <= now) return send(res, 410, { success: false, error: "This redeem link has expired." });
      if (item.status !== "pending") return send(res, 409, { success: false, error: "This redeem link has already been used." });
      const claimId = crypto.randomUUID();
      const confirmed = await queryD1("UPDATE coin_withdrawals SET status='claimed',claimed_at=?,claim_id=? WHERE withdrawal_id=? AND email=? COLLATE NOCASE AND status='pending' AND expires_at>? RETURNING coins,claim_id", [now,claimId,item.withdrawal_id,identity.email,now]);
      if (!confirmed.length) {
        const latest = await queryD1("SELECT status,coins,claim_id,claimed_at FROM coin_withdrawals WHERE withdrawal_id=? LIMIT 1", [item.withdrawal_id]);
        if (latest[0]?.status === "claimed" && latest[0]?.claim_id) return send(res, 200, { success: true, claim: { claimId: latest[0].claim_id, email: identity.email, coins: Number(latest[0].coins), status: "claimed", claimedAt: Number(latest[0].claimed_at) || now, repeated: true } });
        return send(res, 409, { success: false, error: "This redeem link has already been used or expired." });
      }
      return send(res, 200, { success: true, claim: { claimId: confirmed[0].claim_id, email: identity.email, coins: Number(confirmed[0].coins), status: "claimed", claimedAt: now } });
    }
    if (req.method === "GET" && url.pathname === "/api/dots/packages") {
      const rows = await queryD1("SELECT package_id,dots_per_week,price_paise,features_json FROM dots_weekly_packages WHERE active=1 ORDER BY dots_per_week ASC");
      const packages = rows.map(row => {
        let features = [];
        try { const parsed = JSON.parse(row.features_json || "[]"); if (Array.isArray(parsed)) features = parsed; } catch (_) {}
        const pricePaise = Number(row.price_paise) || 0;
        return { id: row.package_id, dotsPerWeek: Number(row.dots_per_week)||0, priceInr: pricePaise / 100, features, available: pricePaise >= 100 && (razorpayConfigured() || gatewayConfigured()) };
      });
      return send(res, 200, { success: true, billing: razorpayConfigured() ? "weekly-upi-autopay" : "weekly-manual-renewal", autoDebitSupported: razorpayConfigured(), packages });
    }

    if (req.method === "POST" && url.pathname === "/api/dots/packages/subscriptions") {
      if (!razorpayConfigured()) return send(res, 503, { success: false, error: "Weekly AutoPay is not configured yet." });
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const packageId = String(body.packageId || "").trim().toLowerCase(), pack = DOTS_WEEKLY_PACKAGES[packageId];
      if (!pack) return send(res, 400, { success: false, error: "Choose a valid weekly Dots package." });
      const catalogRows = await queryD1("SELECT price_paise,active,razorpay_plan_id,razorpay_plan_price_paise FROM dots_weekly_packages WHERE package_id=? LIMIT 1", [packageId]);
      const catalog = catalogRows[0], pricePaise = Number(catalog?.price_paise) || 0;
      if (!catalog || Number(catalog.active)!==1 || pricePaise<100) return send(res, 503, { success: false, error: "This weekly package has no valid price configured yet." });
      const now = Math.floor(Date.now()/1000);
      const currentRows = await queryD1("SELECT status,expires_at,razorpay_subscription_id,auto_renew FROM dots_weekly_subscriptions WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const current = currentRows[0];
      if (current && current.razorpay_subscription_id && !["cancelled","completed","halted"].includes(String(current.status))) {
        return send(res, 409, { success: false, error: "A weekly AutoPay subscription already exists for this account. Cancel it before choosing another package." });
      }
      if (current && String(current.status)==="active" && Number(current.expires_at)>now) {
        return send(res, 409, { success: false, error: "A weekly Dots package is already active on this account. Choose another package after it expires." });
      }

      let planId = String(catalog.razorpay_plan_id || "");
      if (!planId || Number(catalog.razorpay_plan_price_paise)!==pricePaise) {
        const plan = await razorpayRequest("/plans", {
          method: "POST",
          body: JSON.stringify({
            period: "weekly", interval: 1,
            item: { name: Number(pack.dots)+" Dots weekly", amount: pricePaise, currency: "INR", description: "Weekly Dots refill and app features" },
            notes: { package_id: packageId, dots_per_week: String(pack.dots) }
          })
        });
        planId = String(plan.id || "");
        if (!planId) throw new Error("Razorpay did not return a weekly plan ID.");
        await queryD1("UPDATE dots_weekly_packages SET razorpay_plan_id=?,razorpay_plan_price_paise=? WHERE package_id=?", [planId,pricePaise,packageId]);
      }

      const remote = await razorpayRequest("/subscriptions", {
        method: "POST",
        body: JSON.stringify({
          plan_id: planId, customer_notify: 1, quantity: 1,
          total_count: RAZORPAY_WEEKLY_CYCLES,
          notes: { email: identity.email, package_id: packageId, app: "THE12 Sawantwadi" }
        })
      });
      const subscriptionId = String(remote.id || ""), shortUrl = String(remote.short_url || "");
      if (!subscriptionId || !shortUrl) throw new Error("Razorpay did not return the subscription approval link.");
      await queryD1(
        "INSERT INTO dots_weekly_subscriptions (email,package_id,status,started_at,expires_at,last_order_id,updated_at,razorpay_subscription_id,billing_provider,auto_renew,cancel_at_cycle_end) " +
        "VALUES (?,?, 'created', ?, ?, ?, ?, ?, 'razorpay', 1, 0) " +
        "ON CONFLICT(email) DO UPDATE SET package_id=excluded.package_id,status='created',started_at=excluded.started_at,expires_at=excluded.expires_at,last_order_id=excluded.last_order_id,updated_at=excluded.updated_at,razorpay_subscription_id=excluded.razorpay_subscription_id,billing_provider='razorpay',auto_renew=1,cancel_at_cycle_end=0",
        [identity.email,packageId,now,now,"sub:"+subscriptionId,now,subscriptionId]
      );
      return send(res, 200, { success: true, subscription: { id: subscriptionId, approvalUrl: shortUrl, packageId, dotsPerWeek: pack.dots, weeklyPrice: pricePaise/100, cycles: RAZORPAY_WEEKLY_CYCLES } });
    }

    if (req.method === "POST" && url.pathname === "/api/dots/packages/subscriptions/verify") {
      if (!razorpayConfigured()) return send(res, 503, { success: false, error: "Weekly AutoPay is not configured." });
      const body = await readBody(req), identity = await verifyGarageIdentity(body), subscriptionId = String(body.subscriptionId || "");
      const rows = await queryD1("SELECT package_id,status,expires_at,razorpay_subscription_id,auto_renew,cancel_at_cycle_end FROM dots_weekly_subscriptions WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const row = rows[0];
      if (!row || row.razorpay_subscription_id!==subscriptionId) return send(res,404,{success:false,error:"This weekly AutoPay subscription was not found for this account."});
      const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]);
      return send(res,200,{success:true,status:Number(row.expires_at)>Math.floor(Date.now()/1000)&&row.status==="active"?"active":row.status,packageId:row.package_id,expiresAt:Number(row.expires_at)||0,balance:Number(wallet[0]?.balance)||0,autoRenew:Number(row.auto_renew)===1,cancelAtCycleEnd:Number(row.cancel_at_cycle_end)===1});
    }

    if (req.method === "POST" && url.pathname === "/api/dots/packages/cancel") {
      if (!razorpayConfigured()) return send(res,503,{success:false,error:"Weekly AutoPay is not configured."});
      const body=await readBody(req),identity=await verifyGarageIdentity(body);
      const rows=await queryD1("SELECT razorpay_subscription_id,status FROM dots_weekly_subscriptions WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]),row=rows[0];
      if(!row||!row.razorpay_subscription_id||["cancelled","completed"].includes(String(row.status)))return send(res,404,{success:false,error:"No active weekly AutoPay subscription was found."});
      await razorpayRequest("/subscriptions/"+encodeURIComponent(row.razorpay_subscription_id)+"/cancel",{
        method:"POST",body:JSON.stringify({cancel_at_cycle_end:1})
      });
      const now=Math.floor(Date.now()/1000);
      await queryD1("UPDATE dots_weekly_subscriptions SET auto_renew=0,cancel_at_cycle_end=1,updated_at=? WHERE email=? COLLATE NOCASE",[now,identity.email]);
      return send(res,200,{success:true,cancelAtCycleEnd:true,message:"Weekly AutoPay is cancelled after the current paid week."});
    }

    if (req.method === "POST" && url.pathname === "/api/dots/packages/orders") {
      if (!gatewayConfigured()) return send(res, 503, { success: false, error: "Payment gateway is not configured." });
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const packageId = String(body.packageId || "").trim().toLowerCase();
      const pack = DOTS_WEEKLY_PACKAGES[packageId];
      if (!pack) return send(res, 400, { success: false, error: "Choose a valid weekly Dots package." });
      const catalog = await queryD1("SELECT price_paise,active FROM dots_weekly_packages WHERE package_id=? LIMIT 1", [packageId]);
      const pricePaise = Number(catalog[0]?.price_paise) || 0;
      if (!catalog.length || Number(catalog[0].active) !== 1 || pricePaise < 100) {
        return send(res, 503, { success: false, error: "This weekly package is not priced yet." });
      }
      const gateway = await gatewayRequest("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: pricePaise / 100, customer_name: identity.name, customer_email: identity.email, redirect_url: APP_ORIGIN + "/wallet.html?dots=return" })
      });
      if (String(gateway.status || "").toLowerCase() !== "success") return send(res, 502, { success: false, error: "FamGateway could not create the weekly Dots payment." });
      const d = gatewayData(gateway), orderId = String(d.order_id || ""), payableAmount = Number(d.payable_amount || d.amount || 0);
      if (!orderId || !Number.isFinite(payableAmount) || Math.round(payableAmount * 100) < pricePaise) return send(res, 502, { success: false, error: "FamGateway returned an invalid weekly package order." });
      const payablePaise = Math.round(payableAmount * 100), issuedAt = Date.now();
      await queryD1("INSERT INTO dots_weekly_orders (order_id,email,package_id,dots,amount_paise,issued_at,status,credited) VALUES (?,?,?,?,?,?,'pending',0)", [orderId,identity.email,packageId,pack.dots,payablePaise,issuedAt]);
      return send(res, 200, { success: true, order: { orderId, packageId, dots: pack.dots, amount: payablePaise / 100, checkoutUrl: String(d.checkout_url || ""), upiIntent: String(d.upi_intent || "") } });
    }

    if (req.method === "POST" && url.pathname === "/api/dots/packages/verify") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body), orderId = String(body.orderId || "");
      if (!orderId || orderId.length > 100) return send(res, 400, { success: false, error: "Weekly package order ID required." });
      const rows = await queryD1("SELECT package_id,dots,amount_paise,status,credited FROM dots_weekly_orders WHERE order_id=? AND email=? COLLATE NOCASE LIMIT 1", [orderId,identity.email]);
      const order = rows[0];
      if (!order) return send(res, 404, { success: false, error: "This weekly Dots order does not belong to this Google account." });
      if (order.status !== "paid") {
        const verified = await authoritativeVerify(orderId);
        if (!paidStatus(verified)) return send(res, 200, { success: true, status: "pending" });
        const d = gatewayData(verified), utr = String(d.utr || d.bank_utr || d.transaction_id || "").trim(), paidAmount = Number(d.payable_amount || d.amount || 0);
        if (!utr || Math.round(paidAmount * 100) !== Number(order.amount_paise)) throw Object.assign(new Error("Weekly package payment is not confirmed for the expected amount."), { status: 409 });
        const now = Math.floor(Date.now() / 1000);
        await queryD1Batch([
          { sql: "INSERT INTO balance (email,amount) SELECT email,dots FROM dots_weekly_orders WHERE order_id=? AND email=? COLLATE NOCASE AND status='pending' AND credited=0 ON CONFLICT(email) DO UPDATE SET amount=amount+excluded.amount", params: [orderId,identity.email] },
          { sql: "UPDATE dots_weekly_orders SET status='paid',credited=1,utr=? WHERE order_id=? AND email=? COLLATE NOCASE AND status='pending' AND credited=0", params: [utr,orderId,identity.email] },
          { sql: "INSERT INTO dots_weekly_subscriptions (email,package_id,status,started_at,expires_at,last_order_id,updated_at) SELECT email,package_id,'active',?,?+604800,order_id,? FROM dots_weekly_orders WHERE order_id=? AND email=? COLLATE NOCASE AND status='paid' AND credited=1 AND NOT EXISTS (SELECT 1 FROM dots_weekly_subscriptions WHERE email=? COLLATE NOCASE AND last_order_id=?) ON CONFLICT(email) DO UPDATE SET package_id=excluded.package_id,status='active',started_at=CASE WHEN dots_weekly_subscriptions.expires_at<=? THEN excluded.started_at ELSE dots_weekly_subscriptions.started_at END,expires_at=MAX(dots_weekly_subscriptions.expires_at,excluded.started_at)+604800,last_order_id=excluded.last_order_id,updated_at=excluded.updated_at",
            params: [now,now,now,orderId,identity.email,identity.email,orderId,now] }
        ]);
      }
      const finalOrder = await queryD1("SELECT status,dots,package_id FROM dots_weekly_orders WHERE order_id=? AND email=? COLLATE NOCASE LIMIT 1", [orderId,identity.email]);
      if (finalOrder[0]?.status !== "paid") return send(res, 409, { success: false, error: "This payment could not be applied. Please contact support with your order ID." });
      const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const subscription = await queryD1("SELECT expires_at FROM dots_weekly_subscriptions WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      return send(res, 200, { success: true, status: "paid", repeated: Number(order.credited) === 1, dotsAdded: Number(finalOrder[0].dots), balance: Number(wallet[0]?.balance)||0, packageId: finalOrder[0].package_id, expiresAt: subscription[0]?.expires_at ? new Date(Number(subscription[0].expires_at)*1000).toISOString() : null });
    }

    if (req.method === "POST" && url.pathname === "/api/coins/orders") {
      if (process.env.COIN_TOPUPS_ENABLED !== "true") return send(res, 403, { success: false, error: "Dot top-ups are paused." });
      if (!gatewayConfigured()) return send(res, 503, { success: false, error: "Payment gateway is not configured." });
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const packs = { starter: { coins: 100, amount: 10 }, plus: { coins: 550, amount: 50 }, value: { coins: 1200, amount: 100 } }, pack = packs[String(body.packId || "")];
      if (!pack) return send(res, 400, { success: false, error: "Choose a valid coin pack." });
      const gateway = await gatewayRequest("/api/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: pack.amount, customer_name: identity.name, redirect_url: APP_ORIGIN + "/wallet.html?topup=return" }) });
      if (String(gateway.status || "").toLowerCase() !== "success") return send(res, 502, { success: false, error: "FamGateway could not create the payment order." });
      const d = gatewayData(gateway), orderId = String(d.order_id || ""), payableAmount = Number(d.payable_amount || d.amount || 0);
      if (!orderId || !Number.isFinite(payableAmount) || payableAmount < pack.amount) return send(res, 502, { success: false, error: "FamGateway returned an invalid order." });
      const issuedAt = Date.now();
      await queryD1("INSERT INTO orders (order_id,email,pack_id,coins,amount,issued_at,status,credited) VALUES (?,?,?,?,?,?,'pending',0)", [orderId, identity.email, String(body.packId), pack.coins, payableAmount, issuedAt]);
      return send(res, 200, { success: true, order: { orderId, checkoutUrl: String(d.checkout_url || ""), upiIntent: String(d.upi_intent || ""), coins: pack.coins, amount: payableAmount } });
    }
    if (req.method === "POST" && url.pathname === "/api/coins/verify") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body), orderId = String(body.orderId || "");
      if (!orderId || orderId.length > 100) return send(res, 400, { success: false, error: "Order ID required." });
      const rows = await queryD1("SELECT email,coins,amount,status,credited FROM orders WHERE order_id=? LIMIT 1", [orderId]), order = rows[0];
      if (!order || String(order.email).toLowerCase() !== identity.email) return send(res, 404, { success: false, error: "This coin order does not belong to this Google account." });
      if (order.status === "paid") return send(res, 200, { success: true, status: "paid" });
      const verified = await authoritativeVerify(orderId);
      if (!paidStatus(verified)) return send(res, 200, { success: true, status: "pending" });
      const d = gatewayData(verified), utr = String(d.utr || d.bank_utr || d.transaction_id || "").trim(), paidAmount = Number(d.payable_amount || d.amount || 0);
      if (!utr || paidAmount !== Number(order.amount)) throw Object.assign(new Error("Payment is not confirmed for the expected amount."), { status: 409 });
      // D1 batch is transactional: concurrent verify requests can credit an
      // order only once, and the paid flag rolls back if the balance write fails.
      await queryD1Batch([
        { sql: "INSERT INTO balance (email,amount) SELECT email,coins FROM orders WHERE order_id=? AND status='pending' AND credited=0 ON CONFLICT(email) DO UPDATE SET amount=amount+excluded.amount", params: [orderId] },
        { sql: "UPDATE orders SET status='paid',credited=1 WHERE order_id=? AND status='pending' AND credited=0", params: [orderId] }
      ]);
      return send(res, 200, { success: true, status: "paid", coinsAdded: Number(order.coins) });
    }

    if (req.method === "POST" && url.pathname === "/api/garage") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      await queryD1("INSERT OR IGNORE INTO balance (email,amount) VALUES (?,100)", [identity.email]);
      const rows = await queryD1("SELECT vehicle_id,unlocked_at,maintenance_until,updated_at FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE ORDER BY unlocked_at ASC", [identity.email]), now = Math.floor(Date.now() / 1000);
      const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      return send(res, 200, { success: true, email: identity.email, balance: Number(wallet[0]?.balance) || 0, cars: GARAGE_CARS, owned: rows.map(row => ({ vehicleId: row.vehicle_id, unlockedAt: Number(row.unlocked_at), maintenanceUntil: Number(row.maintenance_until), active: Number(row.maintenance_until) > now })) });
    }
    if (req.method === "POST" && url.pathname === "/api/garage/coin-purchase") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const vehicleId = String(body.vehicleId || ""), action = String(body.action || ""), vehicle = GARAGE_CARS[vehicleId];
      if (!vehicle || !["unlock", "maintenance"].includes(action)) return send(res, 400, { success: false, error: "Invalid garage purchase" });
      const now = Math.floor(Date.now() / 1000), issuedAt = Date.now(), orderId = crypto.randomUUID();
      const existing = await queryD1("SELECT maintenance_until FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=? LIMIT 1", [identity.email, vehicleId]);
      if (action === "unlock" && existing.length) return send(res, 409, { success: false, error: "This car is already unlocked." });
      if (action === "maintenance" && !existing.length) return send(res, 404, { success: false, error: "Unlock this car first." });
      const amount = Number(vehicle.amount);
      if (!Number.isSafeInteger(amount) || amount < 1) return send(res, 400, { success: false, error: "Invalid vehicle price." });
      await queryD1Batch([
        { sql: "INSERT INTO sho1re1_garage_orders (order_id,email,vehicle_id,action,amount,issued_at,status) SELECT ?,?,?,?,?,?,'paid' WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?) AND ((?='unlock' AND NOT EXISTS (SELECT 1 FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=?)) OR (?='maintenance' AND EXISTS (SELECT 1 FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=?)))", params: [orderId,identity.email,vehicleId,action,amount,issuedAt,identity.email,amount,action,identity.email,vehicleId,action,identity.email,vehicleId] },
        { sql: "UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM sho1re1_garage_orders WHERE order_id=? AND email=? COLLATE NOCASE AND status='paid')", params: [amount,identity.email,amount,orderId,identity.email] },
        { sql: "INSERT INTO sho1re1_garage_vehicles (email,vehicle_id,unlocked_at,maintenance_until,updated_at) SELECT ?,?,?,?,? WHERE ?='unlock' AND EXISTS (SELECT 1 FROM sho1re1_garage_orders WHERE order_id=? AND status='paid')", params: [identity.email,vehicleId,now,now+30*86400,now,action,orderId] },
        { sql: "UPDATE sho1re1_garage_vehicles SET maintenance_until=MAX(?,maintenance_until)+30*86400,updated_at=? WHERE email=? COLLATE NOCASE AND vehicle_id=? AND ?='maintenance' AND EXISTS (SELECT 1 FROM sho1re1_garage_orders WHERE order_id=? AND status='paid')", params: [now,now,identity.email,vehicleId,action,orderId] }
      ]);
      const order = await queryD1("SELECT order_id FROM sho1re1_garage_orders WHERE order_id=? AND email=? COLLATE NOCASE AND status='paid' LIMIT 1", [orderId,identity.email]);
      if (!order.length) {
        const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
        const balance = Number(wallet[0]?.balance) || 0;
        return send(res, 409, { success: false, error: balance < amount ? "Not enough Dots. You need " + (amount-balance) + " more." : "This vehicle purchase could not be completed. Refresh your garage and try again." });
      }
      const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const owned = await queryD1("SELECT maintenance_until FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=? LIMIT 1", [identity.email,vehicleId]);
      return send(res, 200, { success: true, vehicleId, action, coinsSpent: amount, balance: Number(wallet[0]?.balance) || 0, maintenanceUntil: Number(owned[0]?.maintenance_until) || 0 });
    }

    if (req.method === "POST" && url.pathname === "/api/garage/orders") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body), vehicleId = String(body.vehicleId || ""), action = String(body.action || ""), vehicle = GARAGE_CARS[vehicleId];
      if (!vehicle || !["unlock", "maintenance"].includes(action)) return send(res, 400, { success: false, error: "Invalid garage purchase" });
      const owned = await queryD1("SELECT vehicle_id FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=? LIMIT 1", [identity.email, vehicleId]);
      if (action === "maintenance" && !owned.length) return send(res, 404, { success: false, error: "Unlock this car first" });
      if (action === "unlock" && owned.length) return send(res, 409, { success: false, error: "This car is already unlocked. Pay its maintenance instead." });
      const gateway = await gatewayRequest("/api/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: vehicle.amount, customer_name: identity.name, redirect_url: APP_ORIGIN + "/?garage=return" }) });
      if (String(gateway.status || "").toLowerCase() !== "success") return send(res, 502, { success: false, error: "Gateway could not create the payment order" });
      const d = gatewayData(gateway), orderId = String(d.order_id || ""), payableAmount = Number(d.payable_amount || d.amount || 0);
      if (!orderId || !Number.isFinite(payableAmount) || payableAmount < vehicle.amount) return send(res, 502, { success: false, error: "Gateway returned an unexpected amount" });
      const issuedAt = Date.now(), token = signContinuation({ orderId, sub: identity.sub, email: identity.email, vehicleId, action, payableAmount, issuedAt, tokenExpiresAt: Math.floor(Date.now() / 1000) + 86400 });
      await queryD1("INSERT INTO sho1re1_garage_orders (order_id,email,vehicle_id,action,amount,issued_at,status) VALUES (?,?,?,?,?,?,'pending')", [orderId, identity.email, vehicleId, action, payableAmount, issuedAt]);
      return send(res, 200, { success: true, order: { orderId, vehicleId, action, amount: payableAmount, checkoutUrl: String(d.checkout_url || ""), qrUrl: String(d.qr_url || ""), upiIntent: String(d.upi_intent || ""), continuationToken: token, expiresAt: d.expires_at_ist || null } });
    }
    if (req.method === "POST" && url.pathname === "/api/garage/verify") {
      const body = await readBody(req), orderId = String(body.orderId || "");
      if (!orderId || orderId.length > 100) return send(res, 400, { success: false, error: "Order ID required" });
      const parts = String(body.continuationToken || "").split(".");
      if (parts.length !== 2) throw Object.assign(new Error("Invalid garage payment details"), { status: 401 });
      const expected = crypto.createHmac("sha256", FAMGATEWAY_API_KEY).update(parts[0]).digest(), supplied = Buffer.from(parts[1], "base64url");
      if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) throw Object.assign(new Error("Invalid garage payment details"), { status: 401 });
      let data; try { data = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")); } catch { throw Object.assign(new Error("Invalid garage payment details"), { status: 401 }); }
      const vehicle = GARAGE_CARS[data.vehicleId];
      if (data.orderId !== orderId || !vehicle || !["unlock", "maintenance"].includes(data.action) || !data.email || !data.sub || Number(data.payableAmount) < vehicle.amount || Number(data.tokenExpiresAt) * 1000 <= Date.now()) throw Object.assign(new Error("Garage payment session expired"), { status: 401 });
      const orders = await queryD1("SELECT email,vehicle_id,action,amount,issued_at,status FROM sho1re1_garage_orders WHERE order_id=? LIMIT 1", [orderId]), order = orders[0];
      if (!order || String(order.email).toLowerCase() !== String(data.email).toLowerCase() || order.vehicle_id !== data.vehicleId || order.action !== data.action || Number(order.amount) !== Number(data.payableAmount) || Number(order.issued_at) !== Number(data.issuedAt)) throw Object.assign(new Error("Garage order does not match this account"), { status: 403 });
      if (order.status === "paid") {
        const rows = await queryD1("SELECT maintenance_until FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=? LIMIT 1", [data.email, data.vehicleId]);
        return send(res, 200, { success: true, status: "paid", vehicleId: data.vehicleId, maintenanceUntil: Number(rows[0]?.maintenance_until) || 0 });
      }
      const verified = await authoritativeVerify(orderId);
      if (!paidStatus(verified)) return send(res, 200, { success: true, status: "pending" });
      const d = gatewayData(verified), utr = String(d.utr || d.bank_utr || d.transaction_id || "").trim(), paidAmount = Number(d.payable_amount || d.amount || 0);
      if (!utr || paidAmount !== Number(data.payableAmount)) throw Object.assign(new Error("Payment is not confirmed for the expected amount"), { status: 409 });
      const now = Math.floor(Date.now() / 1000), rows = await queryD1("SELECT maintenance_until FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=? LIMIT 1", [data.email, data.vehicleId]), current = rows[0];
      if (data.action === "unlock" && current) throw Object.assign(new Error("This car is already unlocked"), { status: 409 });
      if (data.action === "maintenance" && !current) throw Object.assign(new Error("This car is not unlocked"), { status: 404 });
      const until = data.action === "unlock" ? now + 30 * 86400 : Math.max(now, Number(current.maintenance_until) || 0) + 30 * 86400;
      if (data.action === "unlock") await queryD1("INSERT INTO sho1re1_garage_vehicles (email,vehicle_id,unlocked_at,maintenance_until,updated_at) VALUES (?,?,?,?,?)", [data.email, data.vehicleId, now, until, now]);
      else await queryD1("UPDATE sho1re1_garage_vehicles SET maintenance_until=?,updated_at=? WHERE email=? COLLATE NOCASE AND vehicle_id=?", [until, now, data.email, data.vehicleId]);
      await queryD1("UPDATE sho1re1_garage_orders SET status='paid' WHERE order_id=?", [orderId]);
      return send(res, 200, { success: true, status: "paid", vehicleId: data.vehicleId, maintenanceUntil: until });
    }

    if (req.method === "POST" && url.pathname === "/api/plans/purchase") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const planId = String(body.planId || ""), plan = PLANS[planId];
      const purchaseId = String(body.purchaseId || "");
      if (!plan) return send(res, 400, { success: false, error: "Choose a valid membership plan." });
      if (!/^[A-Za-z0-9_-]{16,80}$/.test(purchaseId)) return send(res, 400, { success: false, error: "A valid purchase reference is required." });
      await ensureGoogleUser(identity);
      const previous = await queryD1("SELECT plan_id,coins,status FROM coin_plan_purchases WHERE purchase_id=? AND email=? COLLATE NOCASE LIMIT 1", [purchaseId,identity.email]);
      if (previous[0]?.status === "paid") {
        const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
        const current = await queryD1("SELECT expires_at FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
        return send(res, 200, { success: true, repeated: true, planId: previous[0].plan_id, coinsSpent: Number(previous[0].coins), balance: Number(wallet[0]?.balance)||0, expiresAt: current[0]?.expires_at ? new Date(Number(current[0].expires_at)*1000).toISOString() : null });
      }
      const now = Math.floor(Date.now()/1000);
      await queryD1Batch([
        { sql: "INSERT OR IGNORE INTO coin_plan_purchases (purchase_id,email,plan_id,coins,days,created_at,status) SELECT ?,?,?,?,?,?,'pending' WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?)", params: [purchaseId,identity.email,planId,plan.coins,plan.days,now,identity.email,plan.coins] },
        { sql: "UPDATE balance SET amount=amount-(SELECT coins FROM coin_plan_purchases WHERE purchase_id=? AND email=? COLLATE NOCASE AND status='pending') WHERE email=? COLLATE NOCASE AND amount>=(SELECT coins FROM coin_plan_purchases WHERE purchase_id=? AND email=? COLLATE NOCASE AND status='pending') AND EXISTS (SELECT 1 FROM coin_plan_purchases WHERE purchase_id=? AND email=? COLLATE NOCASE AND status='pending')", params: [purchaseId,identity.email,identity.email,purchaseId,identity.email,purchaseId,identity.email] },
        { sql: "UPDATE coin_plan_purchases SET status='paid' WHERE purchase_id=? AND email=? COLLATE NOCASE AND status='pending'", params: [purchaseId,identity.email] },
        { sql: "UPDATE users SET plan=?,enabled=1,updated_at=?,last_seen_at=?,expires_at=MAX(?,COALESCE(expires_at,0))+?,logger=? WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM coin_plan_purchases WHERE purchase_id=? AND email=? COLLATE NOCASE AND status='paid')", params: [planId,now,now,now,plan.days*86400,identity.sub,identity.email,purchaseId,identity.email] }
      ]);
      const purchase = await queryD1("SELECT plan_id,coins,status FROM coin_plan_purchases WHERE purchase_id=? AND email=? COLLATE NOCASE LIMIT 1", [purchaseId,identity.email]);
      if (!purchase.length || purchase[0].status !== "paid") {
        const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
        return send(res, 409, { success: false, error: "Not enough Dots. You need " + Math.max(0,plan.coins-(Number(wallet[0]?.balance)||0)) + " more.", requiredCoins: plan.coins, balance: Number(wallet[0]?.balance)||0 });
      }
      const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const current = await queryD1("SELECT expires_at FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      return send(res, 200, { success: true, planId, coinsSpent: plan.coins, balance: Number(wallet[0]?.balance)||0, expiresAt: current[0]?.expires_at ? new Date(Number(current[0].expires_at)*1000).toISOString() : null });
    }

    if (req.method === "POST" && url.pathname === "/api/orders") {
      return send(res, 410, { success: false, error: "Membership plans are purchased with Dots only. Add coins to your wallet first." });
      const body = await readBody(req), identity = await verifyGarageIdentity(body), planId = String(body.planId || ""), plan = PLANS[planId];
      if (!plan) return send(res, 400, { success: false, error: "Unknown plan" });
      await ensureGoogleUser(identity);
      const gateway = await gatewayRequest("/api/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: plan.amount, customer_name: identity.name, redirect_url: APP_ORIGIN + "/pro.html?payment=return" }) });
      if (String(gateway.status || "").toLowerCase() !== "success") return send(res, 502, { success: false, error: "Gateway could not create the payment order" });
      const d = gatewayData(gateway), orderId = String(d.order_id || ""), payableAmount = Number(d.payable_amount || d.amount || 0);
      if (!orderId || !Number.isFinite(payableAmount) || payableAmount < plan.amount) return send(res, 502, { success: false, error: "Gateway returned an invalid order" });
      const issuedAt = Date.now(), continuationToken = signContinuation({ orderId, sub: identity.sub, email: identity.email, planId, payableAmount, issuedAt, tokenExpiresAt: Math.floor(Date.now() / 1000) + 7 * 86400 });
      return send(res, 200, { success: true, order: { orderId, planId, baseAmount: plan.amount, payableAmount, checkoutUrl: String(d.checkout_url || ""), qrUrl: String(d.qr_url || ""), upiIntent: String(d.upi_intent || ""), continuationToken, expiresAt: d.expires_at_ist || null } });
    }
    if (req.method === "POST" && url.pathname === "/api/verify") {
      return send(res, 410, { success: false, error: "Membership plans are purchased with Dots only." });
      const body = await readBody(req), orderId = String(body.orderId || "");
      if (!orderId || orderId.length > 100) return send(res, 400, { success: false, error: "Order ID required" });
      const data = verifyContinuation(body.continuationToken, orderId), verified = await authoritativeVerify(orderId);
      if (!paidStatus(verified)) return send(res, 200, { success: true, status: "pending" });
      const activation = await activatePaidOrder(data, verified);
      return send(res, 200, { success: true, status: "paid", activation });
    }
    if (req.method === "POST" && url.pathname === "/api/plans/cancel") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const now = Math.floor(Date.now()/1000);
      const rows = await queryD1("SELECT plan,enabled FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      if (!rows.length) return send(res, 404, { success: false, error: "Your account was not found." });
      await queryD1("UPDATE users SET plan=NULL,enabled=0,expires_at=NULL,updated_at=?,last_seen_at=? WHERE email=? COLLATE NOCASE", [now,now,identity.email]);
      return send(res, 200, { success: true, plan: "BASE", cancelled: true });
    }
    if (req.method === "POST" && url.pathname === "/api/subscription") {
      const body = await readBody(req);
      let identity = body.credential ? await verifyGoogleCredential(body.credential) : await verifyGarageIdentity(body);
      const email = String(identity?.email || body.email || "").trim().toLowerCase(), logger = String(identity?.sub || body.logger || "");
      if (!email || !logger || logger.length > 200) throw Object.assign(new Error("Saved Google account details are missing"), { status: 401 });
      await ensureGoogleUser(identity || { email });
      const rows = await queryD1("SELECT plan,enabled,created_at,expires_at,logger FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [email]), row = rows[0] || null, now = Math.floor(Date.now() / 1000);
      if (!row) return send(res, 200, { success: true, email, subscriptions: [] });
      if (row.logger && row.logger !== logger) throw Object.assign(new Error("This membership belongs to a different Google account"), { status: 403 });
      if (!row.logger) {
        if (!identity || identity.email !== email) throw Object.assign(new Error("Sign in once to link this existing membership to your Google account"), { status: 401 });
        await queryD1("UPDATE users SET logger=?,updated_at=?,last_seen_at=? WHERE email=? COLLATE NOCASE", [logger, now, now, email]);
      }
      const expiry = row.expires_at == null ? 0 : Number(row.expires_at);
      const subscriptions = [];
      if (Number(row.enabled) === 1 && (!expiry || expiry > now)) {
        subscriptions.push({
          family: row.plan && row.plan.startsWith("BUSINESS_") ? "BUSINESS" : "PERSONAL",
          planId: row.plan || "PRO_7D",
          expiresAt: expiry ? new Date(expiry * 1000).toISOString() : null
        });
      } else if (Number(row.enabled) === 1 && expiry && expiry <= now) {
        await queryD1("UPDATE users SET enabled=0,updated_at=? WHERE email=? COLLATE NOCASE", [now, email]);
      }
      const weeklyRows = await queryD1(
        "SELECT s.package_id,s.status,s.expires_at,s.billing_provider,s.auto_renew,s.cancel_at_cycle_end,p.dots_per_week " +
        "FROM dots_weekly_subscriptions s LEFT JOIN dots_weekly_packages p ON p.package_id=s.package_id " +
        "WHERE s.email=? COLLATE NOCASE LIMIT 1",
        [email]
      );
      const weekly = weeklyRows[0];
      const weeklyStatus = String(weekly?.status || "").toLowerCase();
      const weeklyExpiry = Number(weekly?.expires_at) || 0;
      if (weekly && weeklyExpiry > now && ["active","pending","halted","paused"].includes(weeklyStatus)) {
        const weeklyNames = {
          dots_109: "DOTS_109_PRO",
          dots_124: "DOTS_124_PRO",
          dots_159: "DOTS_159_PRO_PLUS",
          dots_199: "DOTS_199_MAX"
        };
        subscriptions.push({
          family: "DOTS",
          planId: weeklyNames[weekly.package_id] || "DOTS_WEEKLY",
          expiresAt: new Date(weeklyExpiry * 1000).toISOString(),
          dotsPerWeek: Number(weekly.dots_per_week) || 0,
          autoRenew: Number(weekly.auto_renew) === 1,
          cancelAtCycleEnd: Number(weekly.cancel_at_cycle_end) === 1,
          billingProvider: weekly.billing_provider || "famgateway"
        });
      }
      return send(res, 200, { success: true, email, subscriptions });
    }
    return send(res, 404, { success: false, error: "Not found" });
  } catch (error) {
    console.error("Payment API error:", error.message);
    return send(res, error.status || 500, { success: false, error: error.message || "Payment service error" });
  }
});
server.listen(PORT, () => console.log("Sho1re1 simple payment service listening on", PORT));
