import express from "express";
import helmet from "helmet";
import crypto from "node:crypto";

const app = express();
app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(express.json({ limit: "32kb" }));
app.use(express.static("public", { index: "admin.html" }));
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", process.env.APP_ORIGIN || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,X-Ads-Admin-Key,X-Ads-Timestamp,X-Ads-Signature");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const PORT = Number(process.env.PORT || 10000);
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
const D1_DATABASE_ID = process.env.D1_DATABASE_ID;
const CF_API_TOKEN = process.env.CF_API_TOKEN;
const ADMIN_KEY = process.env.ADS_ADMIN_KEY;

async function query(sql, params = []) {
  if (!CF_ACCOUNT_ID || !D1_DATABASE_ID || !CF_API_TOKEN) {
    const error = new Error("Ads database is not configured");
    error.status = 503;
    throw error;
  }
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/d1/database/${D1_DATABASE_ID}/query`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${CF_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ sql, params })
    }
  );
  const body = await response.json();
  if (!response.ok || !body.success) throw new Error("Ads database request failed");
  return body.result?.[0]?.results || [];
}

function admin(req, res, next) {
  const supplied = Buffer.from(String(req.get("X-Ads-Admin-Key") || ""));
  const expected = Buffer.from(String(ADMIN_KEY || ""));
  if (!ADMIN_KEY || supplied.length !== expected.length ||
      !crypto.timingSafeEqual(supplied, expected)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.get("/healthz", (_req, res) => res.json({ ok: true, service: "sawantwadi-ads" }));


app.post("/api/internal/campaigns", async (req, res) => {
  const secret=String(process.env.ADS_INTERNAL_SECRET||"");
  const stamp=String(req.get("X-Ads-Timestamp")||"");
  const supplied=String(req.get("X-Ads-Signature")||"");
  const age=Math.abs(Math.floor(Date.now()/1000)-Number(stamp));
  const raw=JSON.stringify(req.body||{});
  const expected=secret?crypto.createHmac("sha256",secret).update(stamp+"."+raw).digest("hex"):"";
  const a=Buffer.from(supplied),b=Buffer.from(expected);
  if(!secret||!/^\d{10}$/.test(stamp)||age>300||a.length!==b.length||!crypto.timingSafeEqual(a,b)) return res.status(401).json({error:"Unauthorized"});
  const body=req.body||{};
  if(!/^[a-f0-9-]{36}$/i.test(String(body.id||""))||!String(body.advertiser_email||"").includes("@")||!String(body.payment_ref||"").startsWith("ad:")||Number(body.paid_dots)<1) return res.status(400).json({error:"Invalid paid campaign"});
  const cols=await query("PRAGMA table_info(ads)");
  const names=new Set(cols.map(x=>x.name));
  if(!names.has("advertiser_email")) await query("ALTER TABLE ads ADD COLUMN advertiser_email TEXT");
  if(!names.has("payment_ref")) await query("ALTER TABLE ads ADD COLUMN payment_ref TEXT");
  if(!names.has("paid_dots")) await query("ALTER TABLE ads ADD COLUMN paid_dots INTEGER NOT NULL DEFAULT 0");
  await query("INSERT INTO ads (id,title,description,image_url,destination_url,cta,city,placement,starts_at,ends_at,status,priority,advertiser_email,payment_ref,paid_dots) VALUES (?,?,?,?,?,?,?,?,?,?,'pending',0,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,image_url=excluded.image_url,destination_url=excluded.destination_url,ends_at=excluded.ends_at,advertiser_email=excluded.advertiser_email,payment_ref=excluded.payment_ref,paid_dots=excluded.paid_dots WHERE ads.payment_ref=excluded.payment_ref",
    [body.id,String(body.title).slice(0,100),String(body.description||"").slice(0,240),String(body.image_url),String(body.destination_url),String(body.cta||"Learn more").slice(0,40),"Sawantwadi","menu_top",String(body.starts_at),String(body.ends_at),String(body.advertiser_email).toLowerCase(),String(body.payment_ref),Number(body.paid_dots)]);
  res.status(200).json({success:true,id:body.id,status:"pending"});
});

app.get("/api/ads/serve", async (req, res) => {
  try {
    const placement = String(req.query.placement || "menu_top").slice(0, 40);
    const city = String(req.query.city || "Sawantwadi").slice(0, 80);
    const rows = await query(
      "SELECT id,title,description,image_url,destination_url,cta FROM ads WHERE status='active' AND placement=? AND (city=? OR city='All') AND starts_at<=CURRENT_TIMESTAMP AND ends_at>=CURRENT_TIMESTAMP ORDER BY priority DESC, created_at ASC LIMIT 1",
      [placement, city]
    );
    res.setHeader("Cache-Control", "no-store");
    res.json({ ad: rows[0] || null });
  } catch (error) {
    res.status(error.status || 503).json({ ad: null, error: "Ads temporarily unavailable" });
  }
});

app.post("/api/ads/:id/click", async (req, res) => {
  try {
    await query("UPDATE ads SET clicks=clicks+1 WHERE id=? AND status='active'", [String(req.params.id).slice(0, 64)]);
    res.status(204).end();
  } catch (_) { res.status(204).end(); }
});

app.post("/api/admin/image-upload", admin, express.raw({ type: () => true, limit: "8mb" }), async (req, res) => {
  try {
    const contentType = String(req.get("Content-Type") || "");
    if (!contentType.toLowerCase().startsWith("multipart/form-data;") || !Buffer.isBuffer(req.body) || !req.body.length) {
      return res.status(400).json({ error: "Choose an image to upload." });
    }
    const upload = await fetch("https://sawantwadi-read-api.onrender.com/image-upload", {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: req.body
    });
    const result = await upload.json().catch(() => ({}));
    if (!upload.ok || result.success !== true || !result.image?.image_url) {
      return res.status(502).json({ error: result.error || "BasePic image upload failed." });
    }
    res.status(200).json({ success: true, image: { image_url: result.image.image_url } });
  } catch (_) {
    res.status(502).json({ error: "BasePic upload is temporarily unavailable." });
  }
});

app.post("/api/admin/ads", admin, async (req, res) => {
  const body = req.body || {};
  const required = ["title", "image_url", "destination_url", "starts_at", "ends_at"];
  if (required.some(key => typeof body[key] !== "string" || !body[key].trim())) {
    return res.status(400).json({ error: "Missing required fields" });
  }
  for (const key of ["image_url", "destination_url"]) {
    try { if (!["https:", "http:"].includes(new URL(body[key]).protocol)) throw new Error(); }
    catch { return res.status(400).json({ error: "Invalid URL" }); }
  }
  const id = crypto.randomUUID();
  try {
    await query(
      "INSERT INTO ads (id,title,description,image_url,destination_url,cta,city,placement,starts_at,ends_at,status,priority) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      [id, body.title.slice(0,100), String(body.description || "").slice(0,240), body.image_url, body.destination_url, String(body.cta || "Learn more").slice(0,40), String(body.city || "Sawantwadi").slice(0,80), String(body.placement || "menu_top").slice(0,40), body.starts_at, body.ends_at, "pending", Math.max(0, Math.min(100, Number(body.priority || 0)))]
    );
    res.status(201).json({ id, status: "pending" });
  } catch (error) { res.status(error.status || 500).json({ error: "Could not create campaign" }); }
});


app.get("/api/admin/ads", admin, async (_req, res) => {
  try {
    const rows = await query("SELECT id,title,city,placement,starts_at,ends_at,status,impressions,clicks,created_at FROM ads ORDER BY created_at DESC LIMIT 100");
    res.json({ ads: rows });
  } catch (error) { res.status(error.status || 503).json({ error: "Could not load campaigns" }); }
});

app.patch("/api/admin/ads/:id/status", admin, async (req, res) => {
  const allowed = ["active", "paused", "rejected"];
  const status = String(req.body?.status || "");
  if (!allowed.includes(status)) return res.status(400).json({ error: "Invalid campaign status" });
  try {
    await query("UPDATE ads SET status=? WHERE id=?", [status, String(req.params.id).slice(0,64)]);
    res.json({ ok: true, status });
  } catch (error) { res.status(error.status || 500).json({ error: "Could not update campaign" }); }
});

app.listen(PORT, "0.0.0.0", () => console.log(`Sawantwadi Ads listening on ${PORT}`));