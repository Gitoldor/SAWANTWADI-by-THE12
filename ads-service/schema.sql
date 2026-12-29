CREATE TABLE IF NOT EXISTS ads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  destination_url TEXT NOT NULL,
  cta TEXT NOT NULL DEFAULT 'Learn more',
  city TEXT NOT NULL DEFAULT 'Sawantwadi',
  placement TEXT NOT NULL DEFAULT 'menu_top',
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','paused','rejected','completed')),
  priority INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ads_delivery_idx ON ads(status, placement, city, starts_at, ends_at, priority);