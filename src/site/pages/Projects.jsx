import { pick, projects } from "../../lib/content.js";
import { Icon } from "../components/Icon.jsx";
import { Lamp } from "../components/Lamp.jsx";
import { COPY, L, T } from "../i18n.jsx";

// The lamp is lit while work goes on, off once a project is done.
const LIT = new Set(["active", "contributor"]);

function Status({ project }) {
  return (
    <span className="st">
      <Lamp on={LIT.has(pick(project.status, "en-US"))} />
      <L value={project.status} />
    </span>
  );
}

// A tech stack: words set apart by space, no separator marks.
function Stack({ items }) {
  return (
    <span className="stack">
      {items.map((item, index) => (
        <span key={item}>
          {index > 0 && " "}
          {item}
        </span>
      ))}
    </span>
  );
}

function Row({ project }) {
  return (
    <a className="row-link" href={`/projects/${project.slug}/`}>
      <div className="t">
        <h3>{project.title}</h3>
        <Status project={project} />
        <time>{project.year}</time>
      </div>
      <p>
        <L value={project.summary} />
      </p>
    </a>
  );
}

export function ProjectsIndex() {
  const created = projects.filter((project) => project.relation === "creator");
  const contributed = projects.filter((project) => project.relation === "contributor");
  return (
    <>
      <h1 className="pg">
        <L value={COPY.nav.projects} />
      </h1>
      <h2 className="sec-t">
        <T en="Personal projects" zh="个人项目" />
      </h2>
      {created.map((project) => (
        <Row key={project.slug} project={project} />
      ))}
      <h2 className="sec-t">
        <T en="Open source contributions" zh="开源贡献" />
      </h2>
      {contributed.map((project) => (
        <Row key={project.slug} project={project} />
      ))}
    </>
  );
}

const paragraphs = (detail) =>
  Object.fromEntries(
    Object.entries(detail).map(([locale, list]) => [locale, list.map((text, index) => <p key={index}>{text}</p>)]),
  );

export function Project({ slug }) {
  const project = projects.find((item) => item.slug === slug);
  const github = new URL(project.url).host === "github.com";
  return (
    <>
      <a className="back" href="/projects/">
        ← <L value={COPY.nav.projects} />
      </a>
      <article>
        <div className="th">
          <h1>{project.title}</h1>
          <a className="gh" href={project.url} rel="noopener noreferrer" target="_blank">
            {github ? <Icon name="github" /> : null}
            {github ? "GitHub" : new URL(project.url).host}
            <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="pm">
          <Status project={project} />
          <span>{project.year}</span>
          <span>
            {project.relation === "creator" ? <T en="creator" zh="作者" /> : <T en="contributor" zh="贡献者" />}
          </span>
        </div>
        <p className="lead">
          <L value={project.summary} />
        </p>
        <div className="prose">
          <L as="div" value={paragraphs(project.detail)} />
        </div>
        <dl className="meta">
          <dt>
            <T en="Stack" zh="技术" />
          </dt>
          <dd>
            <Stack items={project.stack} />
          </dd>
          {project.license && (
            <>
              <dt>
                <T en="License" zh="许可" />
              </dt>
              <dd>{project.license}</dd>
            </>
          )}
        </dl>
      </article>
    </>
  );
}
