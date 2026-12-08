// Security headers for pages the Worker renders. Static pages get the same
// ones from public/_headers; worker/lib/headers.test.js keeps them equal.
// script-src / frame-src allow the YouTube player (src/site/player.js); the
// cloudflareinsights hosts are Cloudflare Web Analytics, injected at the edge.
export const PAGE_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' https://www.youtube.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
};
