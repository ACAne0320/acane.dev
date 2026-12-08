// Console login (spec §5.1): a 6-digit code shown in the browser, approved
// by the owner's bot with the API token, then claimed by the same browser
// with a secret only it holds. Pure helpers; the handlers are in
// worker/api/auth.js.

export const LOGIN_TTL_MS = 5 * 60_000;

export function newCode() {
  const [value] = crypto.getRandomValues(new Uint32Array(1));
  return String(value % 1_000_000).padStart(6, "0");
}

// 32 random bytes, base64url. Used for the claim secret and the session
// cookie; only their SHA-256 is stored.
export function randomSecret(bytes = 32) {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function osOf(ua) {
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (/Macintosh|Mac OS X/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  if (/Linux/.test(ua)) return "Linux";
  return null;
}

function browserOf(ua) {
  if (/Edg(?:e|A|iOS)?\//.test(ua)) return "Edge";
  if (/OPR\//.test(ua)) return "Opera";
  if (/Firefox\/|FxiOS\//.test(ua)) return "Firefox";
  if (/Chrome\/|CriOS\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return null;
}

// What the owner sees before approving: "Mac · Safari", place and IP.
export function describeDevice(request) {
  const ua = (request.headers.get("User-Agent") ?? "").slice(0, 300);
  const cf = request.cf ?? {};
  return {
    os: osOf(ua),
    browser: browserOf(ua),
    city: cf.city ?? null,
    region: cf.region ?? null,
    country: cf.country ?? null,
    ip: request.headers.get("CF-Connecting-IP") ?? null,
    user_agent: ua,
  };
}

export function deviceLabel(device = {}) {
  const what = [device.os, device.browser].filter(Boolean).join(" · ") || "未知设备";
  const where = [device.city, device.country].filter(Boolean).join(", ");
  return where ? `${what} · ${where}` : what;
}

// pending → approved → claimed, or pending → denied. A request past its
// expiry that was never claimed reads as expired; so does a claimed one,
// because a code works once.
export function loginState(row, now = Date.now()) {
  if (!row || row.state === "claimed") return "expired";
  if (row.state === "denied") return "denied";
  if (row.expires_at <= now) return "expired";
  return row.state;
}
