import { badRequest } from "./http.js";
import { ULID_PATTERN } from "./ulid.js";

export const BODY_MAX = 5000;

// Field rules. `required` fields must be present on create; with
// `{partial: true}` (PATCH) every field is optional. Optional fields accept
// null, which clears them. Unknown keys are rejected so typos surface early.
export const text = (max = BODY_MAX, opts = {}) => ({ kind: "text", max, ...opts });
export const url = (opts = {}) => ({ kind: "url", ...opts });
export const oneOf = (values, opts = {}) => ({ kind: "enum", values, ...opts });
export const idList = (max = 9, opts = {}) => ({ kind: "ids", max, ...opts });
export const id = (opts = {}) => ({ kind: "id", ...opts });
export const int = (min, max, opts = {}) => ({ kind: "int", min, max, ...opts });

export function validate(body, schema, { partial = false } = {}) {
  const errors = {};
  const out = {};

  for (const key of Object.keys(body)) {
    if (!(key in schema)) errors[key] = "不支持这个字段";
  }

  for (const [key, rule] of Object.entries(schema)) {
    const present = Object.hasOwn(body, key);
    const value = body[key];
    if (!present || value === undefined) {
      if (rule.required && !partial) errors[key] = "必填";
      continue;
    }
    if (value === null) {
      if (rule.required) errors[key] = "不能为空";
      else out[key] = null;
      continue;
    }
    const problem = check(rule, value);
    if (problem) errors[key] = problem;
    else out[key] = normalize(rule, value);
  }

  if (Object.keys(errors).length) {
    const summary = Object.entries(errors)
      .map(([key, why]) => `${key}：${why}`)
      .join("；");
    throw badRequest(`字段有问题——${summary}。`, errors);
  }
  if (partial && Object.keys(out).length === 0) throw badRequest("没有要修改的字段。");
  return out;
}

// The bot must send English with Chinese: in a request made with the API
// token, every `…_zh` text it sets needs its `…_en` in the same request, so
// the English page never lags behind. The console (the owner typing in a
// browser, which cannot translate) is exempt; that English is filled in
// later from /pending-translations.
export function requireEnglish(caller, input) {
  if (caller?.kind !== "token") return;
  const errors = {};
  for (const [key, value] of Object.entries(input)) {
    if (!key.endsWith("_zh") || typeof value !== "string" || value === "") continue;
    const en = `${key.slice(0, -3)}_en`;
    if (typeof input[en] !== "string" || input[en] === "") errors[en] = `和 ${key} 一起给出英文翻译`;
  }
  if (Object.keys(errors).length) {
    throw badRequest(`缺少英文：${Object.keys(errors).join("、")}。中文和对应的英文要在同一个请求里一起发。`, errors);
  }
}

function check(rule, value) {
  switch (rule.kind) {
    case "text":
      if (typeof value !== "string") return "需要是字符串";
      if (rule.required && value.trim() === "") return "不能为空";
      if ([...value].length > rule.max) return `不能超过 ${rule.max} 字`;
      return null;
    case "url":
      return checkUrl(value);
    case "enum":
      return rule.values.includes(value) ? null : `只能是 ${rule.values.join(" / ")}`;
    case "ids":
      if (!Array.isArray(value)) return "需要是 id 数组";
      if (value.length > rule.max) return `最多 ${rule.max} 个`;
      if (!value.every((item) => typeof item === "string" && ULID_PATTERN.test(item))) return "包含无效的 id";
      if (new Set(value).size !== value.length) return "有重复的 id";
      return null;
    case "id":
      return typeof value === "string" && ULID_PATTERN.test(value) ? null : "不是有效的 id";
    case "int":
      if (!Number.isInteger(value)) return "需要是整数";
      return value < rule.min || value > rule.max ? `需要在 ${rule.min} 到 ${rule.max} 之间` : null;
    default:
      throw new Error(`Unknown rule kind: ${rule.kind}`);
  }
}

function checkUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return "需要是网址";
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return "不是合法的网址";
  }
  if (parsed.protocol !== "https:") return "只接受 https 网址";
  return null;
}

function normalize(rule, value) {
  if (rule.kind === "text") return value.trim();
  return value;
}
