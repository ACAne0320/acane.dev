-- Edge-cache invalidation that works in every data center. Cache API
-- deletes only reach the local colo, so cached pages and API reads key on
-- the version of each tag they depend on, and a write bumps the versions
-- (worker/lib/cachetags.js).
CREATE TABLE cache_versions (
  tag TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0
);

INSERT INTO cache_versions (tag) VALUES ('home'), ('notes'), ('feed'), ('now'), ('shino'), ('links');
