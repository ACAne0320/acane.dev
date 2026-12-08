-- acane.dev dynamic content (spec §3.2). Times are Unix milliseconds.

-- Timeline: notes, listen, watch, gallery images. Kind-specific fields live
-- in `payload` (JSON). `category` is a real column (images only) because the
-- gallery and the timeline both filter on it.
CREATE TABLE entries (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'listen', 'watch', 'image')),
  category TEXT CHECK (category IN ('illustration', 'reference', 'sticker')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  body_zh TEXT NOT NULL DEFAULT '',
  body_en TEXT,
  payload TEXT NOT NULL DEFAULT '{}',
  CHECK ((kind = 'image') = (category IS NOT NULL))
);
CREATE INDEX entries_cursor ON entries (created_at DESC, id DESC);
CREATE INDEX entries_kind_cursor ON entries (kind, created_at DESC, id DESC);
CREATE INDEX entries_category_cursor ON entries (category, created_at DESC, id DESC) WHERE category IS NOT NULL;

-- Every stored image (gallery, note attachments, watch covers, link
-- avatars). Objects in R2 are written once at `r2_key` and never modified.
CREATE TABLE images (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  source_url TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE status (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  emoji TEXT NOT NULL,
  text_zh TEXT NOT NULL,
  text_en TEXT,
  mood TEXT CHECK (mood IN ('default', 'smile', 'shy', 'fidget')),
  set_at INTEGER NOT NULL,
  expires_at INTEGER
);

CREATE TABLE steam_recent (
  appid INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  playtime_2weeks INTEGER NOT NULL,
  playtime_forever INTEGER NOT NULL,
  icon_url TEXT,
  synced_at INTEGER NOT NULL
);

CREATE TABLE links (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  avatar_image_id TEXT REFERENCES images (id),
  desc_zh TEXT NOT NULL DEFAULT '',
  desc_en TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Key/value settings; values are JSON.
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE login_requests (
  code TEXT PRIMARY KEY,
  claim_hash TEXT NOT NULL UNIQUE,
  device TEXT NOT NULL DEFAULT '{}',
  state TEXT NOT NULL CHECK (state IN ('pending', 'approved', 'denied', 'claimed')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- `id` is the SHA-256 of the cookie value; the cookie itself is never stored.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  device TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL
);

CREATE TABLE webhook_deliveries (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL,
  target TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  last_status INTEGER,
  last_error TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX webhook_deliveries_created ON webhook_deliveries (created_at DESC);
