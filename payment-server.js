import http from "node:http";
import crypto from "node:crypto";
import webpush from "web-push";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";

const PORT = Number(process.env.PORT || 10000);
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
const CF_DATABASE_ID = process.env.CF_DATABASE_ID;
const CF_API_TOKEN = process.env.CF_API_TOKEN;
const FAMGATEWAY_API_KEY = process.env.FAMGATEWAY_API_KEY2 || process.env.FAMGATEWAY_API_KEY3 || process.env.FAMGATEWAY_API_KEY;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "89011073863-98b4vrionc2nvimj6ffec9b99qi6qjdt.apps.googleusercontent.com";
const VAPID_PUBLIC_KEY = String(process.env.VAPID_PUBLIC_KEY || "");
const VAPID_PRIVATE_KEY = String(process.env.VAPID_PRIVATE_KEY || "");
const VAPID_SUBJECT = String(process.env.VAPID_SUBJECT || "mailto:support@sawantwadi.app");
const APP_ORIGIN = process.env.APP_ORIGIN || "https://sawantwadi-by-the12.pages.dev";
const WEBAUTHN_ORIGIN = String(process.env.WEBAUTHN_ORIGIN || new URL(APP_ORIGIN).origin);
const WEBAUTHN_RP_ID = String(process.env.WEBAUTHN_RP_ID || new URL(WEBAUTHN_ORIGIN).hostname);

const PLANS = Object.freeze({
  PRO_7D:       { coins: 50,  days: 7,  label: "PRO" },
  MAX_30D:      { coins: 200, days: 30, label: "MAX" },
  BUSINESS_30D: { coins: 300, days: 30, label: "BUSINESS" }
});

const DOTS_MONTHLY_PACKAGES = Object.freeze({
  dots_109: { dotsPerWeek: 10, pricePaise: 10900 },
  dots_124: { dotsPerWeek: 20, pricePaise: 12400 },
  dots_159: { dotsPerWeek: 30, pricePaise: 15900 },
  dots_199: { dotsPerWeek: 40, pricePaise: 19900 }
});
function dotsMonthlyPricePaise(packageId) {
  return Number(DOTS_MONTHLY_PACKAGES[packageId]?.pricePaise) || 0;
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
function createWalletId() {
  return "SW" + crypto.randomBytes(10).toString("hex").toUpperCase();
}
async function ensureWalletId(email) {
  const current = await queryD1(
    "SELECT wallet_id FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",
    [email]
  );
  if (current[0]?.wallet_id) return String(current[0].wallet_id);
  const candidate = createWalletId();
  await queryD1(
    "UPDATE balance SET wallet_id=? WHERE email=? COLLATE NOCASE AND (wallet_id IS NULL OR wallet_id='')",
    [candidate, email]
  );
  const saved = await queryD1(
    "SELECT wallet_id FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",
    [email]
  );
  const walletId = String(saved[0]?.wallet_id || "");
  if (!walletId) throw new Error("Wallet ID could not be created.");
  return walletId;
}
async function sendDotsPushOnce(eventId, email, notification) {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return;
  const ownerRows = await queryD1("SELECT owner_email FROM wallet_cards WHERE internal_email=? COLLATE NOCASE LIMIT 1",[email]);
  const pushEmail = String(ownerRows[0]?.owner_email || email).toLowerCase();
  const subscriptions = await queryD1(
    "SELECT endpoint,p256dh,auth FROM dots_push_subscriptions WHERE email=? COLLATE NOCASE",
    [pushEmail]
  );
  if (!subscriptions.length) return;
  const claimed = await queryD1(
    "INSERT OR IGNORE INTO dots_push_events (event_id,email,created_at) VALUES (?,?,?) RETURNING event_id",
    [eventId,pushEmail,Math.floor(Date.now()/1000)]
  );
  if (!claimed.length) return;
  webpush.setVapidDetails(VAPID_SUBJECT,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY);
  await Promise.all(subscriptions.map(async subscription => {
    try {
      await webpush.sendNotification(
        { endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth} },
        JSON.stringify(notification),
        { TTL: 86400 }
      );
    } catch (error) {
      const status = Number(error.statusCode || error.status || 0);
      if (status === 404 || status === 410) {
        await queryD1("DELETE FROM dots_push_subscriptions WHERE endpoint=?",[subscription.endpoint]).catch(()=>{});
      } else {
        console.warn("Dots push delivery failed:",status || error.message);
      }
    }
  }));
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
    const userColumns = await queryD1("PRAGMA table_info(users)");
    const userColumnNames = new Set(userColumns.map(column => column.name));
    for (const [name, definition] of [
      ["dots_package_id", "TEXT"],
      ["dots_package_started_at", "INTEGER"],
      ["dots_package_expires_at", "INTEGER"],
      ["dots_next_credit_at", "INTEGER"],
      ["dots_credit_cycle", "INTEGER NOT NULL DEFAULT 0"],
      ["dots_last_order_id", "TEXT"]
    ]) if (!userColumnNames.has(name)) await queryD1("ALTER TABLE users ADD COLUMN " + name + " " + definition);
    await queryD1("CREATE TABLE IF NOT EXISTS wallet_transactions (transaction_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, kind TEXT NOT NULL, delta INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, applied INTEGER NOT NULL DEFAULT 1)");
    await queryD1("CREATE INDEX IF NOT EXISTS wallet_transactions_email_created ON wallet_transactions(email,created_at DESC)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_credit_banks (bank_id TEXT PRIMARY KEY, owner_email TEXT NOT NULL COLLATE NOCASE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', reserve INTEGER NOT NULL DEFAULT 0 CHECK(reserve >= 0), status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_credit_banks_owner ON dots_credit_banks(owner_email,created_at DESC)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_credit_plans (plan_id TEXT PRIMARY KEY, bank_id TEXT NOT NULL, principal INTEGER NOT NULL CHECK(principal > 0), interest_bps INTEGER NOT NULL CHECK(interest_bps >= 0), duration_days INTEGER NOT NULL CHECK(duration_days > 0), active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_credit_plans_bank ON dots_credit_plans(bank_id,active,created_at DESC)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_credit_loans (loan_id TEXT PRIMARY KEY, bank_id TEXT NOT NULL, plan_id TEXT NOT NULL, lender_email TEXT NOT NULL COLLATE NOCASE, borrower_email TEXT NOT NULL COLLATE NOCASE, borrower_account_email TEXT NOT NULL COLLATE NOCASE, principal INTEGER NOT NULL, interest INTEGER NOT NULL, total_due INTEGER NOT NULL, due_at INTEGER NOT NULL, grace_until INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL, paid_at INTEGER, repaid_amount INTEGER NOT NULL DEFAULT 0)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_credit_loans_borrower ON dots_credit_loans(borrower_account_email,status,due_at DESC)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_credit_loans_bank ON dots_credit_loans(bank_id,status,created_at DESC)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_credit_bank_ledger (entry_id TEXT PRIMARY KEY, bank_id TEXT NOT NULL, loan_id TEXT, actor_email TEXT NOT NULL COLLATE NOCASE, kind TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_credit_bank_ledger_bank ON dots_credit_bank_ledger(bank_id,created_at DESC)");

    await queryD1("CREATE TABLE IF NOT EXISTS ads_purchases (purchase_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL, destination_url TEXT NOT NULL, placement TEXT NOT NULL, duration_days INTEGER NOT NULL, paid_dots INTEGER NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, sync_status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_push_subscriptions (endpoint TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_push_subscriptions_email ON dots_push_subscriptions(email)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_push_events (event_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, created_at INTEGER NOT NULL)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_webauthn_credentials (credential_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, public_key TEXT NOT NULL, counter INTEGER NOT NULL DEFAULT 0, transports TEXT NOT NULL DEFAULT '[]', device_type TEXT NOT NULL DEFAULT 'singleDevice', backed_up INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_used_at INTEGER)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_webauthn_credentials_email ON dots_webauthn_credentials(email)");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_webauthn_challenges (challenge_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, purpose TEXT NOT NULL, challenge TEXT NOT NULL, recipient_email TEXT, amount INTEGER, transfer_id TEXT, expires_at INTEGER NOT NULL, consumed_at INTEGER)");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_webauthn_challenges_expiry ON dots_webauthn_challenges(expires_at)");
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
    const migratedBalanceColumns = await queryD1("PRAGMA table_info(balance)");
    if (!migratedBalanceColumns.some(column => column.name === "wallet_id")) {
      await queryD1("ALTER TABLE balance ADD COLUMN wallet_id TEXT");
    }
    await queryD1("CREATE UNIQUE INDEX IF NOT EXISTS balance_wallet_id_unique ON balance(wallet_id) WHERE wallet_id IS NOT NULL AND wallet_id <> ''");
    await queryD1("CREATE TABLE IF NOT EXISTS wallet_cards (wallet_id TEXT PRIMARY KEY, owner_email TEXT NOT NULL COLLATE NOCASE, internal_email TEXT NOT NULL COLLATE NOCASE UNIQUE, label TEXT NOT NULL DEFAULT 'Dots Card', created_at INTEGER NOT NULL, is_primary INTEGER NOT NULL DEFAULT 0)");
    await queryD1("INSERT OR IGNORE INTO wallet_cards (wallet_id,owner_email,internal_email,label,created_at,is_primary) SELECT wallet_id,email,email,'Main card',CAST(strftime('%s','now') AS INTEGER),1 FROM balance WHERE wallet_id IS NOT NULL AND wallet_id<>''");
    await queryD1("CREATE TABLE IF NOT EXISTS wallet_card_theme_unlocks (email TEXT NOT NULL COLLATE NOCASE, theme_id TEXT NOT NULL, purchased_at INTEGER NOT NULL, PRIMARY KEY(email,theme_id))");
    await queryD1("CREATE TABLE IF NOT EXISTS wallet_card_theme_preferences (email TEXT NOT NULL PRIMARY KEY COLLATE NOCASE, theme_id TEXT NOT NULL DEFAULT 'classic', updated_at INTEGER NOT NULL)");
    await queryD1("CREATE TABLE IF NOT EXISTS wallet_community_themes (theme_id TEXT PRIMARY KEY, creator_email TEXT NOT NULL COLLATE NOCASE, name TEXT NOT NULL, image_url TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL, is_system INTEGER NOT NULL DEFAULT 0, price_dots INTEGER NOT NULL DEFAULT 10)");
    const communityThemeCols = await queryD1("PRAGMA table_info(wallet_community_themes)");
    if (!communityThemeCols.some(column => column.name === "is_system")) await queryD1("ALTER TABLE wallet_community_themes ADD COLUMN is_system INTEGER NOT NULL DEFAULT 0");
    if (!communityThemeCols.some(column => column.name === "price_dots")) await queryD1("ALTER TABLE wallet_community_themes ADD COLUMN price_dots INTEGER NOT NULL DEFAULT 10");
    await queryD1("CREATE TABLE IF NOT EXISTS wallet_community_theme_sales (sale_id TEXT PRIMARY KEY, theme_id TEXT NOT NULL, buyer_email TEXT NOT NULL COLLATE NOCASE, creator_email TEXT NOT NULL COLLATE NOCASE, price_dots INTEGER NOT NULL, purchased_at INTEGER NOT NULL, UNIQUE(theme_id,buyer_email))");
    await queryD1("CREATE INDEX IF NOT EXISTS wallet_community_theme_sales_creator ON wallet_community_theme_sales(creator_email,purchased_at DESC)");
    await queryD1("CREATE INDEX IF NOT EXISTS wallet_community_themes_status_created ON wallet_community_themes(status,created_at DESC)");
    const builtInThemeSeeds = [
      ["midnight","Midnight","https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1000&q=85"],
      ["ocean","Ocean","https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1000&q=85"],
      ["sunset","Sunset","https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1000&q=85"],
      ["forest","Forest","https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1000&q=85"],
      ["mountain","Mountain","https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=85"],
      ["marble","Marble","https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1000&q=85"],
      ["city","City Lights","https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1000&q=85"],
      ["nebula","Nebula","https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1000&q=85"],
      ["gold","Gold","https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=85"],
      ["aurora","Aurora","https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1000&q=85"]
    ];
    const themeSeedTime = Math.floor(Date.now()/1000);
    await queryD1Batch(builtInThemeSeeds.map(([id,name,image]) => ({sql:"INSERT OR IGNORE INTO wallet_community_themes (theme_id,creator_email,name,image_url,status,created_at,is_system) VALUES (?,'system@sawantwadi.internal',?,?,'active',?,1)",params:[id,name,image,themeSeedTime]})));
    const legacyLedger = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='sho1re1_coin_ledger' LIMIT 1");
    if (legacyLedger.length) await queryD1("INSERT OR IGNORE INTO balance (email,amount) SELECT email,COALESCE(SUM(delta),0) FROM sho1re1_coin_ledger GROUP BY email");
    await queryD1("CREATE TABLE IF NOT EXISTS orders (order_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, pack_id TEXT NOT NULL, coins INTEGER NOT NULL, amount INTEGER NOT NULL, issued_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', credited INTEGER NOT NULL DEFAULT 0)");
    const legacyOrders = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='sho1re1_coin_orders' LIMIT 1");
    if (legacyOrders.length) await queryD1("INSERT OR IGNORE INTO orders (order_id,email,pack_id,coins,amount,issued_at,status,credited) SELECT order_id,email,pack_id,coins,amount,issued_at,status,CASE WHEN status='paid' THEN 1 ELSE 0 END FROM sho1re1_coin_orders");
    await queryD1("CREATE INDEX IF NOT EXISTS orders_email_issued ON orders(email,issued_at DESC)");
    await queryD1("DROP TABLE IF EXISTS daily_open_claims");
    await queryD1("CREATE TABLE IF NOT EXISTS dots_package_orders (order_id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, package_id TEXT NOT NULL, dots INTEGER NOT NULL, amount_paise INTEGER NOT NULL, issued_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', credited INTEGER NOT NULL DEFAULT 0, utr TEXT UNIQUE)");
    const oldPackageOrders = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='dots_weekly_orders' LIMIT 1");
    if (oldPackageOrders.length) await queryD1("INSERT OR IGNORE INTO dots_package_orders (order_id,email,package_id,dots,amount_paise,issued_at,status,credited,utr) SELECT order_id,email,package_id,dots,amount_paise,issued_at,status,credited,utr FROM dots_weekly_orders");
    await queryD1("DROP TABLE IF EXISTS dots_weekly_orders");
    await queryD1("CREATE INDEX IF NOT EXISTS dots_package_orders_email_issued ON dots_package_orders(email,issued_at DESC)");
    const legacySubTable = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='dots_weekly_subscriptions' LIMIT 1");
    if (legacySubTable.length) {
      // Older versions of this table did not contain next_credit_at. Detect
      // the column before reading it so schema upgrades never break wallet reads.
      const legacySubColumns = await queryD1("PRAGMA table_info(dots_weekly_subscriptions)");
      const hasLegacyNextCredit = legacySubColumns.some(column => column.name === "next_credit_at");
      const legacySelect = "SELECT email,package_id,status,started_at,expires_at,last_order_id" +
        (hasLegacyNextCredit ? ",next_credit_at" : "") +
        " FROM dots_weekly_subscriptions";
      const legacySubs = await queryD1(legacySelect);
      for (const sub of legacySubs) {
        const nextCreditAt = Number(sub.next_credit_at) > 0
          ? Number(sub.next_credit_at)
          : Number(sub.started_at) + 604800;
        await queryD1("UPDATE users SET dots_package_id=?,dots_package_started_at=?,dots_package_expires_at=?,dots_last_order_id=?,dots_next_credit_at=?,dots_credit_cycle=MAX(0,CAST((?-?)/604800 AS INTEGER)) WHERE email=? COLLATE NOCASE AND (dots_last_order_id IS NULL OR dots_package_expires_at<?)",
          [sub.package_id,sub.started_at,sub.expires_at,sub.last_order_id,nextCreditAt,nextCreditAt,sub.started_at,sub.email,sub.expires_at]);
      }
    }
    const legacyCreditTable = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='dots_monthly_credit_ledger' LIMIT 1");
    if (legacyCreditTable.length) {
      const oldCredits = await queryD1("SELECT credit_id,email,dots,created_at,order_id,cycle_no FROM dots_monthly_credit_ledger WHERE credited=1");
      for (const credit of oldCredits) await queryD1("INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) VALUES (?,?,?,?,?,?,1)",
        ["dots:"+credit.order_id+":"+credit.cycle_no,credit.email,"package_credit",Number(credit.dots),"Weekly Dots package credit",Number(credit.created_at)]);
    }
    const legacyPlanTable = await queryD1("SELECT name FROM sqlite_master WHERE type='table' AND name='coin_plan_purchases' LIMIT 1");
    if (legacyPlanTable.length) {
      const oldPlans = await queryD1("SELECT purchase_id,email,plan_id,coins,created_at FROM coin_plan_purchases WHERE status='paid'");
      for (const purchase of oldPlans) await queryD1("INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) VALUES (?,?,?,?,?,?,1)",
        ["plan:"+purchase.purchase_id,purchase.email,"membership",-Number(purchase.coins),"Membership · "+purchase.plan_id,Number(purchase.created_at)]);
    }
    await queryD1("DROP TABLE IF EXISTS dots_monthly_credit_ledger");
    await queryD1("DROP TABLE IF EXISTS coin_plan_purchases");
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
    if (body && body.walletId) {
      const selected = await queryD1("SELECT wallet_id,internal_email FROM wallet_cards WHERE wallet_id=? AND owner_email=? COLLATE NOCASE LIMIT 1", [String(body.walletId).trim().toUpperCase(), identity.email]);
      if (!selected.length) throw Object.assign(new Error("That wallet card does not belong to this Google account."), { status: 403 });
      return { ...identity, accountEmail: identity.email, email: String(selected[0].internal_email).toLowerCase(), walletId: String(selected[0].wallet_id) };
    }
    return { ...identity, accountEmail: identity.email };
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
  if (body && body.walletId) {
    const selected = await queryD1("SELECT wallet_id,internal_email FROM wallet_cards WHERE wallet_id=? AND owner_email=? COLLATE NOCASE LIMIT 1", [String(body.walletId).trim().toUpperCase(), identity.email]);
    if (!selected.length) throw Object.assign(new Error("That wallet card does not belong to this Google account."), { status: 403 });
    return { ...identity, accountEmail: identity.email, email: String(selected[0].internal_email).toLowerCase(), walletId: String(selected[0].wallet_id) };
  }
  return { ...identity, accountEmail: identity.email };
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

async function applyDueMonthlyDots(email = null, now = Math.floor(Date.now()/1000)) {
  const rows = await queryD1(
    "SELECT email,dots_package_id AS package_id,dots_last_order_id AS last_order_id,dots_package_started_at AS started_at,dots_next_credit_at AS next_credit_at,dots_package_expires_at AS expires_at,dots_credit_cycle AS cycle FROM users WHERE " +
    (email ? "email=? COLLATE NOCASE AND " : "") +
    "identity_type='google' AND dots_package_id IS NOT NULL AND dots_package_expires_at>? AND dots_next_credit_at>0 AND dots_next_credit_at<=? ORDER BY dots_next_credit_at ASC LIMIT 500",
    email ? [email,now,now] : [now,now]
  );
  for (const row of rows) {
    const dots=Number(DOTS_MONTHLY_PACKAGES[row.package_id]?.dotsPerWeek)||0;
    if(!dots)continue;
    let next=Number(row.next_credit_at)||0;
    let cycle=Math.max(1,Number(row.cycle)||1);
    while(next<=now&&next<Number(row.expires_at)&&cycle<=4){
      const transactionId="dots:"+String(row.last_order_id)+":"+cycle;
      await queryD1Batch([
        {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'package_credit',?,?,?,0 WHERE EXISTS (SELECT 1 FROM users WHERE email=? COLLATE NOCASE AND dots_last_order_id=? AND dots_next_credit_at=? AND dots_package_expires_at>?)",params:[transactionId,row.email,dots,"Weekly Dots package credit",next,row.email,row.last_order_id,next,now]},
        {sql:"UPDATE balance SET amount=amount+(SELECT delta FROM wallet_transactions WHERE transaction_id=? AND applied=0) WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[transactionId,row.email,transactionId]},
        {sql:"UPDATE users SET dots_next_credit_at=?,dots_credit_cycle=?,updated_at=? WHERE email=? COLLATE NOCASE AND dots_last_order_id=? AND dots_next_credit_at=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[next+604800,cycle+1,now,row.email,row.last_order_id,next,transactionId]},
        {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[transactionId]}
      ]);
      await sendDotsPushOnce(transactionId,row.email,{title:"+"+dots.toLocaleString()+" Dots",body:"Your monthly package credit is ready. Your wallet balance has been updated.",tag:"dots-credit-"+transactionId,data:{url:"/wallet.html"}}).catch(error=>console.warn("Dots package push skipped:",error.message));
      next+=604800;cycle++;
    }
  }
  await queryD1("UPDATE users SET dots_package_id=NULL,dots_next_credit_at=NULL WHERE dots_package_id IS NOT NULL AND dots_package_expires_at<=?",[now]);
}


async function settleCreditLoan(loanId, now = Math.floor(Date.now()/1000), requireDue = false) {
  const loanRows = await queryD1("SELECT loan_id,bank_id,lender_email,borrower_email,principal,interest,total_due,due_at,grace_until,status FROM dots_credit_loans WHERE loan_id=? LIMIT 1",[loanId]);
  const loan = loanRows[0];
  if (!loan || !["active","overdue"].includes(String(loan.status))) return { paid: false, loan };
  const transactionId = "credit:loan:" + loanId + ":repay";
  await queryD1Batch([
    {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,borrower_email,'loan_repayment',-total_due,?, ?,0 FROM dots_credit_loans WHERE loan_id=? AND status IN ('active','overdue') AND (?=0 OR due_at<=?) AND EXISTS (SELECT 1 FROM balance WHERE email=dots_credit_loans.borrower_email COLLATE NOCASE AND amount>=dots_credit_loans.total_due)",params:[transactionId,"Dots loan repayment · "+loanId,now,loanId,requireDue?1:0,now]},
    {sql:"UPDATE balance SET amount=amount+(SELECT delta FROM wallet_transactions WHERE transaction_id=? AND applied=0) WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[transactionId,loan.borrower_email,transactionId]},
    {sql:"UPDATE dots_credit_banks SET reserve=reserve+? WHERE bank_id=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[Number(loan.total_due),loan.bank_id,transactionId]},
    {sql:"UPDATE dots_credit_loans SET status='paid',paid_at=?,repaid_amount=total_due WHERE loan_id=? AND status IN ('active','overdue') AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[now,loanId,transactionId]},
    {sql:"INSERT OR IGNORE INTO dots_credit_bank_ledger (entry_id,bank_id,loan_id,actor_email,kind,amount,note,created_at) SELECT ?,bank_id,loan_id,borrower_email,'loan_repayment',total_due,'Loan principal and interest repaid',? FROM dots_credit_loans WHERE loan_id=? AND status='paid' AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[transactionId+":bank",now,loanId,transactionId]},
    {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[transactionId]}
  ]);
  const afterRows = await queryD1("SELECT status FROM dots_credit_loans WHERE loan_id=? LIMIT 1",[loanId]);
  const paid = String(afterRows[0]?.status||"") === "paid";
  if (paid) {
    await Promise.all([
      sendDotsPushOnce("credit-loan:"+loanId+":paid:borrower",loan.borrower_email,{title:"Loan repaid",body:"Your "+Number(loan.total_due).toLocaleString()+" Dots loan repayment is complete.",tag:"credit-loan-"+loanId,data:{url:"/credit.html"}}).catch(error=>console.warn("Loan repayment borrower push skipped:",error.message)),
      sendDotsPushOnce("credit-loan:"+loanId+":paid:lender",loan.lender_email,{title:"+"+Number(loan.total_due).toLocaleString()+" Dots returned",body:"A Dots loan was repaid with interest. Your bank reserve has been updated.",tag:"credit-loan-lender-"+loanId,data:{url:"/credit.html"}}).catch(error=>console.warn("Loan repayment lender push skipped:",error.message))
    ]);
  }
  return { paid, loan };
}
async function applyDueCreditLoans(email = null, now = Math.floor(Date.now()/1000)) {
  const rows = await queryD1(
    "SELECT loan_id FROM dots_credit_loans WHERE status IN ('active','overdue') AND due_at<=?" +
    (email ? " AND borrower_account_email=? COLLATE NOCASE" : "") +
    " ORDER BY due_at ASC LIMIT 200",
    email ? [now,email] : [now]
  );
  for (const row of rows) await settleCreditLoan(String(row.loan_id),now,true);
  await queryD1("UPDATE dots_credit_loans SET status='overdue' WHERE status='active' AND due_at<=?",[now]);
  await queryD1("UPDATE dots_credit_loans SET status='defaulted' WHERE status='overdue' AND grace_until<=?",[now]);
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  const url = new URL(req.url || "/", "http://localhost");
  if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { success: true, service: "sho1re1-payments", configured: configured() });
  if (!databaseConfigured()) return send(res, 503, { success: false, error: "Wallet database is not configured" });
  try {
    await ensureSchema();
    if (req.method === "GET" && url.pathname === "/api/dots/push/public-key") {
      if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return send(res,503,{success:false,error:"Dots alerts are not configured yet."});
      return send(res,200,{success:true,publicKey:VAPID_PUBLIC_KEY});
    }
    if (req.method === "POST" && url.pathname === "/api/internal/post-like-milestone") {
      const supplied=String(req.headers["x-dots-cron-secret"]||"");
      const expected=String(process.env.DOTS_CREDIT_CRON_SECRET||"");
      if(!expected || supplied.length!==expected.length || !crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))){
        return send(res,401,{success:false,error:"Unauthorized"});
      }
      const body=await readBody(req);
      const email=String(body.email||"").trim().toLowerCase();
      const postId=String(body.postId||"").trim();
      const title=String(body.title||"your post").trim().slice(0,100);
      const milestone=Number(body.milestone);
      if(!email || email.length>320 || !postId || postId.length>180 || ![1,3].includes(milestone)) return send(res,400,{success:false,error:"Invalid post-like milestone"});
      const firstLike=milestone===1;
      await sendDotsPushOnce("post:likes:"+milestone+":"+postId,email,{
        title:firstLike?"Your post got its first like!":"Your post got 3 likes!",
        body:firstLike?'Someone liked "'+title+'" for the first time.':'Your post "'+title+'" has reached 3 likes.',
        url:"/?post="+encodeURIComponent(postId),
        tag:"post-likes:"+milestone+":"+postId
      });
      return send(res,200,{success:true});
    }
    if (req.method === "POST" && url.pathname === "/api/internal/new-follower") {
      const supplied=String(req.headers["x-dots-cron-secret"]||"");
      const expected=String(process.env.DOTS_CREDIT_CRON_SECRET||"");
      if(!expected || supplied.length!==expected.length || !crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))){
        console.warn("New-follower push rejected: shared secret mismatch or missing");
        return send(res,401,{success:false,error:"Unauthorized"});
      }
      const body=await readBody(req);
      const email=String(body.email||"").trim().toLowerCase();
      const followerName=String(body.followerName||"Someone").trim().slice(0,32)||"Someone";
      const followerEmail=String(body.followerEmail||"").trim().toLowerCase();
      const followerPfp=String(body.followerPfp||"").trim();
      const eventId=String(body.eventId||"").trim();
      if(!email || email.length>320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
         !/^[a-f0-9-]{36}$/i.test(eventId)) return send(res,400,{success:false,error:"Invalid new-follower event"});
      if(!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY){
        console.error("New-follower push unavailable: VAPID keys are not configured");
        return send(res,503,{success:false,error:"Push service is not configured"});
      }
      const subscriptions=await queryD1(
        "SELECT endpoint,p256dh,auth FROM dots_push_subscriptions WHERE email=? COLLATE NOCASE",
        [email]
      );
      if(!subscriptions.length){
        console.warn("New-follower push has no registered devices for account",email);
        return send(res,200,{success:true,delivered:0,reason:"no_registered_devices"});
      }
      const claimed=await queryD1(
        "INSERT OR IGNORE INTO dots_push_events (event_id,email,created_at) VALUES (?,?,?) RETURNING event_id",
        ["user:follow:"+eventId,email,Math.floor(Date.now()/1000)]
      );
      if(!claimed.length) return send(res,200,{success:true,delivered:0,reason:"duplicate_event"});
      webpush.setVapidDetails(VAPID_SUBJECT,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY);
      let delivered=0,failed=0;
      await Promise.all(subscriptions.map(async subscription=>{
        try{
          await webpush.sendNotification(
            {endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth}},
            JSON.stringify({
              title:"New follower",
              body:followerName+" started following you.",
              icon:followerPfp || undefined,
              image:followerPfp || undefined,
              data:{url:"/user-profile.html?email="+encodeURIComponent(followerEmail || email),type:"new-follower",icon:followerPfp || ""},
              tag:"user-follow:"+eventId
            }),
            {TTL:60,urgency:"high"}
          );
          delivered++;
        }catch(error){
          failed++;
          const status=Number(error.statusCode||error.status||0);
          if(status===404||status===410){
            await queryD1("DELETE FROM dots_push_subscriptions WHERE endpoint=?",[subscription.endpoint]).catch(()=>{});
          }else{
            console.warn("New-follower push delivery failed:",status||error.message);
          }
        }
      }));
      if(failed) await queryD1("DELETE FROM dots_push_events WHERE event_id=? AND email=? COLLATE NOCASE",["user:follow:"+eventId,email]).catch(()=>{});
      console.log("New-follower push result",{email,subscriptions:subscriptions.length,delivered,failed});
      return send(res,failed?502:200,{success:failed===0,subscriptions:subscriptions.length,delivered,failed});
    }
    if (req.method === "POST" && url.pathname === "/api/internal/followed-post") {
      const supplied=String(req.headers["x-dots-cron-secret"]||"");
      const expected=String(process.env.DOTS_CREDIT_CRON_SECRET||"");
      if(!expected || supplied.length!==expected.length || !crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))){
        console.warn("Followed-post push rejected: shared secret mismatch or missing");
        return send(res,401,{success:false,error:"Unauthorized"});
      }
      const body=await readBody(req);
      const postId=String(body.postId||"").trim();
      const creatorName=String(body.creatorName||"Creator").trim().slice(0,64)||"Creator";
      const rawThumbnail=String(body.thumbnail||"").trim();
      const emails=Array.from(new Set((Array.isArray(body.emails)?body.emails:[])
        .map(value=>String(value||"").trim().toLowerCase())
        .filter(email=>email.length<=320 && email.includes("@") && !/\s/.test(email))))
        .slice(0,100);
      let thumbnail="";
      if(rawThumbnail){
        try{
          const parsed=new URL(rawThumbnail);
          if(parsed.protocol==="https:" && parsed.hostname && rawThumbnail.length<=2048)thumbnail=parsed.href;
        }catch(_){}
      }
      if(!postId || postId.length>180 || !emails.length) return send(res,400,{success:false,error:"Invalid followed-post event"});
      if(!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY){
        console.error("Followed-post push unavailable: VAPID keys are not configured");
        return send(res,503,{success:false,error:"Push service is not configured"});
      }
      const placeholders=emails.map(()=>"?").join(",");
      const subscriptions=await queryD1(
        "SELECT endpoint,email,p256dh,auth FROM dots_push_subscriptions WHERE email IN ("+placeholders+")",
        emails
      );
      if(!subscriptions.length) return send(res,200,{success:true,delivered:0,reason:"no_registered_devices"});
      const byEmail=new Map();
      subscriptions.forEach(subscription=>{
        const email=String(subscription.email||"").trim().toLowerCase();
        if(!byEmail.has(email))byEmail.set(email,[]);
        byEmail.get(email).push(subscription);
      });
      const subscribedEmails=emails.filter(email=>byEmail.has(email));
      const eventIds=subscribedEmails.map(email=>"followed-post:"+postId+":"+crypto.createHash("sha256").update(email).digest("hex"));
      const claims=await queryD1Batch(subscribedEmails.map((email,index)=>({
        sql:"INSERT OR IGNORE INTO dots_push_events (event_id,email,created_at) VALUES (?,?,?) RETURNING event_id",
        params:[eventIds[index],email,Math.floor(Date.now()/1000)]
      })));
      const claimedEmails=subscribedEmails.filter((email,index)=>Array.isArray(claims[index]?.results)&&claims[index].results.length>0);
      if(!claimedEmails.length) return send(res,200,{success:true,delivered:0,reason:"duplicate_event"});
      webpush.setVapidDetails(VAPID_SUBJECT,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY);
      let delivered=0,failed=0;
      await Promise.all(claimedEmails.map(async email=>{
        const emailIndex=subscribedEmails.indexOf(email);
        const eventId=eventIds[emailIndex];
        const devices=byEmail.get(email)||[];
        let accountDelivered=0,accountFailed=0;
        await Promise.all(devices.map(async subscription=>{
          try{
            await webpush.sendNotification(
              {endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth}},
              JSON.stringify({
                title:creatorName,
                body:"Uploaded a new post",
                icon:thumbnail||undefined,
                image:thumbnail||undefined,
                data:{url:"/?post="+encodeURIComponent(postId),type:"followed-post",postId},
                tag:"followed-post:"+postId
              }),
              {TTL:60,urgency:"high"}
            );
            delivered++;
            accountDelivered++;
          }catch(error){
            failed++;
            accountFailed++;
            const status=Number(error.statusCode||error.status||0);
            if(status===404||status===410){
              await queryD1("DELETE FROM dots_push_subscriptions WHERE endpoint=?",[subscription.endpoint]).catch(()=>{});
            }else{
              console.warn("Followed-post push delivery failed:",status||error.message);
            }
          }
        }));
        if(accountFailed && !accountDelivered){
          await queryD1("DELETE FROM dots_push_events WHERE event_id=? AND email=? COLLATE NOCASE",[eventId,email]).catch(()=>{});
        }
      }));
      console.log("Followed-post push result",{postId,recipients:claimedEmails.length,delivered,failed});
      return send(res,failed?502:200,{success:failed===0,recipients:claimedEmails.length,delivered,failed});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/push/status") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body);
      const pushEmail=identity.accountEmail||identity.email;const rows=await queryD1("SELECT COUNT(*) AS total FROM dots_push_subscriptions WHERE email=? COLLATE NOCASE",[pushEmail]);
      return send(res,200,{success:true,enabled:Number(rows[0]?.total||0)>0});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/push/subscribe") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body),subscription=body.subscription||{};
      const endpoint=String(subscription.endpoint||""),p256dh=String(subscription.keys?.p256dh||""),auth=String(subscription.keys?.auth||"");
      if(!VAPID_PUBLIC_KEY||!VAPID_PRIVATE_KEY)return send(res,503,{success:false,error:"Dots alerts are not configured yet."});
      if(!/^https:\/\//i.test(endpoint)||endpoint.length>2048||!p256dh||!auth||p256dh.length>256||auth.length>256)return send(res,400,{success:false,error:"Invalid push subscription."});
      const now=Math.floor(Date.now()/1000);
      await queryD1("INSERT INTO dots_push_subscriptions (endpoint,email,p256dh,auth,created_at,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET email=excluded.email,p256dh=excluded.p256dh,auth=excluded.auth,updated_at=excluded.updated_at",[endpoint,identity.accountEmail||identity.email,p256dh,auth,now,now]);
      return send(res,200,{success:true,enabled:true});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/push/unsubscribe") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body),endpoint=String(body.endpoint||"");
      if(!endpoint||endpoint.length>2048)return send(res,400,{success:false,error:"Invalid push subscription."});
      await queryD1("DELETE FROM dots_push_subscriptions WHERE endpoint=? AND email=? COLLATE NOCASE",[endpoint,identity.accountEmail||identity.email]);
      return send(res,200,{success:true,enabled:false});
    }

    if (req.method === "POST" && url.pathname === "/api/wallet/cards") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      await queryD1("INSERT OR IGNORE INTO balance (email,amount) VALUES (?,100)", [identity.email]);
      const primaryId = await ensureWalletId(identity.email);
      await queryD1("INSERT OR IGNORE INTO wallet_cards (wallet_id,owner_email,internal_email,label,created_at,is_primary) VALUES (?,?,?,'Main card',?,1)", [primaryId,identity.email,identity.email,Math.floor(Date.now()/1000)]);
      if (String(body.action||"list") === "create") {
        const walletId = createWalletId(), internalEmail = "wallet-" + walletId.toLowerCase() + "@wallet.sawantwadi.internal", now = Math.floor(Date.now()/1000);
        await queryD1Batch([
          {sql:"INSERT INTO balance (email,amount,wallet_id) VALUES (?,100,?)",params:[internalEmail,walletId]},
          {sql:"INSERT INTO wallet_cards (wallet_id,owner_email,internal_email,label,created_at,is_primary) VALUES (?,?,?,'Dots Card',?,0)",params:[walletId,identity.email,internalEmail,now]},
          {sql:"INSERT OR IGNORE INTO users (id,email,guest_code,identity_type,plan,enabled,created_at,updated_at,last_seen_at,expires_at,logger) VALUES (?, ?, NULL, 'google', NULL, 0, ?, ?, ?, NULL, ?)",params:[crypto.randomUUID(),internalEmail,now,now,now,"wallet-card:"+identity.email]}
        ]);
        const created = (await queryD1("SELECT wallet_id AS walletId,internal_email AS internalEmail,label,created_at AS createdAt,is_primary AS isPrimary FROM wallet_cards WHERE wallet_id=? AND owner_email=? COLLATE NOCASE LIMIT 1",[walletId,identity.email]))[0];
        const cards = await queryD1("SELECT c.wallet_id AS walletId,c.label,c.created_at AS createdAt,c.is_primary AS isPrimary,b.amount AS balance FROM wallet_cards c JOIN balance b ON b.email=c.internal_email WHERE c.owner_email=? COLLATE NOCASE ORDER BY c.is_primary DESC,c.created_at ASC",[identity.email]);
        return send(res,200,{success:true,card:{...created,balance:100},cards:cards.map(x=>({...x,balance:Number(x.balance)||0}))});
      }
      const cards = await queryD1("SELECT c.wallet_id AS walletId,c.label,c.created_at AS createdAt,c.is_primary AS isPrimary,b.amount AS balance FROM wallet_cards c JOIN balance b ON b.email=c.internal_email WHERE c.owner_email=? COLLATE NOCASE ORDER BY c.is_primary DESC,c.created_at ASC",[identity.email]);
      return send(res,200,{success:true,cards:cards.map(x=>({...x,balance:Number(x.balance)||0}))});
    }

    if (req.method === "POST" && url.pathname === "/api/coins/app-open") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      await queryD1("INSERT OR IGNORE INTO balance (email,amount) VALUES (?,100)", [identity.email]);
      await queryD1("UPDATE balance SET amount=amount+10 WHERE email=? COLLATE NOCASE", [identity.email]);
      const walletId = await ensureWalletId(identity.email);
      const rows = await queryD1("SELECT amount AS balance,wallet_id AS walletId FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      return send(res, 200, { success: true, awarded: true, coinsAwarded: 10, balance: Number(rows[0]?.balance) || 0 });
    }


    if (req.method === "POST" && url.pathname === "/api/ads/purchase") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const accountEmail = String(identity.accountEmail || identity.email).toLowerCase(), walletEmail = identity.email;
      const purchaseId = String(body.purchaseId || "");
      const title = String(body.title || "").trim();
      const description = String(body.description || "").trim();
      const imageUrl = String(body.imageUrl || "").trim();
      const destinationUrl = String(body.destinationUrl || "").trim();
      const placement = String(body.placement || "menu_top");
      const durationDays = Number(body.durationDays);
      if (!/^[a-f0-9-]{36}$/i.test(purchaseId) || !title || title.length > 100 ||
          description.length > 240 || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 30 ||
          placement !== "menu_top") return send(res,400,{success:false,error:"Check the campaign details."});
      let image,destination;
      try { image=new URL(imageUrl); destination=new URL(destinationUrl); } catch (_) { return send(res,400,{success:false,error:"Add a valid image and destination link."}); }
      if (image.protocol !== "https:" || !["https:","http:"].includes(destination.protocol)) return send(res,400,{success:false,error:"Use a secure image link and a valid destination."});
      const existing = (await queryD1("SELECT purchase_id,email,paid_dots,sync_status FROM ads_purchases WHERE purchase_id=? LIMIT 1",[purchaseId]))[0];
      if (existing && String(existing.email).toLowerCase() !== accountEmail) return send(res,409,{success:false,error:"This purchase reference is already used."});
      if (!existing) {
        const now = Math.floor(Date.now()/1000), price = durationDays * 5;
        const startsAt = new Date(now*1000).toISOString().slice(0,19).replace("T"," "), endsAt = new Date((now+durationDays*86400)*1000).toISOString().slice(0,19).replace("T"," ");
        await queryD1Batch([
          {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'ad_campaign',?,?,?,0 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?",params:["ad:"+purchaseId,walletEmail,-price,"Sawantwadi ad campaign · "+title,now,walletEmail,price]},
          {sql:"UPDATE balance SET amount=amount+(SELECT delta FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE AND applied=0) WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE AND applied=0)",params:["ad:"+purchaseId,walletEmail,walletEmail,"ad:"+purchaseId,walletEmail]},
          {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND email=? COLLATE NOCASE AND applied=0",params:["ad:"+purchaseId,walletEmail]},
          {sql:"INSERT OR IGNORE INTO ads_purchases (purchase_id,email,title,description,image_url,destination_url,placement,duration_days,paid_dots,starts_at,ends_at,sync_status,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,'pending',? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE)",params:[purchaseId,accountEmail,title,description,imageUrl,destinationUrl,placement,durationDays,price,startsAt,endsAt,now,"ad:"+purchaseId,walletEmail]}
        ]);
      }
      const purchase=(await queryD1("SELECT purchase_id,email,paid_dots,sync_status FROM ads_purchases WHERE purchase_id=? AND email=? COLLATE NOCASE LIMIT 1",[purchaseId,accountEmail]))[0];
      if(!purchase) return send(res,402,{success:false,error:"Not enough Dots. Your balance was not changed."});
      const full=(await queryD1("SELECT * FROM ads_purchases WHERE purchase_id=? LIMIT 1",[purchaseId]))[0];
      const secret=String(process.env.ADS_INTERNAL_SECRET||"");
      if(secret) {
        const payload={id:full.purchase_id,title:full.title,description:full.description,image_url:full.image_url,destination_url:full.destination_url,cta:"Learn more",city:"Sawantwadi",placement:full.placement,starts_at:full.starts_at,ends_at:full.ends_at,advertiser_email:accountEmail,payment_ref:"ad:"+full.purchase_id,paid_dots:Number(full.paid_dots)};
        const stamp=String(Math.floor(Date.now()/1000)),raw=JSON.stringify(payload);
        const signature=crypto.createHmac("sha256",secret).update(stamp+"."+raw).digest("hex");
        try {
          const response=await fetch("https://sawantwadi-ads.onrender.com/api/internal/campaigns",{method:"POST",headers:{"Content-Type":"application/json","X-Ads-Timestamp":stamp,"X-Ads-Signature":signature},body:raw,signal:AbortSignal.timeout(8000)});
          if(response.ok) await queryD1("UPDATE ads_purchases SET sync_status='synced' WHERE purchase_id=?",[purchaseId]);
        } catch (_) {}
      }
      const final=(await queryD1("SELECT sync_status FROM ads_purchases WHERE purchase_id=? LIMIT 1",[purchaseId]))[0];
      await sendDotsPushOnce("ad-purchase:"+purchaseId,accountEmail,{title:"Ad campaign payment complete",body:Number(purchase.paid_dots)+" Dots paid. Your ad is now live.",url:"/menu.html",tag:"ad-purchase:"+purchaseId}).catch(()=>{});
      const paidWallet=(await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[walletEmail]))[0];
      return send(res,200,{success:true,purchaseId,paidDots:Number(purchase.paid_dots),balance:Number(paidWallet?.balance)||0,walletId:String(identity.walletId||""),status:"active",syncStatus:final?.sync_status||"pending"});
    }

    if (req.method === "POST" && url.pathname === "/api/wallet/themes") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const catalog = { midnight:{name:"Midnight",price:15}, ocean:{name:"Ocean",price:20}, sunset:{name:"Sunset",price:20}, forest:{name:"Forest",price:25}, mountain:{name:"Mountain",price:25}, marble:{name:"Marble",price:30}, city:{name:"City Lights",price:30}, nebula:{name:"Nebula",price:35}, gold:{name:"Gold",price:40}, aurora:{name:"Aurora",price:40} };
      const action=String(body.action||"state"), themeId=String(body.themeId||""), now=Math.floor(Date.now()/1000);
      if(action==="submit"){
        const themeName=String(body.themeName||"").trim().replace(/\s+/g," ").slice(0,32);
        const imageUrl=String(body.imageUrl||"").trim();
        const priceDots=Math.floor(Number(body.priceDots));
        let image;
        try{image=new URL(imageUrl);}catch(_){return send(res,400,{success:false,error:"Upload a valid theme image first."});}
        if(themeName.length<2||image.protocol!=="https:"||imageUrl.length>2048||!Number.isSafeInteger(priceDots)||priceDots<1||priceDots>100000)return send(res,400,{success:false,error:"Add a valid theme name, secure image and price from 1 to 100000 Dots."});
        const creatorEmail=String(identity.accountEmail||identity.email).trim().toLowerCase(), walletEmail=identity.email;
        const themeId="community-"+crypto.randomUUID();
        const listingFeeId="wallet-theme-listing:"+themeId;
        await queryD1Batch([
          {sql:"INSERT INTO wallet_community_themes (theme_id,creator_email,name,image_url,status,created_at,is_system,price_dots) SELECT ?,?,?,?,'active',?,0,? WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=10)",params:[themeId,creatorEmail,themeName,imageUrl,now,priceDots,walletEmail]},
          {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'theme_listing',-10,?,?,0 WHERE EXISTS (SELECT 1 FROM wallet_community_themes WHERE theme_id=? AND creator_email=? COLLATE NOCASE)",params:[listingFeeId,walletEmail,"Theme listing fee · "+themeName,now,themeId,creatorEmail]},
          {sql:"UPDATE balance SET amount=amount-10 WHERE email=? COLLATE NOCASE AND amount>=10 AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[walletEmail,listingFeeId]},
          {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0 AND EXISTS (SELECT 1 FROM wallet_community_themes WHERE theme_id=? AND creator_email=? COLLATE NOCASE)",params:[listingFeeId,themeId,creatorEmail]}
        ]);
        const saved=await queryD1("SELECT theme_id FROM wallet_community_themes WHERE theme_id=? AND creator_email=? COLLATE NOCASE LIMIT 1",[themeId,creatorEmail]);
        const creatorBalance=await queryD1("SELECT amount FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[walletEmail]);
        const fee=await queryD1("SELECT applied FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE LIMIT 1",[listingFeeId,walletEmail]);
        if(!saved.length||Number(fee[0]?.applied)!==1)return send(res,409,{success:false,error:"Uploading a theme costs 10 Dots. You need "+Math.max(0,10-(Number(creatorBalance[0]?.amount)||0))+" more.",balance:Number(creatorBalance[0]?.amount)||0,requiredDots:10});
        return send(res,201,{success:true,theme:{id:themeId,name:themeName,image:imageUrl,priceDots,createdAt:now},listingFee:10,balance:Number(creatorBalance[0]?.amount)||0,walletId:String(identity.walletId||"")});
      } else if(action==="buy"){
        const builtIn=catalog[themeId];
        const community=builtIn?[]:await queryD1("SELECT theme_id,creator_email,name,price_dots FROM wallet_community_themes WHERE theme_id=? AND status='active' AND is_system=0 LIMIT 1",[themeId]);
        if(!builtIn&&!community.length)return send(res,404,{success:false,error:"That community theme is no longer available."});
        if(builtIn){
          const transactionId="wallet-theme:"+crypto.createHash("sha256").update(identity.email.toLowerCase()+"|"+themeId).digest("hex");
          await queryD1Batch([
            {sql:"INSERT OR IGNORE INTO wallet_card_theme_unlocks (email,theme_id,purchased_at) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?)",params:[identity.email,themeId,now,identity.email,builtIn.price]},
            {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'theme',?,?,?,0 WHERE EXISTS (SELECT 1 FROM wallet_card_theme_unlocks WHERE email=? COLLATE NOCASE AND theme_id=?) AND NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=?)",params:[transactionId,identity.email,-builtIn.price,"Wallet card theme · "+builtIn.name,now,identity.email,themeId,transactionId]},
            {sql:"UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE AND applied=0)",params:[builtIn.price,identity.email,builtIn.price,transactionId,identity.email]},
            {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND email=? COLLATE NOCASE AND applied=0",params:[transactionId,identity.email]}
          ]);
        } else {
          const t=community[0], creatorEmail=String(t.creator_email).toLowerCase(), price=Math.floor(Number(t.price_dots)||0);
          if(creatorEmail===String(identity.accountEmail||identity.email).toLowerCase())return send(res,400,{success:false,error:"You already own this theme as its creator."});
          const saleId="wallet-community-sale:"+crypto.createHash("sha256").update(identity.email.toLowerCase()+"|"+themeId).digest("hex");
          const debitId=saleId+":buyer",creditId=saleId+":creator";
          await queryD1Batch([
            {sql:"INSERT OR IGNORE INTO wallet_community_theme_sales (sale_id,theme_id,buyer_email,creator_email,price_dots,purchased_at) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?) AND NOT EXISTS (SELECT 1 FROM wallet_card_theme_unlocks WHERE email=? COLLATE NOCASE AND theme_id=?)",params:[saleId,themeId,identity.email,creatorEmail,price,now,identity.email,price,identity.email,themeId]},
            {sql:"INSERT OR IGNORE INTO wallet_card_theme_unlocks (email,theme_id,purchased_at) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM wallet_community_theme_sales WHERE sale_id=?)",params:[identity.email,themeId,now,saleId]},
            {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'theme_purchase',?,?,?,0 WHERE EXISTS (SELECT 1 FROM wallet_community_theme_sales WHERE sale_id=?)",params:[debitId,identity.email,-price,"Community theme · "+String(t.name),now,saleId]},
            {sql:"UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[price,identity.email,price,debitId]},
            {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[debitId]},
            {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'theme_sale',?,?,?,0 WHERE EXISTS (SELECT 1 FROM wallet_community_theme_sales WHERE sale_id=?) AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=1)",params:[creditId,creatorEmail,price,"Theme sold · "+String(t.name),now,saleId,debitId]},
            {sql:"UPDATE balance SET amount=amount+? WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[price,creatorEmail,creditId]},
            {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[creditId]}
          ]);
        }
        const owned=await queryD1("SELECT theme_id FROM wallet_card_theme_unlocks WHERE email=? COLLATE NOCASE AND theme_id=? LIMIT 1",[identity.email,themeId]);
        const balance=await queryD1("SELECT amount FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]);
        if(!owned.length)return send(res,409,{success:false,error:"Not enough Dots to buy this theme.",balance:Number(balance[0]?.amount)||0,requiredDots:builtIn?builtIn.price:Math.floor(Number(community[0]?.price_dots)||0)});
        if(!builtIn){const creatorBalance=await queryD1("SELECT amount FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[community[0].creator_email]);await sendDotsPushOnce("wallet-community-sale:"+themeId+":"+identity.email,community[0].creator_email,{title:"Your theme was purchased!",body:String(community[0].name)+" sold for "+Number(community[0].price_dots)+" Dots.",url:"/wallet.html",tag:"theme-sale:"+themeId+":"+identity.email}).catch(()=>{});}
      } else if(action==="apply"){
        const communityTheme=themeId.startsWith("community-")?await queryD1("SELECT theme_id,creator_email FROM wallet_community_themes WHERE theme_id=? AND status='active' AND is_system=0 LIMIT 1",[themeId]):[];
        if(themeId!=="classic"&&!catalog[themeId]&&!communityTheme.length)return send(res,400,{success:false,error:"Unknown card theme."});
        if(themeId!=="classic"){const owned=await queryD1("SELECT theme_id FROM wallet_card_theme_unlocks WHERE email=? COLLATE NOCASE AND theme_id=? LIMIT 1",[identity.email,themeId]);const isCreator=communityTheme.length&&String(communityTheme[0].creator_email).toLowerCase()===String(identity.accountEmail||identity.email).toLowerCase();if(!owned.length&&!isCreator)return send(res,403,{success:false,error:"Buy this theme before applying it."});}
        await queryD1("INSERT INTO wallet_card_theme_preferences (email,theme_id,updated_at) VALUES (?,?,?) ON CONFLICT(email) DO UPDATE SET theme_id=excluded.theme_id,updated_at=excluded.updated_at",[identity.email,themeId||"classic",now]);
      } else if(action!=="state") return send(res,400,{success:false,error:"Unknown theme action."});
      const [unlocked,preference,balance,communityThemes,appliedCommunityTheme]=await Promise.all([queryD1("SELECT theme_id FROM wallet_card_theme_unlocks WHERE email=? COLLATE NOCASE ORDER BY purchased_at ASC",[identity.email]),queryD1("SELECT theme_id FROM wallet_card_theme_preferences WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]),queryD1("SELECT amount FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]),queryD1("SELECT theme_id AS id,name,image_url AS image,price_dots AS priceDots,creator_email AS creatorEmail,created_at AS createdAt FROM wallet_community_themes WHERE status='active' AND is_system=0 AND theme_id<>COALESCE((SELECT theme_id FROM wallet_card_theme_preferences WHERE email=? COLLATE NOCASE LIMIT 1),'') ORDER BY RANDOM() LIMIT 3",[identity.email]),queryD1("SELECT theme_id AS id,name,image_url AS image,price_dots AS priceDots,creator_email AS creatorEmail,created_at AS createdAt FROM wallet_community_themes WHERE theme_id=(SELECT theme_id FROM wallet_card_theme_preferences WHERE email=? COLLATE NOCASE LIMIT 1) AND status='active' AND is_system=0 LIMIT 1",[identity.email])]);
      return send(res,200,{success:true,themes:Object.entries(catalog).map(([id,item])=>({id,name:item.name,price:item.price,owned:unlocked.some(row=>row.theme_id===id)})),communityThemes:[...communityThemes,...appliedCommunityTheme.filter(row=>!communityThemes.some(item=>item.id===row.id))].map(row=>({id:String(row.id),name:String(row.name),image:String(row.image),priceDots:Number(row.priceDots)||0,owned:unlocked.some(item=>String(item.theme_id)===String(row.id))||String(row.creatorEmail).toLowerCase()===String(identity.accountEmail||identity.email).toLowerCase(),createdAt:Number(row.createdAt)||0})),unlocked:unlocked.map(row=>String(row.theme_id)),appliedTheme:String(preference[0]?.theme_id||"classic"),balance:Number(balance[0]?.amount)||0});
    }


    if (req.method === "POST" && url.pathname === "/api/credit/repay-due") {
      const supplied=String(req.headers["x-dots-credit-cron-secret"]||""),expected=String(process.env.DOTS_CREDIT_CRON_SECRET||"");
      if(!expected||supplied.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return send(res,401,{success:false,error:"Unauthorized"});
      await applyDueCreditLoans();
      return send(res,200,{success:true,processed:true});
    }
    if (req.method === "POST" && url.pathname === "/api/credit") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body),accountEmail=String(identity.accountEmail||identity.email).toLowerCase(),walletEmail=String(identity.email).toLowerCase(),action=String(body.action||"market");
      await queryD1("INSERT OR IGNORE INTO balance (email,amount) VALUES (?,0)",[walletEmail]);
      const now=Math.floor(Date.now()/1000);
      await applyDueCreditLoans(accountEmail,now);
      const bankSummary = async bankId => {
        const rows=await queryD1("SELECT b.bank_id AS bankId,b.name,b.description,b.reserve,b.status,b.created_at AS createdAt,(SELECT COUNT(*) FROM dots_credit_plans p WHERE p.bank_id=b.bank_id AND p.active=1) AS planCount,(SELECT COALESCE(SUM(l.principal),0) FROM dots_credit_loans l WHERE l.bank_id=b.bank_id AND l.status IN ('active','overdue')) AS outstanding FROM dots_credit_banks b WHERE b.bank_id=? LIMIT 1",[bankId]);
        return rows[0]||null;
      };
      if(action==="market"||action==="dashboard"){
        const [banks,plans,myBanks,myLoans,bankLoans,myPlans]=await Promise.all([
          queryD1("SELECT b.bank_id AS bankId,b.name,b.description,b.reserve,b.status,b.created_at AS createdAt,(SELECT COUNT(*) FROM dots_credit_plans p WHERE p.bank_id=b.bank_id AND p.active=1) AS planCount,(SELECT COALESCE(SUM(l.principal),0) FROM dots_credit_loans l WHERE l.bank_id=b.bank_id AND l.status IN ('active','overdue')) AS outstanding FROM dots_credit_banks b WHERE b.status='active' AND EXISTS (SELECT 1 FROM dots_credit_plans p WHERE p.bank_id=b.bank_id AND p.active=1) ORDER BY b.created_at DESC LIMIT 30"),
          queryD1("SELECT p.plan_id AS planId,p.bank_id AS bankId,b.name AS bankName,p.principal,p.interest_bps AS interestBps,p.duration_days AS durationDays,p.active FROM dots_credit_plans p JOIN dots_credit_banks b ON b.bank_id=p.bank_id WHERE p.active=1 AND b.status='active' ORDER BY p.created_at DESC LIMIT 100"),
          queryD1("SELECT b.bank_id AS bankId,b.name,b.description,b.reserve,b.status,b.created_at AS createdAt,(SELECT COUNT(*) FROM dots_credit_plans p WHERE p.bank_id=b.bank_id) AS planCount,(SELECT COALESCE(SUM(l.principal),0) FROM dots_credit_loans l WHERE l.bank_id=b.bank_id AND l.status IN ('active','overdue','defaulted')) AS outstanding FROM dots_credit_banks b WHERE b.owner_email=? COLLATE NOCASE ORDER BY b.created_at DESC",[accountEmail]),
          queryD1("SELECT l.loan_id AS loanId,l.bank_id AS bankId,b.name AS bankName,l.principal,l.interest,l.total_due AS totalDue,l.due_at AS dueAt,l.grace_until AS graceUntil,l.status,l.created_at AS createdAt,l.paid_at AS paidAt FROM dots_credit_loans l JOIN dots_credit_banks b ON b.bank_id=l.bank_id WHERE l.borrower_account_email=? COLLATE NOCASE ORDER BY l.created_at DESC LIMIT 50",[accountEmail]),
          queryD1("SELECT l.loan_id AS loanId,l.bank_id AS bankId,b.name AS bankName,l.principal,l.interest,l.total_due AS totalDue,l.due_at AS dueAt,l.grace_until AS graceUntil,l.status,l.created_at AS createdAt FROM dots_credit_loans l JOIN dots_credit_banks b ON b.bank_id=l.bank_id WHERE b.owner_email=? COLLATE NOCASE ORDER BY l.created_at DESC LIMIT 100",[accountEmail]),
          queryD1("SELECT p.plan_id AS planId,p.bank_id AS bankId,p.principal,p.interest_bps AS interestBps,p.duration_days AS durationDays,p.active,p.created_at AS createdAt FROM dots_credit_plans p JOIN dots_credit_banks b ON b.bank_id=p.bank_id WHERE b.owner_email=? COLLATE NOCASE ORDER BY p.created_at DESC",[accountEmail])
        ]);
        return send(res,200,{success:true,banks:banks.map(r=>({...r,reserve:Number(r.reserve)||0,outstanding:Number(r.outstanding)||0,planCount:Number(r.planCount)||0})),plans:plans.map(r=>({...r,principal:Number(r.principal)||0,interestBps:Number(r.interestBps)||0,durationDays:Number(r.durationDays)||0,totalDue:(Number(r.principal)||0)+Math.ceil((Number(r.principal)||0)*(Number(r.interestBps)||0)/10000)})),myBanks,myLoans,bankLoans,myPlans,graceDays:7,maxInterestBps:10000,maxDurationDays:30,minBankReserve:500});
      }
      if(action==="create-bank"){
        const name=String(body.name||"").trim(),description=String(body.description||"").trim().slice(0,140),deposit=Number(body.initialDeposit??500);
        if(name.length<2||name.length>40)return send(res,400,{success:false,error:"Bank name must be 2–40 characters."});
        if(!Number.isSafeInteger(deposit)||deposit<500||deposit>1000000)return send(res,400,{success:false,error:"A new bank needs at least 500 Dots in its reserve."});
        const owned=await queryD1("SELECT COUNT(*) AS count FROM dots_credit_banks WHERE owner_email=? COLLATE NOCASE AND status='active'",[accountEmail]);
        if(Number(owned[0]?.count)>=3)return send(res,409,{success:false,error:"You can create up to 3 active Dots banks."});
        const bankId=crypto.randomUUID(),txId="credit:bank:"+bankId+":open";
        await queryD1Batch([
          {sql:"INSERT INTO dots_credit_banks (bank_id,owner_email,name,description,reserve,status,created_at,updated_at) SELECT ?,?,?,?,?, 'active',?,? WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?)",params:[bankId,accountEmail,name,description,deposit,now,now,walletEmail,deposit]},
          {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'bank_deposit',-?,?,?,0 FROM dots_credit_banks WHERE bank_id=?",params:[txId,walletEmail,deposit,"Initial reserve · "+name,now,bankId]},
          {sql:"UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[deposit,walletEmail,deposit,txId]},
          {sql:"INSERT OR IGNORE INTO dots_credit_bank_ledger (entry_id,bank_id,actor_email,kind,amount,note,created_at) SELECT ?,?,?,'bank_open',?,?,? FROM dots_credit_banks WHERE bank_id=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[txId+":bank",bankId,accountEmail,deposit,"Initial bank reserve",now,bankId,txId]},
          {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[txId]}
        ]);
        const created=await bankSummary(bankId),tx=await queryD1("SELECT applied FROM wallet_transactions WHERE transaction_id=? LIMIT 1",[txId]);
        if(!created||Number(tx[0]?.applied)!==1)return send(res,409,{success:false,error:"Not enough Dots to open this bank. Your balance was not changed."});
        return send(res,200,{success:true,bank:created});
      }
      if(action==="deposit"||action==="withdraw"){
        const bankId=String(body.bankId||""),amount=Number(body.amount);
        if(!/^[0-9a-f-]{36}$/i.test(bankId)||!Number.isSafeInteger(amount)||amount<1||amount>1000000)return send(res,400,{success:false,error:"Enter a valid bank and Dots amount."});
        const txId="credit:bank:"+bankId+":"+action+":"+crypto.randomUUID();
        if(action==="deposit"){
          await queryD1Batch([
            {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'bank_deposit',-?,?,?,0 FROM dots_credit_banks WHERE bank_id=? AND owner_email=? COLLATE NOCASE AND status='active' AND EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?)",params:[txId,walletEmail,amount,"Reserve deposit",now,bankId,accountEmail,walletEmail,amount]},
            {sql:"UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[amount,walletEmail,amount,txId]},
            {sql:"UPDATE dots_credit_banks SET reserve=reserve+?,updated_at=? WHERE bank_id=? AND owner_email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[amount,now,bankId,accountEmail,txId]},
            {sql:"INSERT OR IGNORE INTO dots_credit_bank_ledger (entry_id,bank_id,actor_email,kind,amount,note,created_at) SELECT ?,?,?, 'deposit',?,?,? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[txId+":bank",bankId,accountEmail,amount,"Reserve added",now,txId]},
            {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[txId]}
          ]);
        }else{
          await queryD1Batch([
            {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'bank_withdrawal',?,?,?,0 FROM dots_credit_banks WHERE bank_id=? AND owner_email=? COLLATE NOCASE AND status='active' AND reserve>=?",params:[txId,walletEmail,amount,"Reserve withdrawal",now,bankId,accountEmail,amount]},
            {sql:"UPDATE dots_credit_banks SET reserve=reserve-?,updated_at=? WHERE bank_id=? AND owner_email=? COLLATE NOCASE AND reserve>=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[amount,now,bankId,accountEmail,amount,txId]},
            {sql:"UPDATE balance SET amount=amount+? WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[amount,walletEmail,txId]},
            {sql:"INSERT OR IGNORE INTO dots_credit_bank_ledger (entry_id,bank_id,actor_email,kind,amount,note,created_at) SELECT ?,?,?, 'withdraw',?,?,? WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[txId+":bank",bankId,accountEmail,amount,"Reserve withdrawn",now,txId]},
            {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[txId]}
          ]);
        }
        const tx=await queryD1("SELECT applied FROM wallet_transactions WHERE transaction_id=? LIMIT 1",[txId]),bank=await bankSummary(bankId);
        if(Number(tx[0]?.applied)!==1)return send(res,409,{success:false,error:action==="deposit"?"Not enough Dots or bank unavailable.":"Not enough available reserve to withdraw."});
        return send(res,200,{success:true,bank});
      }
      if(action==="create-plan"){
        const bankId=String(body.bankId||""),principal=Number(body.principal),interestBps=Number(body.interestBps),durationDays=Number(body.durationDays);
        if(!/^[0-9a-f-]{36}$/i.test(bankId)||!Number.isSafeInteger(principal)||principal<10||principal>5000||!Number.isSafeInteger(interestBps)||interestBps<0||interestBps>10000||!Number.isSafeInteger(durationDays)||durationDays<1||durationDays>30)return send(res,400,{success:false,error:"Plan must be 10–5,000 Dots, 0–100% interest and 1–30 days."});
        const bank=await queryD1("SELECT bank_id FROM dots_credit_banks WHERE bank_id=? AND owner_email=? COLLATE NOCASE AND status='active' LIMIT 1",[bankId,accountEmail]);
        if(!bank.length)return send(res,404,{success:false,error:"Bank not found."});
        const counts=await queryD1("SELECT COUNT(*) AS count FROM dots_credit_plans WHERE bank_id=?",[bankId]);
        if(Number(counts[0]?.count)>=12)return send(res,409,{success:false,error:"A bank can publish up to 12 loan plans."});
        const planId=crypto.randomUUID();
        await queryD1("INSERT INTO dots_credit_plans (plan_id,bank_id,principal,interest_bps,duration_days,active,created_at) VALUES (?,?,?,?,?,1,?)",[planId,bankId,principal,interestBps,durationDays,now]);
        return send(res,200,{success:true,planId});
      }
      if(action==="toggle-plan"){
        const planId=String(body.planId||""),active=body.active===false?0:1;
        const changed=await queryD1("UPDATE dots_credit_plans SET active=? WHERE plan_id=? AND bank_id IN (SELECT bank_id FROM dots_credit_banks WHERE owner_email=? COLLATE NOCASE) RETURNING plan_id",[active,planId,accountEmail]);
        if(!changed.length)return send(res,404,{success:false,error:"Loan plan not found."});
        return send(res,200,{success:true});
      }
      if(action==="borrow"){
        const planId=String(body.planId||""),loanId=String(body.loanId||"");
        if(!/^[0-9a-f-]{36}$/i.test(loanId)||!/^[0-9a-f-]{36}$/i.test(planId))return send(res,400,{success:false,error:"Invalid loan request."});
        const existing=await queryD1("SELECT loan_id AS loanId,status,total_due AS totalDue FROM dots_credit_loans WHERE loan_id=? AND borrower_account_email=? COLLATE NOCASE LIMIT 1",[loanId,accountEmail]);
        if(existing.length)return send(res,200,{success:true,repeated:true,loan:existing[0]});
        const planRows=await queryD1("SELECT p.plan_id,p.bank_id,p.principal,p.interest_bps,p.duration_days,b.owner_email,b.reserve,b.status AS bank_status FROM dots_credit_plans p JOIN dots_credit_banks b ON b.bank_id=p.bank_id WHERE p.plan_id=? AND p.active=1 LIMIT 1",[planId]),p=planRows[0];
        if(!p||p.bank_status!=="active")return send(res,404,{success:false,error:"This loan plan is no longer available."});
        if(String(p.owner_email).toLowerCase()===accountEmail)return send(res,403,{success:false,error:"You cannot borrow from your own bank."});
        if(Number(p.reserve)<Number(p.principal))return send(res,409,{success:false,error:"This bank does not have enough available reserve."});
        const activeLoans=await queryD1("SELECT COUNT(*) AS count FROM dots_credit_loans WHERE borrower_account_email=? COLLATE NOCASE AND status IN ('active','overdue')",[accountEmail]);
        if(Number(activeLoans[0]?.count)>=3)return send(res,409,{success:false,error:"You can have up to 3 active Dots loans at a time."});
        const principal=Number(p.principal),interest=Math.ceil(principal*Number(p.interest_bps)/10000),totalDue=principal+interest,dueAt=now+Number(p.duration_days)*86400,graceUntil=dueAt+7*86400;
        const txId="credit:loan:"+loanId+":disburse";
        await queryD1Batch([
          {sql:"INSERT INTO dots_credit_loans (loan_id,bank_id,plan_id,lender_email,borrower_email,borrower_account_email,principal,interest,total_due,due_at,grace_until,status,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,'active',? WHERE EXISTS (SELECT 1 FROM dots_credit_banks WHERE bank_id=? AND status='active' AND reserve>=?) AND NOT EXISTS (SELECT 1 FROM dots_credit_loans WHERE loan_id=?)",params:[loanId,p.bank_id,planId,accountEmail===String(p.owner_email).toLowerCase()?identity.email:String(p.owner_email).toLowerCase(),walletEmail,accountEmail,principal,interest,totalDue,dueAt,graceUntil,now,p.bank_id,principal,loanId]},
          {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'loan_disbursement',?,?,?,0 FROM dots_credit_loans WHERE loan_id=? AND borrower_account_email=? COLLATE NOCASE",params:[txId,walletEmail,principal,"Dots loan from "+String(p.owner_email),now,loanId,accountEmail]},
          {sql:"UPDATE dots_credit_banks SET reserve=reserve-?,updated_at=? WHERE bank_id=? AND reserve>=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[principal,now,p.bank_id,principal,txId]},
          {sql:"UPDATE balance SET amount=amount+? WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[principal,walletEmail,txId]},
          {sql:"INSERT OR IGNORE INTO dots_credit_bank_ledger (entry_id,bank_id,loan_id,actor_email,kind,amount,note,created_at) SELECT ?,bank_id,loan_id,?, 'loan_disbursement',-principal,'Dots loan issued',? FROM dots_credit_loans WHERE loan_id=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[txId+":bank",accountEmail,now,loanId,txId]},
          {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[txId]}
        ]);
        const loan=await queryD1("SELECT loan_id AS loanId,principal,interest,total_due AS totalDue,due_at AS dueAt,status FROM dots_credit_loans WHERE loan_id=? AND borrower_account_email=? COLLATE NOCASE LIMIT 1",[loanId,accountEmail]),tx=await queryD1("SELECT applied FROM wallet_transactions WHERE transaction_id=? LIMIT 1",[txId]);
        if(!loan.length||Number(tx[0]?.applied)!==1)return send(res,409,{success:false,error:"This loan could not be issued. No Dots were added."});
        await sendDotsPushOnce("credit-loan:"+loanId+":issued",accountEmail,{title:"+"+principal.toLocaleString()+" Dots borrowed",body:"Your Dots loan is active. Repay "+totalDue.toLocaleString()+" Dots by "+new Date(dueAt*1000).toLocaleDateString()+".",tag:"credit-loan-"+loanId,data:{url:"/credit.html"}}).catch(error=>console.warn("Loan issue push skipped:",error.message));
        return send(res,200,{success:true,loan:loan[0]});
      }
      if(action==="repay"){
        const loanId=String(body.loanId||""),owned=await queryD1("SELECT loan_id FROM dots_credit_loans WHERE loan_id=? AND borrower_account_email=? COLLATE NOCASE AND borrower_email=? COLLATE NOCASE AND status IN ('active','overdue') LIMIT 1",[loanId,accountEmail,walletEmail]);
        if(!owned.length)return send(res,404,{success:false,error:"Active loan not found on this wallet card."});
        const settled=await settleCreditLoan(loanId,now,false);
        if(!settled.paid)return send(res,409,{success:false,error:"You need the full repayment amount in this wallet card before repaying."});
        return send(res,200,{success:true,repaid:true});
      }
      return send(res,400,{success:false,error:"Unknown Dots Credit action."});
    }

    if (req.method === "POST" && url.pathname === "/api/coins") {
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      await applyDueCreditLoans(identity.accountEmail || identity.email);
      await applyDueMonthlyDots(identity.email);
      // Give each Google account its welcome grant exactly once. The unique
      // ledger reference makes retries and simultaneous requests safe.
      await queryD1("INSERT OR IGNORE INTO balance (email,amount) VALUES (?,100)", [identity.email]);
      const now = Math.floor(Date.now() / 1000);
      await applyDueMonthlyDots(identity.email,now);
      const walletId = await ensureWalletId(identity.email);
      const rows = await queryD1("SELECT amount AS balance,wallet_id AS walletId FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const [topups,garage,walletRows] = await Promise.all([
        queryD1("SELECT coins AS delta,'topup' AS kind,('Dots top-up · ' || pack_id) AS note,CAST(issued_at / 1000 AS INTEGER) AS created_at FROM orders WHERE email=? COLLATE NOCASE AND status='paid' ORDER BY issued_at DESC LIMIT 30",[identity.email]),
        queryD1("SELECT -amount AS delta,'garage' AS kind,('Drive garage · ' || vehicle_id || ' · ' || action) AS note,CAST(issued_at / 1000 AS INTEGER) AS created_at FROM sho1re1_garage_orders WHERE email=? COLLATE NOCASE AND status='paid' ORDER BY issued_at DESC LIMIT 30",[identity.email]),
        queryD1("SELECT delta,kind,note,created_at FROM wallet_transactions WHERE email=? COLLATE NOCASE AND applied=1 ORDER BY created_at DESC LIMIT 30",[identity.email])
      ]);
      const transactions = [...topups,...garage,...walletRows]
        .sort((a,b)=>Number(b.created_at)-Number(a.created_at))
        .slice(0,30);
      const weeklyRows = await queryD1("SELECT dots_package_id AS package_id,dots_package_started_at AS started_at,dots_package_expires_at AS expires_at,dots_next_credit_at AS next_credit_at FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const weekly = weeklyRows[0] || null;
      const weeklyActive = !!(weekly && weekly.package_id && Number(weekly.expires_at) > now); if (weekly) weekly.status = weeklyActive ? "active" : "expired";
      return send(res, 200, { success: true, email: identity.email, walletId: String(rows[0]?.walletId || walletId), balance: Number(rows[0]?.balance) || 0, transactions: transactions.map(row => ({ delta: Number(row.delta), kind: row.kind, note: row.note, createdAt: Number(row.created_at) })), weeklyPackage: weekly ? { packageId: weekly.package_id, dotsPerWeek: Number(DOTS_MONTHLY_PACKAGES[weekly.package_id]?.dotsPerWeek)||0, status: String(weekly.status||"expired"), active: weeklyActive, startedAt: Number(weekly.started_at)||0, expiresAt: Number(weekly.expires_at)||0, billingPeriodDays: 30, features: [], nextCreditAt: Number(weekly.next_credit_at)||0, billingProvider: "famgateway", autoRenew: false } : null, topupsEnabled: process.env.COIN_TOPUPS_ENABLED === "true" && gatewayConfigured() });
    }

    if (req.method === "POST" && url.pathname === "/api/dots/packages/credit-due") {
      const supplied=String(req.headers["x-dots-cron-secret"]||""),expected=String(process.env.DOTS_CREDIT_CRON_SECRET||"");
      if(!expected||supplied.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return send(res,401,{success:false,error:"Unauthorized"});
      await applyDueMonthlyDots();
      return send(res,200,{success:true,processed:true});
    }
    if (req.method === "GET" && url.pathname === "/api/dots/packages") {
      const packages=Object.entries(DOTS_MONTHLY_PACKAGES).map(([id,pack])=>({id,dotsPerWeek:pack.dotsPerWeek,priceInr:pack.pricePaise/100,billingPeriodDays:30,features:[],available:gatewayConfigured()}));
      return send(res,200,{success:true,billing:"monthly-one-time",autoDebitSupported:false,packages});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/packages/orders") {
      if(!gatewayConfigured())return send(res,503,{success:false,error:"Payment gateway is not configured."});
      const body=await readBody(req),identity=await verifyGarageIdentity(body),packageId=String(body.packageId||"").trim().toLowerCase(),pack=DOTS_MONTHLY_PACKAGES[packageId];
      if(!pack)return send(res,400,{success:false,error:"Choose a valid monthly Dots package."});
      const pricePaise=dotsMonthlyPricePaise(packageId);
      if(pricePaise<100)return send(res,503,{success:false,error:"This monthly package is not priced yet."});
      const now=Math.floor(Date.now()/1000),active=await queryD1("SELECT dots_package_expires_at AS expires_at FROM users WHERE email=? COLLATE NOCASE AND dots_package_id IS NOT NULL AND dots_package_expires_at>? LIMIT 1",[identity.email,now]);
      if(active.length)return send(res,409,{success:false,error:"A monthly Dots package is already active on this account."});
      const gateway=await gatewayRequest("/api/create-order",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amount:pricePaise/100,customer_name:identity.name,customer_email:identity.email,redirect_url:APP_ORIGIN+"/wallet.html?dots=return"})});
      if(String(gateway.status||"").toLowerCase()!=="success")return send(res,502,{success:false,error:"FamGateway could not create the monthly Dots payment."});
      const d=gatewayData(gateway),orderId=String(d.order_id||""),payableAmount=Number(d.payable_amount||d.amount||0);
      if(!orderId||!Number.isFinite(payableAmount)||Math.round(payableAmount*100)!==pricePaise)return send(res,502,{success:false,error:"FamGateway returned an unexpected monthly package amount."});
      await queryD1("INSERT INTO dots_package_orders (order_id,email,package_id,dots,amount_paise,issued_at,status,credited) VALUES (?,?,?,?,?,?,'pending',0)",[orderId,identity.email,packageId,pack.dotsPerWeek,pricePaise,Date.now()]);
      return send(res,200,{success:true,order:{orderId,packageId,dotsPerWeek:pack.dotsPerWeek,billingPeriodDays:30,amount:pricePaise/100,checkoutUrl:String(d.checkout_url||""),upiIntent:String(d.upi_intent||"")}});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/packages/verify") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body),orderId=String(body.orderId||"");
      if(!orderId||orderId.length>100)return send(res,400,{success:false,error:"Monthly package order ID required."});
      const rows=await queryD1("SELECT package_id,dots,amount_paise,status,credited FROM dots_package_orders WHERE order_id=? AND email=? COLLATE NOCASE LIMIT 1",[orderId,identity.email]),order=rows[0];
      if(!order)return send(res,404,{success:false,error:"This monthly Dots order does not belong to this Google account."});
      if(order.status!=="paid"){
        const verified=await authoritativeVerify(orderId);
        if(!paidStatus(verified))return send(res,200,{success:true,status:"pending"});
        const d=gatewayData(verified),utr=String(d.utr||d.bank_utr||d.transaction_id||"").trim(),paidAmount=Number(d.payable_amount||d.amount||0);
        if(!utr||Math.round(paidAmount*100)!==Number(order.amount_paise))throw Object.assign(new Error("Monthly package payment is not confirmed for the expected amount."),{status:409});
        const now=Math.floor(Date.now()/1000),expiresAt=now+30*86400,nextCreditAt=now+7*86400;
        await queryD1Batch([
          {sql:"UPDATE dots_package_orders SET status='paid',credited=1,utr=? WHERE order_id=? AND email=? COLLATE NOCASE AND status='pending' AND credited=0",params:[utr,orderId,identity.email]},
          {sql:"UPDATE users SET dots_package_id=(SELECT package_id FROM dots_package_orders WHERE order_id=? AND email=? COLLATE NOCASE),dots_package_started_at=?,dots_package_expires_at=?,dots_last_order_id=?,dots_next_credit_at=?,dots_credit_cycle=1,updated_at=? WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM dots_package_orders WHERE order_id=? AND email=? COLLATE NOCASE AND status='paid')",params:[orderId,identity.email,now,expiresAt,orderId,nextCreditAt,now,identity.email,orderId,identity.email]},
          {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,email,'package_credit',dots,'Monthly Dots package first credit',?,0 FROM dots_package_orders WHERE order_id=? AND email=? COLLATE NOCASE AND status='paid'",params:["dots:"+orderId+":0",now,orderId,identity.email]},
          {sql:"UPDATE balance SET amount=amount+(SELECT delta FROM wallet_transactions WHERE transaction_id=? AND applied=0) WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:["dots:"+orderId+":0",identity.email,"dots:"+orderId+":0"]},
          {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:["dots:"+orderId+":0"]}
        ]);
        await sendDotsPushOnce("dots:"+orderId+":0",identity.email,{title:"+"+Number(order.dots).toLocaleString()+" Dots added",body:"Your Dots package is active. Your wallet balance has been updated.",tag:"dots-package-"+orderId,data:{url:"/wallet.html"}}).catch(error=>console.warn("Dots package push skipped:",error.message));
      }
      await applyDueMonthlyDots(identity.email);
      const finalOrder=await queryD1("SELECT status,dots,package_id FROM dots_package_orders WHERE order_id=? AND email=? COLLATE NOCASE LIMIT 1",[orderId,identity.email]);
      if(finalOrder[0]?.status!=="paid")return send(res,409,{success:false,error:"This payment could not be applied. Please contact support with your order ID."});
      const wallet=await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]),sub=await queryD1("SELECT dots_package_expires_at AS expires_at,dots_next_credit_at AS next_credit_at FROM users WHERE email=? COLLATE NOCASE LIMIT 1",[identity.email]);
      return send(res,200,{success:true,status:"paid",repeated:Number(order.credited)===1,dotsAdded:Number(finalOrder[0].dots),dotsPerWeek:Number(DOTS_MONTHLY_PACKAGES[finalOrder[0].package_id]?.dotsPerWeek)||0,balance:Number(wallet[0]?.balance)||0,packageId:finalOrder[0].package_id,expiresAt:sub[0]?.expires_at?new Date(Number(sub[0].expires_at)*1000).toISOString():null,nextCreditAt:Number(sub[0]?.next_credit_at)||0});
    }



    if (req.method === "POST" && url.pathname === "/api/dots/webauthn/status") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body);
      const rows=await queryD1("SELECT COUNT(*) AS total FROM dots_webauthn_credentials WHERE email=? COLLATE NOCASE",[identity.accountEmail||identity.email]);
      return send(res,200,{success:true,hasPasskey:Number(rows[0]?.total||0)>0,passkeyCount:Number(rows[0]?.total||0)});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/webauthn/register/options") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body);
      const existing=await queryD1("SELECT credential_id,transports FROM dots_webauthn_credentials WHERE email=? COLLATE NOCASE",[identity.accountEmail||identity.email]);
      const options=await generateRegistrationOptions({
        rpName:"Sawantwadi",
        rpID:WEBAUTHN_RP_ID,
        userID:new Uint8Array(crypto.createHash("sha256").update(identity.email).digest()),
        userName:identity.email,
        userDisplayName:String(identity.name||identity.email.split("@")[0]).slice(0,80),
        attestationType:"none",
        excludeCredentials:existing.map(row=>({id:row.credential_id,transports:JSON.parse(row.transports||"[]")})),
        authenticatorSelection:{residentKey:"preferred",userVerification:"required",authenticatorAttachment:"platform"},
        supportedAlgorithmIDs:[-7,-257]
      });
      const now=Math.floor(Date.now()/1000),challengeId=crypto.randomUUID();
      await queryD1("DELETE FROM dots_webauthn_challenges WHERE expires_at<? OR consumed_at IS NOT NULL",[now]);
      await queryD1("INSERT INTO dots_webauthn_challenges (challenge_id,email,purpose,challenge,expires_at) VALUES (?,?,'register',?,?)",[challengeId,identity.email,options.challenge,now+300]);
      return send(res,200,{success:true,challengeId,options});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/webauthn/register/verify") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body),challengeId=String(body.challengeId||"");
      const now=Math.floor(Date.now()/1000);
      const pending=(await queryD1("SELECT challenge FROM dots_webauthn_challenges WHERE challenge_id=? AND email=? COLLATE NOCASE AND purpose='register' AND expires_at>? AND consumed_at IS NULL LIMIT 1",[challengeId,identity.email,now]))[0];
      if(!pending)return send(res,401,{success:false,error:"Phone setup expired. Tap set up again."});
      let verification;
      try{
        verification=await verifyRegistrationResponse({response:body.webauthnRegistration,expectedChallenge:pending.challenge,expectedOrigin:WEBAUTHN_ORIGIN,expectedRPID:WEBAUTHN_RP_ID,requireUserVerification:true});
      }catch(error){
        console.warn("Dots passkey registration verification failed:",error.message);
        return send(res,400,{success:false,error:"Phone verification could not be registered. Try again on this device."});
      }
      const info=verification.registrationInfo,credential=info?.credential;
      if(!verification.verified||!credential?.id||!credential.publicKey||!info.userVerified)return send(res,401,{success:false,error:"Your phone did not complete biometric verification."});
      const consumed=await queryD1("UPDATE dots_webauthn_challenges SET consumed_at=? WHERE challenge_id=? AND email=? COLLATE NOCASE AND consumed_at IS NULL AND expires_at>? RETURNING challenge_id",[now,challengeId,identity.email,now]);
      if(!consumed.length)return send(res,409,{success:false,error:"Phone setup was already used. Tap set up again."});
      const publicKey=Buffer.from(credential.publicKey).toString("base64url"),transports=JSON.stringify(credential.transports||[]);
      await queryD1("INSERT OR IGNORE INTO dots_webauthn_credentials (credential_id,email,public_key,counter,transports,device_type,backed_up,created_at) VALUES (?,?,?,?,?,?,?,?)",[credential.id,identity.accountEmail||identity.email,publicKey,Number(credential.counter)||0,transports,String(info.credentialDeviceType||"singleDevice"),info.credentialBackedUp?1:0,now]);
      const saved=await queryD1("SELECT credential_id FROM dots_webauthn_credentials WHERE credential_id=? AND email=? COLLATE NOCASE LIMIT 1",[credential.id,identity.accountEmail||identity.email]);
      if(!saved.length)return send(res,409,{success:false,error:"This phone key is already linked to another account."});
      return send(res,200,{success:true,registered:true});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/transfer/auth-options") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body),recipientEmail=String(body.recipientEmail||"").trim().toLowerCase(),amount=Number(body.amount),transferId=String(body.transferId||"");
      if(!(/^[^\s@]+@gmail\.com$/i.test(recipientEmail)||/^[a-z0-9-]+@wallet\.sawantwadi\.internal$/i.test(recipientEmail))||recipientEmail===identity.email||!Number.isSafeInteger(amount)||amount<1||amount>1000000||! /^[0-9a-f-]{36}$/i.test(transferId))return send(res,400,{success:false,error:"Invalid transfer details. Review the recipient and amount."});
      const recipient=await queryD1("SELECT email FROM users WHERE email=? COLLATE NOCASE AND identity_type='google' LIMIT 1",[recipientEmail]);
      if(!recipient.length)return send(res,404,{success:false,error:"This Gmail is not registered in Sawantwadi."});
      const credentials=await queryD1("SELECT credential_id,transports FROM dots_webauthn_credentials WHERE email=? COLLATE NOCASE",[identity.accountEmail||identity.email]);
      if(!credentials.length)return send(res,412,{success:false,error:"Set up phone verification before sending Dots."});
      const options=await generateAuthenticationOptions({rpID:WEBAUTHN_RP_ID,allowCredentials:credentials.map(row=>({id:row.credential_id,transports:JSON.parse(row.transports||"[]")})),userVerification:"required"});
      const now=Math.floor(Date.now()/1000),challengeId=crypto.randomUUID();
      await queryD1("DELETE FROM dots_webauthn_challenges WHERE expires_at<? OR consumed_at IS NOT NULL",[now]);
      await queryD1("INSERT INTO dots_webauthn_challenges (challenge_id,email,purpose,challenge,recipient_email,amount,transfer_id,expires_at) VALUES (?,?,'transfer',?,?,?,?,?)",[challengeId,identity.email,options.challenge,recipientEmail,amount,transferId,now+180]);
      return send(res,200,{success:true,challengeId,options});
    }

    if (req.method === "POST" && url.pathname === "/api/dots/transfer/lookup") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body);
      const recipientWalletId=String(body.recipientWalletId||"").trim().toUpperCase();
      let recipientEmail="",resolvedWalletId="",displayEmail="";
      if(recipientWalletId){
        if(!/^SW[A-F0-9]{20}$/.test(recipientWalletId))return send(res,400,{success:false,error:"Paste a valid wallet ID."});
        const rows=await queryD1("SELECT b.email,b.wallet_id AS walletId,c.owner_email AS displayEmail FROM balance b LEFT JOIN wallet_cards c ON c.wallet_id=b.wallet_id WHERE b.wallet_id=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM users u WHERE u.email=b.email COLLATE NOCASE AND u.identity_type='google') LIMIT 1",[recipientWalletId]);
        recipientEmail=String(rows[0]?.email||"").trim().toLowerCase();
        resolvedWalletId=String(rows[0]?.walletId||"");
        displayEmail=String(rows[0]?.displayEmail||"").trim().toLowerCase();
      }else{
        recipientEmail=String(body.recipientEmail||"").trim().toLowerCase();
        if(!/^[^\s@]+@gmail\.com$/i.test(recipientEmail))return send(res,400,{success:false,error:"Enter a valid Gmail address or wallet ID."});
        const rows=await queryD1("SELECT email FROM users WHERE email=? COLLATE NOCASE AND identity_type='google' LIMIT 1",[recipientEmail]);
        recipientEmail=String(rows[0]?.email||"").trim().toLowerCase();
        resolvedWalletId=String((await queryD1("SELECT wallet_id FROM balance WHERE email=? COLLATE NOCASE LIMIT 1",[recipientEmail]))[0]?.wallet_id||"");
        displayEmail=recipientEmail;
      }
      if(recipientEmail && recipientEmail===identity.email)return send(res,400,{success:false,error:"You can't send Dots to this same card."});
      return send(res,200,{success:true,found:!!recipientEmail,email:recipientEmail,displayEmail,walletId:resolvedWalletId});
    }
    if (req.method === "POST" && url.pathname === "/api/dots/transfer") {
      const body=await readBody(req),identity=await verifyGarageIdentity(body),recipientEmail=String(body.recipientEmail||"").trim().toLowerCase(),amount=Number(body.amount);
      if(!(/^[^\s@]+@gmail\.com$/i.test(recipientEmail)||/^[a-z0-9-]+@wallet\.sawantwadi\.internal$/i.test(recipientEmail)))return send(res,400,{success:false,error:"Enter a valid Gmail address or wallet card."});
      if(recipientEmail===identity.email)return send(res,400,{success:false,error:"You can't send Dots to your own account."});
      if(!Number.isSafeInteger(amount)||amount<1||amount>1000000)return send(res,400,{success:false,error:"Enter a valid Dots amount."});
      const challengeId=String(body.webauthnChallengeId||""),assertion=body.webauthnResponse||{},assertionId=String(assertion.id||"");
      const pending=(await queryD1("SELECT challenge,recipient_email,amount,transfer_id FROM dots_webauthn_challenges WHERE challenge_id=? AND email=? COLLATE NOCASE AND purpose='transfer' AND expires_at>? AND consumed_at IS NULL LIMIT 1",[challengeId,identity.email,Math.floor(Date.now()/1000)]))[0];
      if(!pending||String(pending.recipient_email||"").toLowerCase()!==recipientEmail||Number(pending.amount)!==amount||pending.transfer_id!==String(body.transferId||""))return send(res,401,{success:false,error:"Phone approval expired or does not match this transfer. Try again."});
      const savedCredential=(await queryD1("SELECT credential_id,public_key,counter,transports FROM dots_webauthn_credentials WHERE credential_id=? AND email=? COLLATE NOCASE LIMIT 1",[assertionId,identity.accountEmail||identity.email]))[0];
      if(!savedCredential)return send(res,401,{success:false,error:"This phone key is not registered to your account."});
      let phoneApproval;
      try{
        phoneApproval=await verifyAuthenticationResponse({
          response:assertion,
          expectedChallenge:pending.challenge,
          expectedOrigin:WEBAUTHN_ORIGIN,
          expectedRPID:WEBAUTHN_RP_ID,
          credential:{id:savedCredential.credential_id,publicKey:new Uint8Array(Buffer.from(savedCredential.public_key,"base64url")),counter:Number(savedCredential.counter)||0,transports:JSON.parse(savedCredential.transports||"[]")},
          requireUserVerification:true
        });
      }catch(error){
        console.warn("Dots transfer phone verification failed:",error.message);
        return send(res,401,{success:false,error:"Phone verification failed. No Dots were sent."});
      }
      if(!phoneApproval.verified||!phoneApproval.authenticationInfo?.userVerified)return send(res,401,{success:false,error:"Phone verification was not completed. No Dots were sent."});
      const approvedAt=Math.floor(Date.now()/1000);
      const consumed=await queryD1("UPDATE dots_webauthn_challenges SET consumed_at=? WHERE challenge_id=? AND email=? COLLATE NOCASE AND consumed_at IS NULL AND expires_at>? RETURNING challenge_id",[approvedAt,challengeId,identity.email,approvedAt]);
      if(!consumed.length)return send(res,409,{success:false,error:"This phone approval was already used. Verify again."});
      await queryD1("UPDATE dots_webauthn_credentials SET counter=?,last_used_at=? WHERE credential_id=? AND email=? COLLATE NOCASE",[Number(phoneApproval.authenticationInfo.newCounter)||0,approvedAt,assertionId,identity.accountEmail||identity.email]);
      const recipient=await queryD1("SELECT email FROM users WHERE email=? COLLATE NOCASE AND identity_type='google' LIMIT 1",[recipientEmail]);
      if(!recipient.length)return send(res,404,{success:false,error:"This Gmail is not registered in Sawantwadi."});
      await queryD1("INSERT OR IGNORE INTO balance (email,amount) VALUES (?,0)",[recipientEmail]);
      const tax=amount>100?Math.ceil(amount*0.03):0,totalDeducted=amount+tax;
      const transferId=String(body.transferId||"");if(!/^[0-9a-f-]{36}$/i.test(transferId))return send(res,400,{success:false,error:"A valid transfer reference is required."});
      const outId="transfer:"+transferId+":out",inId="transfer:"+transferId+":in",taxId="transfer:"+transferId+":tax",now=Math.floor(Date.now()/1000);
      await queryD1Batch([
        {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'transfer_out',?,?,?,0 WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?) AND EXISTS (SELECT 1 FROM users WHERE email=? COLLATE NOCASE AND identity_type='google')",params:[outId,identity.email,-amount,"Dots sent to "+recipientEmail,now,identity.email,totalDeducted,recipientEmail]},
        {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'transfer_tax',?,?,?,0 WHERE ? > 0 AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[taxId,identity.email,-tax,"Dots transfer tax (3%)",now,tax,outId]},
        {sql:"INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'transfer_in',?,?,?,0 WHERE EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[inId,recipientEmail,amount,"Dots received from "+identity.email,now,outId]},
        {sql:"UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0) AND (?=0 OR EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0))",params:[totalDeducted,identity.email,outId,tax,taxId]},
        {sql:"UPDATE balance SET amount=amount+? WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND applied=0)",params:[amount,recipientEmail,inId]},
        {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id IN (?,?) AND applied=0",params:[outId,inId]},
        {sql:"UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND applied=0",params:[taxId]}
      ]);
      const check=await queryD1("SELECT transaction_id,email,delta,applied FROM wallet_transactions WHERE transaction_id IN (?,?,?)",[outId,inId,taxId]);
      const sent=check.find(x=>x.transaction_id===outId),received=check.find(x=>x.transaction_id===inId),taxEntry=check.find(x=>x.transaction_id===taxId);
      if(!sent||!received||(tax>0&&!taxEntry)||String(sent.email).toLowerCase()!==identity.email||String(received.email).toLowerCase()!==recipientEmail||Number(sent.delta)!==-amount||Number(received.delta)!==amount||Number(sent.applied)!==1||Number(received.applied)!==1||(tax>0&&(String(taxEntry.email).toLowerCase()!==identity.email||Number(taxEntry.delta)!==-tax||Number(taxEntry.applied)!==1)))return send(res,409,{success:false,error:"Not enough Dots or transfer could not be completed. No Dots were sent."});
      const balances=await queryD1("SELECT email,amount FROM balance WHERE email IN (?,?)",[identity.email,recipientEmail]);
      await Promise.all([
        sendDotsPushOnce("transfer:"+transferId+":sender",identity.email,{title:"−"+amount.toLocaleString()+" Dots sent",body:"Transfer complete. Sent to "+recipientEmail.split("@")[0]+". Your wallet has been updated.",tag:"dots-transfer-sent-"+transferId,data:{url:"/wallet.html"}}).catch(error=>console.warn("Dots sender push skipped:",error.message)),
        sendDotsPushOnce("transfer:"+transferId+":recipient",recipientEmail,{title:"+"+amount.toLocaleString()+" Dots received",body:"You received a Dots transfer. Your wallet balance has been updated.",tag:"dots-transfer-received-"+transferId,data:{url:"/wallet.html"}}).catch(error=>console.warn("Dots recipient push skipped:",error.message))
      ]);
      return send(res,200,{success:true,transferId,amount,tax,totalDeducted,senderBalance:Number(balances.find(x=>String(x.email).toLowerCase()===identity.email)?.amount)||0,recipientBalance:Number(balances.find(x=>String(x.email).toLowerCase()===recipientEmail)?.amount)||0});
    }
    if (req.method === "POST" && url.pathname === "/api/coins/orders") {
      if (process.env.COIN_TOPUPS_ENABLED !== "true") return send(res, 403, { success: false, error: "Dot top-ups are paused." });
      if (!gatewayConfigured()) return send(res, 503, { success: false, error: "Payment gateway is not configured." });
      const body = await readBody(req), identity = await verifyGarageIdentity(body);
      const packs = { mini25: { coins: 25, amountPaise: 438 }, quick50: { coins: 50, amountPaise: 875 }, small75: { coins: 75, amountPaise: 1313 }, starter: { coins: 100, amountPaise: 1750 }, plus: { coins: 550, amountPaise: 9625 }, value: { coins: 1200, amountPaise: 21000 }, big: { coins: 2500, amountPaise: 43750 }, mega: { coins: 6500, amountPaise: 113750 }, ultimate: { coins: 14000, amountPaise: 245000 } };
      const packId = String(body.packId || "");
      let pack = packs[packId] ? { ...packs[packId], amount: packs[packId].amountPaise / 100 } : null;
      if (packId === "custom") {
        const coins = Number(body.customDots);
        if (!Number.isSafeInteger(coins) || coins < 1 || coins > 3125) return send(res, 400, { success: false, error: "Enter a whole amount from 1 to 3,125 Dots." });
        const amountPaise = Math.round(coins * 17.5);
        pack = { amount: amountPaise / 100, amountPaise, coins };
      }
      if (!pack) return send(res, 400, { success: false, error: "Choose a valid coin pack." });
      const gateway = await gatewayRequest("/api/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: pack.amount, customer_name: identity.name, customer_email: identity.email, redirect_url: APP_ORIGIN + "/wallet.html?topup=return" }) });
      if (String(gateway.status || "").toLowerCase() !== "success") { const gatewayMessage = String(gateway.message || gateway.error || "").trim(); return send(res, 502, { success: false, error: gatewayMessage ? "Payment provider rejected this amount: " + gatewayMessage : "Payment provider rejected this amount. It may be below its minimum order value; try a larger Dots amount." }); }
      const d = gatewayData(gateway), orderId = String(d.order_id || ""), payableAmount = Number(d.payable_amount || d.amount || 0);
      if (!orderId || !Number.isFinite(payableAmount) || payableAmount < pack.amount) return send(res, 502, { success: false, error: "FamGateway returned an invalid order." });
      const issuedAt = Date.now();
      await queryD1("INSERT INTO orders (order_id,email,pack_id,coins,amount,issued_at,status,credited) VALUES (?,?,?,?,?,?,'pending',0)", [orderId, identity.email, packId, pack.coins, payableAmount, issuedAt]);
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
      await sendDotsPushOnce("topup:"+orderId,identity.email,{title:"+"+Number(order.coins).toLocaleString()+" Dots added",body:"Payment confirmed. Your wallet balance has been updated.",tag:"dots-topup-"+orderId,data:{url:"/wallet.html"}}).catch(error=>console.warn("Dots top-up push skipped:",error.message));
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
      const accountEmail = String(identity.accountEmail || identity.email).toLowerCase(), walletEmail = identity.email;
      const vehicleId = String(body.vehicleId || ""), action = String(body.action || ""), vehicle = GARAGE_CARS[vehicleId];
      if (!vehicle || !["unlock", "maintenance"].includes(action)) return send(res, 400, { success: false, error: "Invalid garage purchase" });
      const now = Math.floor(Date.now() / 1000), issuedAt = Date.now(), orderId = crypto.randomUUID();
      const existing = await queryD1("SELECT maintenance_until FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=? LIMIT 1", [accountEmail, vehicleId]);
      if (action === "unlock" && existing.length) return send(res, 409, { success: false, error: "This car is already unlocked." });
      if (action === "maintenance" && !existing.length) return send(res, 404, { success: false, error: "Unlock this car first." });
      const amount = Number(vehicle.amount);
      if (!Number.isSafeInteger(amount) || amount < 1) return send(res, 400, { success: false, error: "Invalid vehicle price." });
      await queryD1Batch([
        { sql: "INSERT INTO sho1re1_garage_orders (order_id,email,vehicle_id,action,amount,issued_at,status) SELECT ?,?,?,?,?,?,'paid' WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?) AND ((?='unlock' AND NOT EXISTS (SELECT 1 FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=?)) OR (?='maintenance' AND EXISTS (SELECT 1 FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=?)))", params: [orderId,accountEmail,vehicleId,action,amount,issuedAt,walletEmail,amount,action,accountEmail,vehicleId,action,accountEmail,vehicleId] },
        { sql: "UPDATE balance SET amount=amount-? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM sho1re1_garage_orders WHERE order_id=? AND email=? COLLATE NOCASE AND status='paid')", params: [amount,walletEmail,amount,orderId,accountEmail] },
        { sql: "INSERT INTO sho1re1_garage_vehicles (email,vehicle_id,unlocked_at,maintenance_until,updated_at) SELECT ?,?,?,?,? WHERE ?='unlock' AND EXISTS (SELECT 1 FROM sho1re1_garage_orders WHERE order_id=? AND status='paid')", params: [accountEmail,vehicleId,now,now+30*86400,now,action,orderId] },
        { sql: "UPDATE sho1re1_garage_vehicles SET maintenance_until=MAX(?,maintenance_until)+30*86400,updated_at=? WHERE email=? COLLATE NOCASE AND vehicle_id=? AND ?='maintenance' AND EXISTS (SELECT 1 FROM sho1re1_garage_orders WHERE order_id=? AND status='paid')", params: [now,now,accountEmail,vehicleId,action,orderId] }
      ]);
      const order = await queryD1("SELECT order_id FROM sho1re1_garage_orders WHERE order_id=? AND email=? COLLATE NOCASE AND status='paid' LIMIT 1", [orderId,accountEmail]);
      if (!order.length) {
        const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [walletEmail]);
        const balance = Number(wallet[0]?.balance) || 0;
        return send(res, 409, { success: false, error: balance < amount ? "Not enough Dots. You need " + (amount-balance) + " more." : "This vehicle purchase could not be completed. Refresh your garage and try again." });
      }
      const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [identity.email]);
      const owned = await queryD1("SELECT maintenance_until FROM sho1re1_garage_vehicles WHERE email=? COLLATE NOCASE AND vehicle_id=? LIMIT 1", [accountEmail,vehicleId]);
      await sendDotsPushOnce("garage:"+orderId,accountEmail,{title:"−"+amount.toLocaleString()+" Dots spent",body:"Used for "+vehicle.name+". Your wallet balance has been updated.",tag:"dots-garage-"+orderId,data:{url:"/wallet.html"}}).catch(error=>console.warn("Dots garage push skipped:",error.message));
      return send(res, 200, { success: true, vehicleId, action, coinsSpent: amount, balance: Number(wallet[0]?.balance) || 0, walletId:String(identity.walletId||""), maintenanceUntil: Number(owned[0]?.maintenance_until) || 0 });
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
      const accountEmail = String(identity.accountEmail || identity.email).toLowerCase(), walletEmail = identity.email;
      const planId = String(body.planId || ""), plan = PLANS[planId];
      const purchaseId = String(body.purchaseId || "");
      if (!plan) return send(res, 400, { success: false, error: "Choose a valid membership plan." });
      if (!/^[A-Za-z0-9_-]{16,80}$/.test(purchaseId)) return send(res, 400, { success: false, error: "A valid purchase reference is required." });
      await ensureGoogleUser({...identity,email:accountEmail});
      const previous = await queryD1("SELECT kind,delta,note,created_at,applied FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE LIMIT 1", ["plan:"+purchaseId,walletEmail]);
      if (previous[0]?.applied === 1 || Number(previous[0]?.applied) === 1) {
        const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [walletEmail]);
        const current = await queryD1("SELECT expires_at FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [accountEmail]);
        return send(res, 200, { success: true, repeated: true, planId, coinsSpent: Math.abs(Number(previous[0].delta)||0), balance: Number(wallet[0]?.balance)||0, walletId:String(identity.walletId||""), expiresAt: current[0]?.expires_at ? new Date(Number(current[0].expires_at)*1000).toISOString() : null });
      }
      const now = Math.floor(Date.now()/1000);
      await queryD1Batch([
        { sql: "INSERT OR IGNORE INTO wallet_transactions (transaction_id,email,kind,delta,note,created_at,applied) SELECT ?,?,'membership',?,?,?,0 WHERE EXISTS (SELECT 1 FROM balance WHERE email=? COLLATE NOCASE AND amount>=?)", params: ["plan:"+purchaseId,walletEmail,-plan.coins,"Membership · "+planId,now,walletEmail,plan.coins] },
        { sql: "UPDATE balance SET amount=amount+? WHERE email=? COLLATE NOCASE AND amount>=? AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE AND applied=0)", params: [-plan.coins,walletEmail,plan.coins,"plan:"+purchaseId,walletEmail] },
        { sql: "UPDATE users SET plan=?,enabled=1,updated_at=?,last_seen_at=?,expires_at=MAX(?,COALESCE(expires_at,0))+?,logger=? WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE AND applied=0)", params: [planId,now,now,now,plan.days*86400,identity.sub,accountEmail,"plan:"+purchaseId,walletEmail] },
        { sql: "UPDATE wallet_transactions SET applied=1 WHERE transaction_id=? AND email=? COLLATE NOCASE AND applied=0", params: ["plan:"+purchaseId,walletEmail] }
      ]);
      const purchase = await queryD1("SELECT delta,applied FROM wallet_transactions WHERE transaction_id=? AND email=? COLLATE NOCASE LIMIT 1", ["plan:"+purchaseId,walletEmail]);
      if (!purchase.length || Number(purchase[0].applied) !== 1) {
        const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [walletEmail]);
        return send(res, 409, { success: false, error: "Not enough Dots. You need " + Math.max(0,plan.coins-(Number(wallet[0]?.balance)||0)) + " more.", requiredCoins: plan.coins, balance: Number(wallet[0]?.balance)||0 });
      }
      const wallet = await queryD1("SELECT amount AS balance FROM balance WHERE email=? COLLATE NOCASE LIMIT 1", [walletEmail]);
      const current = await queryD1("SELECT expires_at FROM users WHERE email=? COLLATE NOCASE LIMIT 1", [accountEmail]);
      await sendDotsPushOnce("plan:"+purchaseId,accountEmail,{title:"−"+plan.coins.toLocaleString()+" Dots spent",body:plan.label+" membership purchased. Your wallet balance has been updated.",tag:"dots-membership-"+purchaseId,data:{url:"/wallet.html"}}).catch(error=>console.warn("Dots membership push skipped:",error.message));
      return send(res, 200, { success: true, planId, coinsSpent: plan.coins, balance: Number(wallet[0]?.balance)||0, walletId:String(identity.walletId||""), expiresAt: current[0]?.expires_at ? new Date(Number(current[0].expires_at)*1000).toISOString() : null });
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
      await applyDueMonthlyDots(email,now);
      return send(res, 200, { success: true, email, subscriptions });
    }
    return send(res, 404, { success: false, error: "Not found" });
  } catch (error) {
    console.error("Payment API error:", error.message);
    return send(res, error.status || 500, { success: false, error: error.message || "Payment service error" });
  }
});
server.listen(PORT, () => console.log("Sho1re1 simple payment service listening on", PORT));
