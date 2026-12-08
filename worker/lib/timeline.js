import { compareDesc, encodeCursor, isBefore } from "./cursor.js";

export const IMAGE_GROUP_WINDOW_MS = 30 * 60_000;
const SITE_UTC_OFFSET = "+08:00";

// Blog posts come from the repo (build-time index); they join D1 entries on
// the timeline at local midnight of their publish date.
export function postItems(posts) {
  return posts.map((post) => ({
    id: `post:${post.slug}`,
    kind: "post",
    created_at: Date.parse(`${post.date}T00:00:00${SITE_UTC_OFFSET}`),
    post,
  }));
}

// Consecutive images of one category uploaded within 30 minutes of each
// other collapse into a single timeline item.
export function groupImages(items) {
  const out = [];
  for (const item of items) {
    const last = out.at(-1);
    if (
      item.kind === "image" &&
      last?.kind === "images" &&
      last.category === item.category &&
      last.members.at(-1).created_at - item.created_at <= IMAGE_GROUP_WINDOW_MS
    ) {
      last.members.push(item);
      continue;
    }
    if (item.kind === "image") out.push({ kind: "images", id: item.id, category: item.category, created_at: item.created_at, members: [item] });
    else out.push(item);
  }
  return out;
}

const oldestOf = (item) => (item.kind === "images" ? item.members.at(-1) : item);

// Builds one page. `rows` are D1 entries already filtered by the cursor,
// newest first, fetched with `fetched` = the LIMIT used. If D1 returned a
// full batch, rows beyond it may exist, so a trailing image group could be
// cut in half; it is pushed to the next page instead (unless it is the only
// item).
export function assemblePage({ rows, fetched, posts, cursor, limit }) {
  const rowsExhausted = rows.length < fetched;
  // With unfetched rows left, posts older than the last fetched row must wait:
  // rows between the two would otherwise be skipped.
  const floor = rowsExhausted ? null : { createdAt: rows.at(-1).created_at, id: rows.at(-1).id };
  const eligible = postItems(posts).filter((item) => isBefore(item, cursor) && !(floor && isBefore(item, floor)));
  const merged = [...rows, ...eligible].sort(compareDesc);
  const grouped = groupImages(merged);

  let items = grouped.slice(0, limit);
  const consumedAll = items.length === grouped.length;
  if (consumedAll && !rowsExhausted && items.length > 1 && items.at(-1).kind === "images") items = items.slice(0, -1);

  const more = items.length < grouped.length || !rowsExhausted;
  const tail = items.at(-1);
  const next = more && tail ? encodeCursor(oldestOf(tail).created_at, oldestOf(tail).id) : null;
  return { items, next };
}
