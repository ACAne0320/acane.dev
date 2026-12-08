import { ApiError } from "./http.js";

// Two ways in, both with full write access (spec §4.1):
// - `Authorization: Bearer <API_TOKEN>` for bots;
// - the console session cookie. Cookie-authenticated writes must also carry
//   `X-Acane-Console: 1` and a same-origin `Origin`, which a cross-site form
//   or fetch cannot forge.
export const SESSION_COOKIE = "__Host-acane_session";
export const SESSION_TTL_MS = 30 * 24 * 3600_000;

const encoder = new TextEncoder();

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", typeof value === "string" ? encoder.encode(value) : value);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compares fixed-length digests so timing does not depend on how much of
// the token matched.
export async function tokenMatches(presented, expected) {
  if (!presented || !expected) return false;
  const [a, b] = await Promise.all([sha256Hex(presented), sha256Hex(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function readCookie(request, name) {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

export function bearerToken(request) {
  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get("Authorization") ?? "");
  return match ? match[1] : null;
}

const UNAUTHORIZED = () => new ApiError(401, "unauthorized", "需要登录或有效的 API token。");

// Resolves the caller, or throws. `lookupSession(hash)` returns the session
// row (or null) so this module stays free of SQL.
export async function authenticate(request, env, lookupSession) {
  const token = bearerToken(request);
  if (token) {
    if (await tokenMatches(token, env.API_TOKEN)) return { kind: "token" };
    throw UNAUTHORIZED();
  }

  const cookie = readCookie(request, SESSION_COOKIE);
  if (!cookie) throw UNAUTHORIZED();
  const id = await sha256Hex(cookie);
  const session = await lookupSession(id);
  if (!session || session.created_at + SESSION_TTL_MS < Date.now()) throw UNAUTHORIZED();

  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("Origin");
    if (request.headers.get("X-Acane-Console") !== "1" || origin !== new URL(request.url).origin) {
      throw new ApiError(403, "forbidden", "这个请求没有通过来源校验。");
    }
  }
  return { kind: "session", id };
}
