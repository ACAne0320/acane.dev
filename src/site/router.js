// Pure route table shared by the client router, the prerender script and the
// Worker. Every public URL ends with a slash.
//
// Static routes (blog, projects, about) are prerendered at build time from
// repository content. Dynamic routes (home, notes, links, shino) read D1
// through the API and are rendered by the Worker; their existence is decided
// by the data, not here.

const SLUG = "([a-z0-9]+(?:[-_][a-z0-9]+)*)";
const ULID = "([0-9A-HJKMNP-TV-Z]{26})";

const ROUTES = [
  { name: "home", pattern: /^\/$/, dynamic: true },
  { name: "blog", pattern: /^\/blog\/$/ },
  { name: "post", pattern: new RegExp(`^/blog/${SLUG}/(?:(en-US|zh-CN)/)?$`), keys: ["slug", "locale"] },
  { name: "projects", pattern: /^\/projects\/$/ },
  { name: "project", pattern: new RegExp(`^/projects/${SLUG}/$`), keys: ["slug"] },
  { name: "about", pattern: /^\/about\/$/ },
  { name: "notes", pattern: /^\/notes\/$/, dynamic: true },
  { name: "note", pattern: new RegExp(`^/notes/${ULID}/$`), keys: ["id"], dynamic: true },
  { name: "links", pattern: /^\/links\/$/, dynamic: true },
  { name: "shino", pattern: /^\/shino\/$/, dynamic: true },
];

export const DYNAMIC_ROUTES = new Set(ROUTES.filter((route) => route.dynamic).map((route) => route.name));

export function normalizePath(pathname = "/") {
  let path = pathname.split(/[?#]/)[0] || "/";
  try {
    path = decodeURI(path);
  } catch {
    // Keep the raw path; it simply will not match a route.
  }
  if (!path.startsWith("/")) path = `/${path}`;
  if (!path.endsWith("/") && !/\.[a-z0-9]+$/i.test(path)) path = `${path}/`;
  return path.replace(/\/{2,}/g, "/");
}

export function matchRoute(pathname, content) {
  const path = normalizePath(pathname);
  for (const route of ROUTES) {
    const match = path.match(route.pattern);
    if (!match) continue;
    const params = {};
    (route.keys ?? []).forEach((key, index) => {
      if (match[index + 1]) params[key] = match[index + 1];
    });
    if (content && !routeExists(route.name, params, content)) break;
    return { name: route.name, params, path, dynamic: Boolean(route.dynamic) };
  }
  return { name: "not-found", params: {}, path, dynamic: false };
}

function routeExists(name, params, { posts, projects }) {
  if (name === "post") {
    const post = posts.find((item) => item.slug === params.slug);
    return Boolean(post && (!params.locale || post.markdown[params.locale]));
  }
  if (name === "project") return projects.some((item) => item.slug === params.slug);
  return true;
}

export function postPath(slug, locale) {
  return locale && locale !== "zh-CN" ? `/blog/${slug}/${locale}/` : `/blog/${slug}/`;
}

// Pages written to dist/ at build time.
export function listPaths({ posts, projects }) {
  return [
    "/blog/",
    ...posts.flatMap((post) => Object.keys(post.markdown).map((locale) => postPath(post.slug, locale))),
    "/projects/",
    ...projects.map((project) => `/projects/${project.slug}/`),
    "/about/",
  ];
}

// Links from the previous hash-routed terminal homepage.
export function legacyRedirect(pathname, hash = "") {
  const legacyPost = pathname.match(new RegExp(`^/post/${SLUG}/?$`));
  if (legacyPost) return `/blog/${legacyPost[1]}/`;
  if (normalizePath(pathname) !== "/") return null;
  const route = decodeURIComponent(hash.replace(/^#\/?/, "")).replace(/\/$/, "");
  const blog = route.match(new RegExp(`^blog(?:/${SLUG})?$`));
  if (blog) return blog[1] ? `/blog/${blog[1]}/` : "/blog/";
  const project = route.match(new RegExp(`^projects?(?:/${SLUG})?$`));
  if (project) return project[1] ? `/projects/${project[1]}/` : "/projects/";
  if (route === "about" || route === "contact") return "/about/";
  return null;
}
