-- viewer messages from the Listener (TikTok / YouTube), filtered; questions are read to the host
CREATE TABLE chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  host_slug TEXT NOT NULL,
  platform TEXT NOT NULL,
  author TEXT,
  text TEXT NOT NULL,
  is_q INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new',   -- new / done / skip
  ts TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX chat_host_ts ON chat(host_slug, ts);
