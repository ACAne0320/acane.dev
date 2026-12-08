import { authenticate, SESSION_COOKIE, SESSION_TTL_MS, sha256Hex } from "../lib/auth.js";
import { ApiError, badRequest, iso, json, readJson } from "../lib/http.js";
import { describeDevice, deviceLabel, LOGIN_TTL_MS, loginState, newCode, randomSecret } from "../lib/login.js";

const MAX_PENDING_PER_IP = 3;
const MAX_PENDING = 10;

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
};

const deviceView = (raw) => {
  const device = typeof raw === "string" ? parse(raw) : raw;
  return { label: deviceLabel(device), ...device };
};

function requestView(row, now = Date.now()) {
  return {
    code: row.code,
    state: row.state === "claimed" ? "claimed" : loginState(row, now),
    device: deviceView(row.device),
    created_at: iso(row.created_at),
    expires_at: iso(row.expires_at),
  };
}

const sessionCookie = (value, maxAge) =>
  `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
const CLEAR_COOKIE = sessionCookie("", 0);

// POST /auth/login-requests — public. The browser keeps `claim_secret`;
// the code on screen alone cannot claim the login.
export async function createLoginRequest(c) {
  const db = c.env.DB;
  const now = Date.now();
  const device = describeDevice(c.request);
  const counts = await db
    .prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(json_extract(device, '$.ip') IS ?1), 0) AS mine
       FROM login_requests WHERE state = 'pending' AND expires_at > ?2`,
    )
    .bind(device.ip, now)
    .first();
  if (counts.mine >= MAX_PENDING_PER_IP || counts.total >= MAX_PENDING) {
    throw new ApiError(429, "too_many_login_requests", "等待批准的登录码太多了，先用掉或等它们过期（5 分钟）。");
  }

  const secret = randomSecret();
  const claimHash = await sha256Hex(secret);
  const expiresAt = now + LOGIN_TTL_MS;
  // A code can be reused once its previous request has expired.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    const result = await db
      .prepare(
        `INSERT INTO login_requests (code, claim_hash, device, state, created_at, expires_at)
         VALUES (?1, ?2, ?3, 'pending', ?4, ?5)
         ON CONFLICT (code) DO UPDATE SET claim_hash = excluded.claim_hash, device = excluded.device,
           state = 'pending', created_at = excluded.created_at, expires_at = excluded.expires_at
         WHERE login_requests.expires_at <= ?4`,
      )
      .bind(code, claimHash, JSON.stringify(device), now, expiresAt)
      .run();
    if (result.meta.changes === 1) {
      return json({ code, claim_secret: secret, expires_at: iso(expiresAt) }, { status: 201 });
    }
  }
  throw new ApiError(503, "busy", "暂时生成不了登录码，稍后再试。");
}

async function loadRequest(c) {
  const row = await c.env.DB.prepare("SELECT * FROM login_requests WHERE code = ?").bind(c.params.code).first();
  if (!row) throw new ApiError(404, "not_found", "找不到这个登录码。");
  return row;
}

// GET /auth/login-requests/:code — what the bot tells the owner before
// approving: device, place, when.
export async function getLoginRequest(c) {
  return json(requestView(await loadRequest(c)));
}

async function decide(c, state) {
  const now = Date.now();
  const result = await c.env.DB.prepare(
    "UPDATE login_requests SET state = ?1 WHERE code = ?2 AND state = 'pending' AND expires_at > ?3",
  )
    .bind(state, c.params.code, now)
    .run();
  const row = await loadRequest(c);
  if (result.meta.changes !== 1) {
    throw new ApiError(409, "login_request_closed", "这个登录码已经过期或处理过了。");
  }
  return json(requestView(row, now));
}

export const approveLoginRequest = (c) => decide(c, "approved");
export const denyLoginRequest = (c) => decide(c, "denied");

// POST /auth/claim — public; the browser polls this every 2 seconds with
// its claim secret. On approval it gets the session cookie, once.
export async function claimLogin(c) {
  const body = await readJson(c.request);
  if (typeof body.claim_secret !== "string" || body.claim_secret.length < 20 || body.claim_secret.length > 100) {
    throw badRequest("缺少 claim_secret。", { claim_secret: "必填" });
  }
  const db = c.env.DB;
  const now = Date.now();
  const claimHash = await sha256Hex(body.claim_secret);
  const row = await db.prepare("SELECT * FROM login_requests WHERE claim_hash = ?").bind(claimHash).first();
  const state = loginState(row, now);
  if (state === "pending") return json({ state, expires_at: iso(row.expires_at) });
  if (state !== "approved") return json({ state });

  const claimed = await db
    .prepare(
      "UPDATE login_requests SET state = 'claimed' WHERE claim_hash = ? AND state = 'approved' AND expires_at > ?",
    )
    .bind(claimHash, now)
    .run();
  if (claimed.meta.changes !== 1) return json({ state: "expired" });

  const cookie = randomSecret();
  await db
    .prepare("INSERT INTO sessions (id, device, created_at, last_used_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256Hex(cookie), row.device, now, now)
    .run();
  return json(
    { state: "approved", device: deviceView(row.device) },
    { headers: { "Set-Cookie": sessionCookie(cookie, SESSION_TTL_MS / 1000) } },
  );
}

function sessionView(row, currentId) {
  return {
    id: row.id,
    device: deviceView(row.device),
    created_at: iso(row.created_at),
    last_used_at: iso(row.last_used_at),
    expires_at: iso(row.created_at + SESSION_TTL_MS),
    current: row.id === currentId,
  };
}

// GET /auth/session — public; tells the console whether this browser is
// logged in without counting as a failed authentication.
export async function currentSession(c) {
  const caller = await authenticate(c.request, c.env, c.lookupSession).catch(() => null);
  if (caller?.kind !== "session") return json({ session: null });
  const row = await c.lookupSession(caller.id);
  return json({ session: sessionView(row, caller.id) });
}

// GET /auth/sessions
export async function listSessions(c) {
  const { results } = await c.env.DB.prepare("SELECT * FROM sessions WHERE created_at > ? ORDER BY last_used_at DESC")
    .bind(Date.now() - SESSION_TTL_MS)
    .all();
  const currentId = c.caller.kind === "session" ? c.caller.id : null;
  return json({ items: results.map((row) => sessionView(row, currentId)) });
}

const isCurrent = (c, id) => c.caller.kind === "session" && c.caller.id === id;

// DELETE /auth/sessions/:id
export async function deleteSession(c) {
  const result = await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(c.params.id).run();
  if (result.meta.changes !== 1) throw new ApiError(404, "not_found", "找不到这个会话。");
  return json({ deleted: c.params.id }, isCurrent(c, c.params.id) ? { headers: { "Set-Cookie": CLEAR_COOKIE } } : {});
}

// DELETE /auth/sessions — every console session, this one included.
export async function deleteAllSessions(c) {
  const result = await c.env.DB.prepare("DELETE FROM sessions").run();
  const headers = c.caller.kind === "session" ? { "Set-Cookie": CLEAR_COOKIE } : {};
  return json({ deleted: result.meta.changes }, { headers });
}

// POST /auth/logout — ends the calling console session.
export async function logout(c) {
  if (c.caller.kind !== "session") throw badRequest("API token 没有会话可以退出。");
  await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(c.caller.id).run();
  return json({ deleted: c.caller.id }, { headers: { "Set-Cookie": CLEAR_COOKIE } });
}
