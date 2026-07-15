const CONTENT_PATH = "content/portfolio.json";

function requireObject(value, path) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${path} must be an object`);
  }
}

function requireArray(value, path) {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array`);
}

function validateSlugs(items, path) {
  const slugs = new Set();
  items.forEach((item, index) => {
    requireObject(item, `${path}[${index}]`);
    if (typeof item.slug !== "string" || !/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(item.slug)) {
      throw new Error(`${path}[${index}].slug must use lowercase letters, numbers, hyphens, or underscores`);
    }
    if (slugs.has(item.slug)) throw new Error(`${path} contains duplicate slug: ${item.slug}`);
    slugs.add(item.slug);
  });
}

function validateProjectRelations(projects) {
  projects.forEach((project, index) => {
    if (!["creator", "contributor"].includes(project.relation)) {
      throw new Error(`projects[${index}].relation must be creator or contributor`);
    }
  });
}

export function validatePortfolioContent(data) {
  requireObject(data, "portfolio");
  requireObject(data.profile, "profile");
  requireObject(data.profile.prompt, "profile.prompt");
  requireObject(data.profile.about, "profile.about");
  requireArray(data.profile.contact, "profile.contact");
  requireArray(data.projects, "projects");
  validateSlugs(data.projects, "projects");
  validateProjectRelations(data.projects);
  return data;
}

export async function loadPortfolioContent() {
  const url = `${import.meta.env.BASE_URL}${CONTENT_PATH}`;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`GET ${url} returned ${response.status}`);
  const portfolio = validatePortfolioContent(await response.json());
  const { getBlogPosts } = await import("./blog.js");
  const posts = getBlogPosts();
  validateSlugs(posts, "posts");
  return { ...portfolio, posts };
}
