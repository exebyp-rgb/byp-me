-- promo code shown next to the Buy button
ALTER TABLE offers ADD COLUMN promo_code TEXT;
ALTER TABLE offers ADD COLUMN promo_note TEXT;
ALTER TABLE offers ADD COLUMN promo_until TEXT;   -- YYYY-MM-DD, hidden after this date

-- sales reported by the affiliate network postback (Admitad)
CREATE TABLE conversions (
  order_id TEXT PRIMARY KEY,
  network TEXT NOT NULL DEFAULT 'admitad',
  program TEXT,
  status TEXT,                 -- pending / approved / declined
  order_sum REAL,
  payment REAL,                -- our commission
  currency TEXT,
  subid TEXT,                  -- host
  subid1 TEXT,                 -- traffic source (tiktok, youtube, ...)
  subid2 TEXT,                 -- product id
  subid3 TEXT,                 -- show date YYYYMMDD
  action_date TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX conversions_updated ON conversions(updated_at);
