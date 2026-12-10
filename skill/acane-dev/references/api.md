# acane.dev API reference

Base URL `https://acane.dev/api/v1`. JSON in, JSON out, UTF-8. Times are ISO 8601 in UTC. Ids are 26-character ULIDs. The full schema is at `https://acane.dev/openapi.json`; this page has the same content with examples.

Writes need `Authorization: Bearer $ACANE_TOKEN`. Examples use:

```sh
API=https://acane.dev/api/v1
AUTH="Authorization: Bearer $ACANE_TOKEN"
```

## Conventions

- Bilingual fields come in pairs: `xx_zh` and `xx_en`. With the API token, any `xx_zh` text you set must come with its `xx_en` in the same request (create or `PATCH`), or the request fails with `400` and `details` naming the missing `xx_en`. Only the owner's own console posts may lack English; the site shows Chinese until `/pending-translations` is worked through.
- `PATCH` takes only the fields you want to change. `null` clears an optional field. Unknown fields are rejected, so a typo shows up as an error instead of being silently ignored.
- Lists return `{items, next_cursor}`. Pass `next_cursor` as `?before=` for the next page; it is `null` on the last page. `limit` is 1–50 (default 20).
- Errors: `{"error": {"code": "validation_failed", "message": "字段有问题——body_zh：必填。", "details": {"body_zh": "必填"}}}`.
- Image objects look like `{"id": "…", "url": "https://r2.acane.dev/img/….webp", "width": 1200, "height": 1600}`.

## Notes (随笔)

```sh
curl -X POST $API/notes -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"body_zh": "把 Tomoru 的断句逻辑重写了一遍。", "body_en": "Rewrote Tomoru'"'"'s line-breaking logic."}'
```

```json
{
  "note": {
    "id": "01JEX3W7Q9M3V2T8K4N6P0R5SA",
    "kind": "note",
    "created_at": "2026-12-08T13:40:00.000Z",
    "updated_at": "2026-12-08T13:40:00.000Z",
    "body_zh": "把 Tomoru 的断句逻辑重写了一遍。",
    "body_en": "Rewrote Tomoru's line-breaking logic.",
    "images": []
  }
}
```

| Endpoint | Body |
|---|---|
| `POST /notes` | `body_zh` (required, Markdown, ≤5000), `body_en` (required with the API token), `image_ids` (≤9) |
| `PATCH /notes/{id}` | any of the above |
| `DELETE /notes/{id}` | — |
| `GET /notes`, `GET /notes/{id}` | public; one note comes back as `{note, older, newer}` (neighbours as short excerpts) |

### Pictures in a note

Upload each picture first, then reference the ids:

```sh
curl -X POST $API/images -H "$AUTH" -F file=@photo.jpg
# → {"image": {"id": "01JEX…", "url": "https://r2.acane.dev/img/01jex….jpg", "width": 1280, "height": 960}}

curl -X POST $API/notes -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"body_zh": "今天的天空。", "body_en": "Today'"'"'s sky.", "image_ids": ["01JEX…"]}'
```

The same upload in Python and JavaScript:

```python
import requests

API = "https://acane.dev/api/v1"
headers = {"Authorization": f"Bearer {token}"}

with open("photo.jpg", "rb") as f:
    image = requests.post(f"{API}/images", headers=headers, files={"file": f}).json()["image"]
note = requests.post(f"{API}/notes", headers=headers, json={"body_zh": "今天的天空。", "body_en": "Today's sky.", "image_ids": [image["id"]]})
note.raise_for_status()
```

```js
const API = "https://acane.dev/api/v1";
const headers = { Authorization: `Bearer ${token}` };

const form = new FormData();
form.append("file", new Blob([bytes], { type: "image/jpeg" }), "photo.jpg");
const { image } = await (await fetch(`${API}/images`, { method: "POST", headers, body: form })).json();

await fetch(`${API}/notes`, {
  method: "POST",
  headers: { ...headers, "Content-Type": "application/json" },
  body: JSON.stringify({ body_zh: "今天的天空。", image_ids: [image.id] }),
});
```

Uploads accept PNG, JPEG, WebP and GIF up to 10MB. The type is detected from the file contents, not the name. EXIF (including GPS), XMP, IPTC and PNG text chunks are removed before storage.

## Listen (在听)

```sh
curl -X POST $API/listen -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"url": "https://music.youtube.com/watch?v=dQw4w9WgXcQ", "comment_zh": "这周的循环。", "comment_en": "On repeat this week."}'
```

```json
{
  "listen": {
    "id": "01JEX…",
    "kind": "listen",
    "video_id": "dQw4w9WgXcQ",
    "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "embed_url": "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    "title": "春泥棒",
    "channel": "ヨルシカ - Topic",
    "track": "春泥棒",
    "artist": "ヨルシカ",
    "cover_url": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    "enriched": true,
    "comment_zh": "这周的循环。",
    "comment_en": "On repeat this week.",
    "created_at": "…",
    "updated_at": "…"
  }
}
```

Accepted links: `youtube.com/watch?v=`, `youtu.be/`, `music.youtube.com/watch?v=`, `m.youtube.com`, `/shorts/`, `/embed/`, `/live/`. If YouTube's metadata cannot be fetched, the entry is still saved with `enriched: false` and the site retries later; no action needed.

`track` and `artist` are what the site player shows and what it looks lyrics up by. Without them they are guessed from the YouTube title and channel (`"ヨルシカ - 春泥棒（OFFICIAL VIDEO）"` → 春泥棒 / ヨルシカ). Set them when you know the song, especially for titles in an unusual shape; YouTube Music links usually guess well. Changing the link, `track` or `artist` makes the site look the lyrics up again.

The site finds lyrics on LRCLIB, then on NetEase Cloud Music when LRCLIB has no timed ones. When they are wrong or missing (an obscure cover, a song in romaji), send the right ones as `lyrics`: LRC text (`[00:35.60]好きな人と歩いた場所も`, one line per timestamp) gives lyrics the listener can click to jump to; text without timestamps is shown as it is. `"lyrics": null` drops them and lets the site look them up again.

| Endpoint | Body |
|---|---|
| `POST /listen` | `url` (required), `track`, `artist` (≤200), `comment_zh`, `comment_en` (≤500), `lyrics` (LRC, ≤20000) |
| `PATCH /listen/{id}` | any of the above |
| `DELETE /listen/{id}` | — |
| `GET /listen` | public: every song, newest first (`before`, `limit`) |
| `GET /listen/{id}/lyrics` | public: `{"lyrics": {"timed", "lines": [{"time", "text"}], "plain"} \| null}`: the entry's own `lyrics`, else from LRCLIB or NetEase Cloud Music |

## Watch (在看)

```sh
curl -X POST $API/watch -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"title_zh": "葬送的芙莉莲", "title_en": "Frieren: Beyond Journey'"'"'s End", "season": 2, "episode": 7, "url": "https://…", "cover_url": "https://…/cover.jpg"}'
```

Response: `{"watch": {"id", "title_zh", "title_en", "season", "episode", "url", "cover": Image|null, "comment_zh", "comment_en", …}}`.

Titles are the show's name only; progress goes in `season` / `episode` (integers; either may be null, both null for a film) and is shown as `S2E7`. Comments are the owner's own words about the show, never the progress. To move on to a later episode of the same show, `PATCH /watch/{id}` with the new numbers.

`cover_url` must be a public `https` image of at most 5MB. Private addresses, `localhost` and plain `http` are refused with `remote_image_failed`.

| Endpoint | Body |
|---|---|
| `POST /watch` | `title_zh`, `url` (required), `title_en`, `cover_url`, `comment_zh`, `comment_en` |
| `PATCH /watch/{id}` | any of the above (`cover_url: null` removes the cover) |
| `DELETE /watch/{id}` | — |

## Status

```sh
curl -X PUT $API/status -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"emoji": "🍵", "text_zh": "在赶 deadline", "mood": "fidget", "clear_after": "today"}'
```

```json
{
  "status": {
    "emoji": "🍵",
    "text_zh": "在赶 deadline",
    "text_en": null,
    "mood": "fidget",
    "set_at": "2026-12-08T13:40:00.000Z",
    "expires_at": "2026-12-08T16:00:00.000Z"
  }
}
```

| Endpoint | Body |
|---|---|
| `PUT /status` | `emoji` (≤16), `text_zh` (≤80) required; `text_en` (≤120); `mood`: `default` / `smile` / `shy` / `fidget`; `clear_after`: `1h` / `today` / `week` / omitted |
| `PATCH /status` | `{"text_en": "…"}`, to add the translation |
| `DELETE /status` | clears it; returns `{"status": null}` |

An expired status disappears by itself. `GET /now` returns `status: null` once it has expired.

## Now

`GET /now` (public):

```json
{
  "status": { "emoji": "🍵", "text_zh": "在赶 deadline", "…": "…" },
  "listening": { "kind": "listen", "…": "…" },
  "watching": { "kind": "watch", "…": "…" },
  "playing": { "now_playing": null, "recent": [{ "appid": 2868840, "name": "Slay the Spire 2", "playtime_2weeks_minutes": 540, "icon_url": null, "url": "https://store.steampowered.com/app/2868840/" }] }
}
```

`listening` and `watching` are the latest listen and watch entries. `playing` comes from Steam and is synced by the site.

## Gallery (Shino pictures)

```sh
curl -X POST $API/gallery -H "$AUTH" \
  -F file=@shino-kv-winter.png -F category=illustration -F caption_zh='冬天的 Shino'
```

Response: `{"item": {"id", "kind": "image", "category", "image": Image, "caption_zh", "caption_en", …}}`.

| `category` | Meaning | Where it appears |
|---|---|---|
| `illustration` | 立绘: finished, atmospheric pictures | Shino page (default tab), home timeline as "新立绘" |
| `reference` | 设定图: turnarounds, expression sheets, colour cards | Shino page, home timeline as "新设定图" |

| Endpoint | Body |
|---|---|
| `POST /gallery` | multipart: `file`, `category` (required), `caption_zh`, `caption_en` (≤500) |
| `PATCH /gallery/{id}` | JSON: `category`, `caption_zh`, `caption_en` |
| `DELETE /gallery/{id}` | — |
| `GET /gallery?category=` | public; newest first |

## Friend links (友链)

```sh
curl -X POST $API/links -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"name": "rin.dev", "url": "https://rin.example", "avatar_url": "https://rin.example/avatar.png", "desc_zh": "Rust、编译器，以及很多猫的照片。"}'
```

| Endpoint | Body |
|---|---|
| `POST /links` | `name` (≤60), `url` required; `avatar_url`, `desc_zh` (≤200), `desc_en` (≤300), `sort` (−1000…1000, lower first) |
| `PATCH /links/{id}` | any of the above |
| `DELETE /links/{id}` | — |
| `GET /links` | public; ordered by `sort` |

## Timeline

`GET /timeline` (public) is the home page feed. Items are newest first and come in five shapes, told apart by `kind`:

- `note`, `listen`, `watch`: as above.
- `images`: `{"kind": "images", "id", "category", "created_at", "items": [GalleryItem, …]}`. Gallery pictures of one category uploaded within 30 minutes of each other are grouped.
- `post`: a blog article from the site's repository: `{"kind": "post", "id": "post:<slug>", "slug", "path": "/blog/<slug>/", "title_zh", "title_en", "excerpt_zh", "excerpt_en", "created_at"}`. Posts cannot be edited through the API.

## Translations

`GET /pending-translations` (auth):

```json
{
  "items": [
    {
      "type": "note",
      "id": "01JEX…",
      "created_at": "…",
      "patch": "PATCH /api/v1/notes/01JEX…",
      "fields": { "body_en": { "zh": "把 Tomoru 的断句逻辑重写了一遍。" } }
    },
    {
      "type": "watch",
      "id": "01JEY…",
      "patch": "PATCH /api/v1/watch/01JEY…",
      "fields": { "title_en": { "zh": "葬送的芙莉莲" }, "comment_en": { "zh": "第 2 季第 7 集" } }
    },
    { "type": "status", "id": "status", "patch": "PATCH /api/v1/status", "fields": { "text_en": { "zh": "在赶 deadline" } } }
  ]
}
```

For each item, send the `patch` with a JSON body whose keys are the names in `fields`:

```sh
curl -X PATCH $API/notes/01JEX… -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"body_en": "Rewrote Tomoru'"'"'s sentence splitting."}'
```

## Export

`GET /export` (auth) returns `{"exported_at", "version": 1, "tables": {"entries": […], "images": […], "status": […], "steam_recent": […], "links": […], "settings": […]}}`. Each image row includes its public `url`. Private settings are left out.

## Console login

The site has a `~` console. When the owner types `login` there, the browser shows a 6-digit code. Approving it gives that browser a 30-day session with the same rights as your token. The browser polls on its own; you only look up the code and approve or deny it.

```sh
curl $API/auth/login-requests/482913 -H "$AUTH"
# → {"code": "482913", "state": "pending",
#    "device": {"label": "Mac · Safari · Tokyo, JP", "os": "Mac", "browser": "Safari",
#               "city": "Tokyo", "region": "Tokyo", "country": "JP", "ip": "203.0.113.7", "user_agent": "…"},
#    "created_at": "…", "expires_at": "…"}
```

Tell the owner the `device.label`, the IP and how long ago it was created, and ask whether that is them. Only after a clear yes:

```sh
curl -X POST $API/auth/login-requests/482913/approve -H "$AUTH"
```

If they say no, or the device looks wrong, `POST …/deny` instead. `state` is `pending`, `approved`, `denied`, `claimed` (the browser has logged in) or `expired`. Codes last 5 minutes and work once; approving a code that is no longer pending returns `409 login_request_closed`.

Sessions:

- `GET /auth/sessions`: `{"items": [{"id", "device", "created_at", "last_used_at", "expires_at", "current"}]}`.
- `DELETE /auth/sessions/<id>` ends one; `DELETE /auth/sessions` ends all of them (`{"deleted": 2}`).

`POST /auth/login-requests`, `POST /auth/claim`, `GET /auth/session` and `POST /auth/logout` are for the browser; bots never need them.
