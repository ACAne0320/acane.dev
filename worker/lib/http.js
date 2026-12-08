// Errors are always `{error: {code, message}}`. Messages are written so a bot
// can relay them to the owner verbatim.
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new ApiError(400, "validation_failed", message, details);
export const notFound = (what = "内容") => new ApiError(404, "not_found", `找不到这条${what}。`);

export function json(data, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function errorResponse(error) {
  if (error instanceof ApiError) {
    const body = { error: { code: error.code, message: error.message } };
    if (error.details) body.error.details = error.details;
    return json(body, { status: error.status });
  }
  console.error(error);
  return json({ error: { code: "internal", message: "站点内部出错了，稍后再试。" } }, { status: 500 });
}

const JSON_LIMIT = 64 * 1024;

export async function readJson(request) {
  const type = request.headers.get("Content-Type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw new ApiError(415, "unsupported_media_type", "请求体需要是 JSON（Content-Type: application/json）。");
  }
  const text = await request.text();
  if (text.length > JSON_LIMIT) throw new ApiError(413, "payload_too_large", "请求体太大了。");
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("not an object");
    return value;
  } catch {
    throw badRequest("请求体不是合法的 JSON 对象。");
  }
}

export const iso = (ms) => (ms == null ? null : new Date(ms).toISOString());
