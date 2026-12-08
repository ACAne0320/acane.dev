// Cloudflare Worker entry. Static pages, JS, CSS, fonts, the skill and
// openapi.json are served from assets without reaching this code; only the
// paths listed in `assets.run_worker_first` (wrangler.jsonc) come here: the
// API, and the pages rendered from D1. Images are served straight from the
// public R2 bucket (MEDIA_ORIGIN).
import { handleApi } from "./api/router.js";
import { dailyMaintenance } from "./api/misc.js";
import { handlePage } from "./pages.js";

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    // Local development only (LOCAL_MEDIA=1 in .dev.vars): serve uploads
    // from the local R2 bucket, since r2.acane.dev knows nothing of them.
    if (env.LOCAL_MEDIA === "1" && pathname.startsWith("/api/dev-media/")) {
      const object = await env.MEDIA.get(decodeURIComponent(pathname.slice("/api/dev-media/".length)));
      if (!object) return new Response("not found", { status: 404 });
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      return new Response(object.body, { headers });
    }
    // Local development only: there is no image resizing, so resized URLs
    // (src/site/media.js) get the original picture. Remote ones are fetched
    // rather than redirected to, since wrangler dev rewrites acane.dev in
    // redirect locations to localhost.
    if (env.LOCAL_MEDIA === "1" && pathname.startsWith("/cdn-cgi/image/")) {
      const source = pathname.slice("/cdn-cgi/image/".length).replace(/^[^/]*\//, "").replace(/^https:\/+/, "https://");
      if (source.startsWith("https://")) return fetch(source);
      return Response.redirect(new URL(`/${source}`, request.url).href, 302);
    }
    if (pathname.startsWith("/api/")) {
      const response = await handleApi(request, env, ctx);
      response.headers.set("X-Content-Type-Options", "nosniff");
      return response;
    }
    return handlePage(request, env, ctx);
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(dailyMaintenance(env));
  },
};
