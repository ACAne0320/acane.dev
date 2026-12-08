import { COPY, L, T } from "../i18n.jsx";
import { openConsole } from "../console/state.js";
import { setLocale, setTheme, useLocale, useTheme } from "../prefs.js";
import { Icon } from "./Icon.jsx";

const NAV = [
  { key: "blog", href: "/blog/", routes: ["blog", "post"] },
  { key: "projects", href: "/projects/", routes: ["projects", "project"] },
];

export function Header({ route }) {
  const en = useLocale() === "en-US";
  const theme = useTheme();

  return (
    <header className="hd">
      <a aria-label="acane.dev" className="brand" href="/">
        <img alt="" className="cat" height="26" src="/shino/cat-64.png" width="26" />
        <span>acane.dev</span>
      </a>
      <nav aria-label={en ? "Primary" : "主导航"} className="nav">
        {NAV.map((item) => (
          <a aria-current={item.routes.includes(route.name) ? "page" : undefined} href={item.href} key={item.key}>
            <L value={COPY.nav[item.key]} />
          </a>
        ))}
      </nav>
      <div className="tools">
        <button
          aria-label={en ? "切换到中文" : "Switch to English"}
          onClick={() => setLocale(en ? "zh-CN" : "en-US")}
          title={en ? "切换到中文" : "Switch to English"}
          type="button"
        >
          <T en="中" zh="EN" />
        </button>
        <button
          aria-label={en ? "Toggle color theme" : "切换深浅色"}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            setTheme(theme === "dark" ? "light" : "dark", { x: box.left + box.width / 2, y: box.top + box.height / 2 });
          }}
          title={en ? "Toggle color theme" : "切换深浅色"}
          type="button"
        >
          <Icon className="icon icon-sun" name="sun" />
          <Icon className="icon icon-moon" name="moon" />
        </button>
        <button
          aria-keyshortcuts="~"
          aria-label={en ? "Open the console" : "打开控制台"}
          className="console-toggle"
          onClick={openConsole}
          title={en ? "Console (~)" : "控制台（~）"}
          type="button"
        >
          <Icon name="terminal" />
        </button>
      </div>
    </header>
  );
}
