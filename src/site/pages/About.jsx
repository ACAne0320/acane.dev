import { profile, projects } from "../../lib/content.js";
import { Icon } from "../components/Icon.jsx";
import { L, T } from "../i18n.jsx";

const ROWS = [
  ["在做", "Building", profile.about.building],
  ["参与", "Contributing", profile.about.contributing],
];

const projectName = (slug) => projects.find((project) => project.slug === slug)?.title ?? slug;

export function About() {
  return (
    <>
      <div className="about-top">
        <img alt="" height="96" src="/shino/avatar.webp" width="96" />
        <div>
          <h1>
            <T en="Shino" zh="诗浓" />{" "}
            <small>
              <T en="诗浓" zh="Shino" />
            </small>
          </h1>
          <div className="h">@{profile.handle}</div>
        </div>
      </div>
      <L as="p" className="ab-lead" value={profile.about.lead} />
      <dl className="ab-facts">
        {ROWS.map(([zh, en, slugs]) => (
          <div key={en} style={{ display: "contents" }}>
            <dt>
              <T en={en} zh={zh} />
            </dt>
            <dd>
              {slugs.map((slug, index) => (
                <span key={slug}>
                  {index > 0 && " "}
                  <a href={`/projects/${slug}/`}>{projectName(slug)}</a>
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <div className="cl">
        {profile.contact.map((item) => (
          <a
            href={item.href}
            key={item.label}
            {...(item.label === "email" ? {} : { rel: "noopener noreferrer", target: "_blank" })}
          >
            <Icon name={item.label === "email" ? "mail" : item.label} />
            <span className="k">{item.label}</span>
            <span className="v">{item.value}</span>
          </a>
        ))}
      </div>
    </>
  );
}
