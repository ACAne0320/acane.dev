// Guards for "download this URL into R2" (watch covers, link avatars).
// Only https, no IP literals in private or reserved ranges, no local names.
// Workers egress from Cloudflare's edge, which cannot reach the owner's LAN,
// so this is defence in depth rather than the only barrier.

export function isPublicHttpsUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  return isPublicHost(url.hostname);
}

export function isPublicHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return false;
  if (host.startsWith("[")) return isPublicIPv6(host.slice(1, -1));
  if (/^[\d.]+$/.test(host)) return isPublicIPv4(host);
  if (!host.includes(".")) return false;
  if (host === "localhost" || /\.(localhost|local|internal|lan|home|corp|intranet|arpa)$/.test(host)) return false;
  return true;
}

function parseIPv4(text) {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.every((n) => n >= 0 && n <= 255) ? nums : null;
}

export function isPublicIPv4(text) {
  const ip = parseIPv4(text);
  if (!ip) return false;
  const [a, b, c] = ip;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

export function isPublicIPv6(text) {
  const host = text.toLowerCase();
  if (host === "::" || host === "::1") return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(host);
  if (mapped) return isPublicIPv4(mapped[1]);
  if (/^::ffff:/.test(host)) return false;
  const first = parseInt(host.split(":")[0] || "0", 16);
  if ((first & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return false; // fe80::/10 link local
  if ((first & 0xff00) === 0xff00) return false; // multicast
  if (host.startsWith("2001:db8") || host.startsWith("64:ff9b")) return false;
  return true;
}

// Fetches a remote file with redirects checked hop by hop and a hard size cap.
export async function fetchPublic(input, { maxBytes, maxRedirects = 3, fetchImpl = fetch } = {}) {
  let target = input;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isPublicHttpsUrl(target)) throw new Error("blocked_url");
    const response = await fetchImpl(target, { redirect: "manual", headers: { "User-Agent": "acane.dev fetcher" } });
    if (response.status >= 300 && response.status < 400 && response.headers.get("Location")) {
      target = new URL(response.headers.get("Location"), target).href;
      continue;
    }
    if (!response.ok) throw new Error(`upstream_${response.status}`);
    const declared = Number(response.headers.get("Content-Length") ?? 0);
    if (declared > maxBytes) throw new Error("too_large");
    return readCapped(response.body, maxBytes);
  }
  throw new Error("too_many_redirects");
}

async function readCapped(stream, maxBytes) {
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("too_large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}
