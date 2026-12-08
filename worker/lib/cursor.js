import { badRequest } from "./http.js";

// Timeline cursors are the (created_at, id) of the last item on a page.
// Items sort newest first, ties broken by id, so the next page is every
// item strictly "before" that pair.
export function encodeCursor(createdAt, id) {
  return `${createdAt}.${id}`;
}

export function decodeCursor(value) {
  if (value == null || value === "") return null;
  const match = /^(\d{1,15})\.([0-9A-Za-z:_-]{1,120})$/.exec(value);
  if (!match) throw badRequest("before 参数无效。");
  return { createdAt: Number(match[1]), id: match[2] };
}

export function isBefore(item, cursor) {
  if (!cursor) return true;
  return item.created_at < cursor.createdAt || (item.created_at === cursor.createdAt && item.id < cursor.id);
}

export function compareDesc(a, b) {
  return b.created_at - a.created_at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}

export function parseLimit(value, fallback = 20, max = 50) {
  if (value == null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) throw badRequest(`limit 需要是 1 到 ${max} 的整数。`);
  return n;
}
