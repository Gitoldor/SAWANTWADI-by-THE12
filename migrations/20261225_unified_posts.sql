-- One-time content consolidation. Payment references remain outside posts.
CREATE TABLE posts_unified (
  id TEXT PRIMARY KEY,
  content_kind TEXT NOT NULL CHECK(content_kind IN ('post','reel','long_form','place')),
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  hashtags TEXT,
  type TEXT NOT NULL,
  subtype TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'FREE',
  lat REAL,
  lng REAL,
  image TEXT,
  link TEXT,
  plan2 TEXT,
  createdOn TEXT,
  email TEXT COLLATE NOCASE,
  expiry_days INTEGER NOT NULL DEFAULT 30,
  expires_at INTEGER NOT NULL,
  source_table TEXT,
  source_id TEXT,
  post_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  product_title TEXT,
  product_image TEXT,
  product_link TEXT
);
CREATE TABLE IF NOT EXISTS post_payment_records (
  order_id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  utr TEXT NOT NULL,
  amount REAL NOT NULL,
  post_code TEXT,
  created_at INTEGER NOT NULL
);

-- Preserve existing content and assign an existing account to records without an owner.
INSERT INTO posts_unified
SELECT 'post-'||id,'post',title,topic,NULL,type,subtype,plan,lat,lng,image,link,
  CASE WHEN upper(coalesce(plan2,'')) IN ('7D','14D','30D') THEN upper(plan2) ELSE '30D' END,
  coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  coalesce(nullif(trim(email),''),(SELECT email FROM users WHERE email IS NOT NULL AND trim(email)<>'' ORDER BY random() LIMIT 1)),
  CASE WHEN upper(coalesce(plan2,''))='7D' THEN 7 WHEN upper(coalesce(plan2,''))='14D' THEN 14 ELSE 30 END,
  cast(strftime('%s',coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER)+
    (CASE WHEN upper(coalesce(plan2,''))='7D' THEN 7 WHEN upper(coalesce(plan2,''))='14D' THEN 14 ELSE 30 END)*86400,
  'posts',cast(id AS TEXT),postCode,
  cast(strftime('%s',coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER),cast(strftime('%s','now') AS INTEGER),NULL,NULL,NULL
FROM posts;

INSERT INTO posts_unified
SELECT 'reel-'||id,'reel',title,topic,NULL,type,subtype,plan,lat,lng,image,link,
  CASE WHEN upper(coalesce(plan2,'')) IN ('7D','14D','30D') THEN upper(plan2) ELSE '30D' END,
  coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  coalesce(nullif(trim(email),''),(SELECT email FROM users WHERE email IS NOT NULL AND trim(email)<>'' ORDER BY random() LIMIT 1)),
  CASE WHEN upper(coalesce(plan2,''))='7D' THEN 7 WHEN upper(coalesce(plan2,''))='14D' THEN 14 ELSE 30 END,
  cast(strftime('%s',coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER)+
    (CASE WHEN upper(coalesce(plan2,''))='7D' THEN 7 WHEN upper(coalesce(plan2,''))='14D' THEN 14 ELSE 30 END)*86400,
  'reels',cast(id AS TEXT),postCode,
  cast(strftime('%s',coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER),cast(strftime('%s','now') AS INTEGER),NULL,NULL,NULL
FROM reels;

INSERT INTO posts_unified
SELECT 'long_form-'||id,'long_form',title,topic,NULL,type,subtype,plan,lat,lng,image,link,
  CASE WHEN upper(coalesce(plan2,'')) IN ('7D','14D','30D') THEN upper(plan2) ELSE '30D' END,
  coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  coalesce(nullif(trim(email),''),(SELECT email FROM users WHERE email IS NOT NULL AND trim(email)<>'' ORDER BY random() LIMIT 1)),
  CASE WHEN upper(coalesce(plan2,''))='7D' THEN 7 WHEN upper(coalesce(plan2,''))='14D' THEN 14 ELSE 30 END,
  cast(strftime('%s',coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER)+
    (CASE WHEN upper(coalesce(plan2,''))='7D' THEN 7 WHEN upper(coalesce(plan2,''))='14D' THEN 14 ELSE 30 END)*86400,
  'long_forms',cast(id AS TEXT),postCode,
  cast(strftime('%s',coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER),cast(strftime('%s','now') AS INTEGER),NULL,NULL,NULL
FROM long_forms;

INSERT INTO posts_unified
SELECT 'place-'||id,'place',title,topic,NULL,type,subtype,plan,lat,lng,image,link,
  CASE WHEN upper(coalesce(plan2,'')) IN ('7D','14D','30D') THEN upper(plan2) ELSE '30D' END,
  coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  coalesce(nullif(trim(email),''),(SELECT email FROM users WHERE email IS NOT NULL AND trim(email)<>'' ORDER BY random() LIMIT 1)),
  CASE WHEN upper(coalesce(plan2,''))='7D' THEN 7 WHEN upper(coalesce(plan2,''))='14D' THEN 14 ELSE 30 END,
  cast(strftime('%s',coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER)+
    (CASE WHEN upper(coalesce(plan2,''))='7D' THEN 7 WHEN upper(coalesce(plan2,''))='14D' THEN 14 ELSE 30 END)*86400,
  'places',cast(id AS TEXT),postCode,
  cast(strftime('%s',coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER),cast(strftime('%s','now') AS INTEGER),NULL,NULL,NULL
FROM places;

-- Payment metadata is stored separately and is never part of posts.
INSERT OR IGNORE INTO post_payment_records
SELECT paymentOrderId,'post-'||id,paymentUtr,coalesce(paymentAmount,0),postCode,cast(strftime('%s','now') AS INTEGER)
FROM posts WHERE paymentOrderId IS NOT NULL AND trim(paymentOrderId)<>'' AND paymentUtr IS NOT NULL AND trim(paymentUtr)<>'';
INSERT OR IGNORE INTO post_payment_records
SELECT paymentOrderId,'reel-'||id,paymentUtr,coalesce(paymentAmount,0),postCode,cast(strftime('%s','now') AS INTEGER)
FROM reels WHERE paymentOrderId IS NOT NULL AND trim(paymentOrderId)<>'' AND paymentUtr IS NOT NULL AND trim(paymentUtr)<>'';
INSERT OR IGNORE INTO post_payment_records
SELECT paymentOrderId,'long_form-'||id,paymentUtr,coalesce(paymentAmount,0),postCode,cast(strftime('%s','now') AS INTEGER)
FROM long_forms WHERE paymentOrderId IS NOT NULL AND trim(paymentOrderId)<>'' AND paymentUtr IS NOT NULL AND trim(paymentUtr)<>'';
INSERT OR IGNORE INTO post_payment_records
SELECT paymentOrderId,'place-'||id,paymentUtr,coalesce(paymentAmount,0),postCode,cast(strftime('%s','now') AS INTEGER)
FROM places WHERE paymentOrderId IS NOT NULL AND trim(paymentOrderId)<>'' AND paymentUtr IS NOT NULL AND trim(paymentUtr)<>'';

ALTER TABLE posts RENAME TO posts_legacy_backup;
ALTER TABLE posts_unified RENAME TO posts;
DROP TABLE posts_legacy_backup;
DROP TABLE reels;
DROP TABLE long_forms;

-- Keep the old places intake table temporarily for the deployed publisher.
UPDATE places SET createdOn=coalesce(createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  plan2=CASE WHEN upper(coalesce(plan2,'')) IN ('7D','14D','30D') THEN upper(plan2) ELSE '30D' END;

CREATE INDEX idx_posts_expiry ON posts(expires_at);
CREATE INDEX idx_posts_email ON posts(email);
CREATE INDEX idx_posts_kind ON posts(content_kind);

CREATE TRIGGER places_sync_to_posts AFTER INSERT ON places BEGIN
  INSERT OR IGNORE INTO posts
  (id,content_kind,title,topic,hashtags,type,subtype,plan,lat,lng,image,link,plan2,createdOn,email,expiry_days,expires_at,source_table,source_id,post_code,created_at,updated_at)
  VALUES
  ('place-'||NEW.id,'place',NEW.title,NEW.topic,NULL,NEW.type,NEW.subtype,NEW.plan,NEW.lat,NEW.lng,NEW.image,NEW.link,
   CASE WHEN upper(coalesce(NEW.plan2,'')) IN ('7D','14D','30D') THEN upper(NEW.plan2) ELSE '30D' END,
   coalesce(NEW.createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now')),
   coalesce(nullif(trim(NEW.email),''),(SELECT email FROM users WHERE email IS NOT NULL AND trim(email)<>'' ORDER BY random() LIMIT 1)),
   CASE WHEN upper(coalesce(NEW.plan2,''))='7D' THEN 7 WHEN upper(coalesce(NEW.plan2,''))='14D' THEN 14 ELSE 30 END,
   cast(strftime('%s',coalesce(NEW.createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER)+
     (CASE WHEN upper(coalesce(NEW.plan2,''))='7D' THEN 7 WHEN upper(coalesce(NEW.plan2,''))='14D' THEN 14 ELSE 30 END)*86400,
   'places',cast(NEW.id AS TEXT),NEW.postCode,
   cast(strftime('%s',coalesce(NEW.createdOn,strftime('%Y-%m-%dT%H:%M:%fZ','now'))) AS INTEGER),cast(strftime('%s','now') AS INTEGER));
  INSERT OR IGNORE INTO post_payment_records
  SELECT NEW.paymentOrderId,'place-'||NEW.id,NEW.paymentUtr,coalesce(NEW.paymentAmount,0),NEW.postCode,cast(strftime('%s','now') AS INTEGER)
  WHERE NEW.paymentOrderId IS NOT NULL AND trim(NEW.paymentOrderId)<>'' AND NEW.paymentUtr IS NOT NULL AND trim(NEW.paymentUtr)<>'';
END;

CREATE TRIGGER places_remove_from_posts AFTER DELETE ON places BEGIN
  DELETE FROM posts WHERE source_table='places' AND source_id=cast(OLD.id AS TEXT);
  DELETE FROM post_payment_records WHERE post_id='place-'||OLD.id;
END;
