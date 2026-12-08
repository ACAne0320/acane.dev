// Accepts the links people actually share: youtube.com/watch, youtu.be,
// music.youtube.com, m.youtube.com, /shorts/, /embed/, /live/.
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

export function parseYouTubeUrl(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();

  let id = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1];
  } else if (HOSTS.has(host)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const [, section, candidate] = url.pathname.split("/");
      if (["shorts", "embed", "live", "v"].includes(section)) id = candidate;
    }
  }
  if (!id || !VIDEO_ID.test(id)) return null;
  return { videoId: id, canonicalUrl: `https://www.youtube.com/watch?v=${id}` };
}

export const embedUrl = (videoId) => `https://www.youtube-nocookie.com/embed/${videoId}`;
export const thumbnailUrl = (videoId) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

// oEmbed fills in title / channel / cover. Failure is not fatal: the entry is
// saved with `enriched: false` and retried later.
export async function fetchOEmbed(videoId, fetchImpl = fetch) {
  const target = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
  const response = await fetchImpl(target, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`oEmbed ${response.status}`);
  const data = await response.json();
  return {
    title: typeof data.title === "string" ? data.title.slice(0, 300) : null,
    channel: typeof data.author_name === "string" ? data.author_name.slice(0, 200) : null,
    cover: typeof data.thumbnail_url === "string" && data.thumbnail_url.startsWith("https://") ? data.thumbnail_url : thumbnailUrl(videoId),
  };
}
