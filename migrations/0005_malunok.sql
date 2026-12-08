-- Malunok: viewers upload a child's drawing, the host approves it, Kie.ai animates it, the result is shown on air
CREATE TABLE malunok (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nick TEXT NOT NULL,                     -- TikTok / YouTube nickname shown on air (never a child's real name)
  img TEXT NOT NULL,                      -- data URL, resized in the browser (JPEG, max 1280 px)
  ip_hash TEXT,                           -- salted hash, only for the upload rate limit
  status TEXT NOT NULL DEFAULT 'new',     -- new / rejected / generating / done / failed
  prompt TEXT,
  task_id TEXT,
  video_url TEXT,
  error TEXT,
  credits REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  approved_at TEXT,
  done_at TEXT,
  checked_at TEXT,
  shown_at TEXT
);
CREATE INDEX malunok_status ON malunok(status, id);
CREATE INDEX malunok_ip ON malunok(ip_hash, created_at);
