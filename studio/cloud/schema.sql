CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY,
  revision TEXT NOT NULL,
  data TEXT NOT NULL CHECK (json_valid(data))
);
CREATE TABLE IF NOT EXISTS images (
  draft TEXT NOT NULL REFERENCES drafts(id),
  name TEXT NOT NULL,
  part INTEGER NOT NULL,
  bytes BLOB NOT NULL,
  PRIMARY KEY (draft, name, part)
);

-- A single publication per slug. Compare-and-swap protects simultaneous tabs.
CREATE TABLE IF NOT EXISTS publications (
  draft TEXT PRIMARY KEY REFERENCES drafts(id),
  job TEXT NOT NULL CHECK (json_valid(job))
);
