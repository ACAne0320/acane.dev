// Edge-cache invalidation by tag (spec §7). The Cache API can only delete
// entries in the data center that runs the code, so instead of deleting,
// every cached URL keys on the current version of each tag it depends on
// (table `cache_versions`), and a write bumps those versions. Old entries
// are never served again and expire on their own.
export const TAGS_BY_KIND = {
  note: ["home", "notes", "feed"],
  listen: ["home", "now"],
  watch: ["home", "now"],
  image: ["home", "shino"],
  status: ["home", "now"],
  link: ["links"],
  steam: ["now"],
};

// Which tags each cached page or public read depends on.
const PATH_TAGS = [
  [/^\/$/, ["home", "now"]],
  [/^\/notes\//, ["notes"]],
  [/^\/feed\.xml$/, ["feed"]],
  [/^\/shino\/$/, ["shino"]],
  [/^\/links\/$/, ["links"]],
  [/^\/api\/v1\/timeline\/?$/, ["home"]],
  [/^\/api\/v1\/notes(\/|$)/, ["notes"]],
  [/^\/api\/v1\/now\/?$/, ["now"]],
  // Every listen write bumps "now": the playlist and the lyrics follow it.
  [/^\/api\/v1\/listen(\/|$)/, ["now"]],
  [/^\/api\/v1\/gallery\/?$/, ["shino"]],
  [/^\/api\/v1\/links\/?$/, ["links"]],
];

export function tagsForPath(pathname) {
  return PATH_TAGS.find(([pattern]) => pattern.test(pathname))?.[1] ?? [];
}

export function tagsForKind(kind) {
  const tags = TAGS_BY_KIND[kind];
  if (!tags) throw new Error(`No cache tags for kind: ${kind}`);
  return tags;
}

const placeholders = (list) => list.map(() => "?").join(", ");

// "home.4-now.9": the part of the cache key that changes on writes.
export async function dataVersion(db, pathname) {
  const tags = tagsForPath(pathname);
  if (!tags.length) return "";
  const { results } = await db
    .prepare(`SELECT tag, version FROM cache_versions WHERE tag IN (${placeholders(tags)})`)
    .bind(...tags)
    .all();
  const versions = new Map(results.map((row) => [row.tag, row.version]));
  return tags.map((tag) => `${tag}.${versions.get(tag) ?? 0}`).join("-");
}

export async function bump(db, kind) {
  const tags = tagsForKind(kind);
  await db
    .prepare(`UPDATE cache_versions SET version = version + 1 WHERE tag IN (${placeholders(tags)})`)
    .bind(...tags)
    .run();
}

// Everything lives a day at most; a handler can shorten it with the
// `X-Edge-Ttl` header (a status that expires sooner, Steam now-playing).
export const EDGE_TTL = 86_400;
