// Resized copies of uploaded pictures, made by Cloudflare Images at the edge
// (/cdn-cgi/image/, enabled for the acane.dev zone). Only pictures in the public
// R2 bucket (MEDIA_ORIGIN in wrangler.jsonc) are resized; anything else, such as
// the local preview's /api/dev-media/ or the site's own files, is used as is.
// If the monthly transformation quota runs out, onerror=redirect falls back to
// the original.
export const MEDIA_ORIGIN = "https://r2.acane.dev/";

export function resized(url, width) {
  if (!url?.startsWith(MEDIA_ORIGIN)) return url;
  return `/cdn-cgi/image/width=${width},fit=scale-down,format=auto,onerror=redirect/${url}`;
}

// src and srcSet for an <img> shown about `width` CSS pixels wide.
export function sized(url, width) {
  const src = resized(url, width);
  if (src === url) return { src };
  return { src, srcSet: `${src} 1x, ${resized(url, width * 2)} 2x` };
}
