// Status expiry is computed at write time and checked at read time, so no
// cron job is needed to clear it.
const HOUR = 3600_000;
const SITE_UTC_OFFSET = 8 * HOUR; // "today" means the owner's day, Asia/Shanghai.

export const CLEAR_AFTER = ["1h", "today", "week"];
export const MOODS = ["default", "smile", "shy", "fidget"];

export function expiresAt(clearAfter, now = Date.now()) {
  switch (clearAfter) {
    case null:
    case undefined:
      return null;
    case "1h":
      return now + HOUR;
    case "today": {
      const local = now + SITE_UTC_OFFSET;
      const endOfLocalDay = Math.floor(local / (24 * HOUR) + 1) * 24 * HOUR;
      return endOfLocalDay - SITE_UTC_OFFSET;
    }
    case "week":
      return now + 7 * 24 * HOUR;
    default:
      throw new Error(`Unknown clear_after: ${clearAfter}`);
  }
}

export function isActive(row, now = Date.now()) {
  return Boolean(row) && (row.expires_at == null || row.expires_at > now);
}
