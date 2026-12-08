// Steam for the Now block's "在玩" row (spec §2.2). Recently played games
// (last two weeks) sync once a day from the cron; "playing right now" is
// asked on demand and cached for five minutes. Both need a public Steam
// profile with public game details. Without STEAM_API_KEY / STEAM_ID the
// row simply stays empty. Never log request URLs: they carry the key.
import { bump } from "../lib/cachetags.js";

const API = "https://api.steampowered.com";
export const NOW_PLAYING_TTL = 300;

export const steamConfigured = (env) => Boolean(env.STEAM_API_KEY && env.STEAM_ID);

async function steamGet(env, path, params) {
  const url = new URL(`${API}${path}`);
  url.search = new URLSearchParams({ key: env.STEAM_API_KEY, format: "json", ...params });
  const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`Steam ${path} answered ${response.status}`);
  return response.json();
}

const iconUrl = (appid, hash) =>
  hash ? `https://media.steampowered.com/steamcommunity/public/images/apps/${appid}/${hash}.jpg` : null;

// Replaces steam_recent. A private profile answers without total_count; then
// the last synced list stays, as on any other error.
export async function syncSteam(env, now = Date.now()) {
  if (!steamConfigured(env)) return false;
  const { response } = await steamGet(env, "/IPlayerService/GetRecentlyPlayedGames/v1/", {
    steamid: env.STEAM_ID,
    count: "10",
  });
  if (response?.total_count === undefined) throw new Error("Steam recent games are not public");
  const games = response.games ?? [];
  await env.DB.batch([
    env.DB.prepare("DELETE FROM steam_recent"),
    ...games.map((game) =>
      env.DB.prepare(
        "INSERT INTO steam_recent (appid, name, playtime_2weeks, playtime_forever, icon_url, synced_at) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(
        game.appid,
        game.name ?? `App ${game.appid}`,
        game.playtime_2weeks ?? 0,
        game.playtime_forever ?? 0,
        iconUrl(game.appid, game.img_icon_url),
        now,
      ),
    ),
  ]);
  await bump(env.DB, "steam");
  return true;
}

// { appid, name, url } while a game is running, else null. Cached per data
// center for five minutes, including "not playing"; errors read as null.
export async function nowPlaying(env) {
  if (!steamConfigured(env)) return null;
  const cache = globalThis.caches?.default;
  const key = `https://steam.cache.internal/now-playing/${env.STEAM_ID}`;
  const hit = await cache?.match(key);
  if (hit) return hit.json();

  let playing = null;
  let ttl = NOW_PLAYING_TTL;
  try {
    const { response } = await steamGet(env, "/ISteamUser/GetPlayerSummaries/v2/", { steamids: env.STEAM_ID });
    const player = response?.players?.[0];
    if (player?.gameid) {
      playing = {
        appid: Number(player.gameid),
        name: player.gameextrainfo ?? `App ${player.gameid}`,
        url: `https://store.steampowered.com/app/${player.gameid}/`,
      };
    }
  } catch (error) {
    console.error("steam now playing failed", error.message);
    ttl = 60;
  }
  await cache?.put(
    key,
    new Response(JSON.stringify(playing), { headers: { "Cache-Control": `public, s-maxage=${ttl}` } }),
  );
  return playing;
}
