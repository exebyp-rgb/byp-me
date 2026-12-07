-- BYP MVP schema

CREATE TABLE hosts (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT,
  boosted_product_id TEXT,
  boosted_at TEXT
);

-- id is also the public URL slug: byp.me/<host>/<id>
CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT,
  category TEXT,
  image TEXT,
  aliases TEXT NOT NULL DEFAULT '',      -- spoken aliases, comma separated ("дельта два, р1500")
  summary TEXT,
  specs TEXT NOT NULL DEFAULT '[]',      -- JSON [[label, value], ...]
  pros TEXT NOT NULL DEFAULT '[]',       -- JSON [string]
  cons TEXT NOT NULL DEFAULT '[]',       -- JSON [string]
  sources TEXT NOT NULL DEFAULT '[]',    -- JSON [{title, url}]
  verified INTEGER NOT NULL DEFAULT 0,   -- 1 = facts checked against a source
  updated_at TEXT NOT NULL DEFAULT (date('now'))
);

CREATE TABLE offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  shop TEXT NOT NULL,
  url TEXT NOT NULL,
  affiliate_url TEXT,
  price INTEGER,                          -- UAH, NULL = unknown
  old_price INTEGER,
  in_stock INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (date('now'))
);
CREATE INDEX offers_product ON offers(product_id);

-- products of the current live show (Booster searches only here)
CREATE TABLE show_items (
  host_slug TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (host_slug, product_id)
);

-- view / click / boost / command log
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  host_slug TEXT,
  type TEXT NOT NULL,
  product_id TEXT,
  offer_id INTEGER,
  source TEXT,
  detail TEXT,
  ts TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX events_type_ts ON events(type, ts);
