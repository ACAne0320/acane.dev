import { T } from "../i18n.jsx";
import { useLocale } from "../prefs.js";
import { Icon } from "./Icon.jsx";

const SOURCE = "https://github.com/ACAne0320/acane.dev";

const current = (route, name) => (route?.name === name ? "page" : undefined);

export function Footer({ route }) {
  const en = useLocale() === "en-US";
  const source = en ? "Source code of this site" : "本站源码";
  return (
    <footer className="ft">
      <a aria-current={current(route, "shino")} className="tag" href="/shino/">
        <img alt="" height="14" src="/shino/cat-64.png" width="14" />
        Shino
      </a>
      <a aria-current={current(route, "about")} href="/about/">
        <T en="About" zh="关于" />
      </a>
      <a aria-current={current(route, "links")} href="/links/">
        <T en="Links" zh="友链" />
      </a>
      {/* About the site itself, not ways to reach Shino (those are on the
          home page): its feed and its source. */}
      <span className="ft-end">
        <a aria-label="RSS" href="/feed.xml" title="RSS">
          <Icon name="rss" />
        </a>
        <a aria-label={source} href={SOURCE} rel="noopener noreferrer" target="_blank" title={source}>
          <Icon name="github" />
        </a>
      </span>
    </footer>
  );
}
