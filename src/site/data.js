// What each dynamic route needs from the API. The Worker calls these with an
// in-process API client while rendering; the browser calls them with fetch
// when navigating. `getJson(path)` resolves to `{ status, body }`.

export class PageError extends Error {
  constructor(status) {
    super(`page ${status}`);
    this.status = status;
  }
}

async function ok(getJson, path) {
  const { status, body } = await getJson(path);
  // A bad id or cursor in the URL means the page does not exist.
  if (status === 404 || status === 400) throw new PageError(404);
  if (status !== 200) throw new PageError(500);
  return body;
}

const withBefore = (path, before) =>
  before ? `${path}${path.includes("?") ? "&" : "?"}before=${encodeURIComponent(before)}` : path;

export async function loadRouteData(route, search, getJson) {
  const before = new URLSearchParams(search ?? "").get("before") || null;
  switch (route.name) {
    case "home": {
      const [timeline, now] = await Promise.all([
        ok(getJson, withBefore("/api/v1/timeline", before)),
        ok(getJson, "/api/v1/now"),
      ]);
      return { timeline, now, before };
    }
    case "notes":
      return { notes: await ok(getJson, withBefore("/api/v1/notes", before)), before };
    case "note":
      return await ok(getJson, `/api/v1/notes/${route.params.id}`);
    case "links":
      return await ok(getJson, "/api/v1/links");
    case "shino": {
      const gallery = (category) => ok(getJson, `/api/v1/gallery?category=${category}&limit=50`);
      const [illustration, reference] = await Promise.all([gallery("illustration"), gallery("reference")]);
      return { illustration, reference };
    }
    default:
      return null;
  }
}

// Infinite scroll: the next page of a list the route already shows.
export async function loadMore(route, cursor, getJson) {
  const path = route.name === "notes" ? "/api/v1/notes" : "/api/v1/timeline";
  return ok(getJson, withBefore(path, cursor));
}

export const browserGetJson = async (path) => {
  const response = await fetch(path, { headers: { Accept: "application/json" } });
  return { status: response.status, body: response.status === 200 ? await response.json() : null };
};
