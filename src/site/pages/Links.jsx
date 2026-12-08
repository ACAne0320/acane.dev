import { profile } from "../../lib/content.js";
import { Bi } from "../components/Entry.jsx";
import { T } from "../i18n.jsx";
import { sized } from "../media.js";

const email = profile.contact.find((item) => item.label === "email");

const host = (url) => new URL(url).host.replace(/^www\./, "");

export function Links({ data }) {
  return (
    <>
      <h1 className="pg">
        <T en="Links" zh="友链" />
      </h1>
      {data.items.length ? (
        <div className="links">
          {data.items.map((link) => (
            <a className="lk" href={link.url} key={link.id} rel="noopener noreferrer" target="_blank">
              {link.avatar ? (
                <img alt="" className="av" height="44" loading="lazy" {...sized(link.avatar.url, 44)} width="44" />
              ) : (
                <span aria-hidden="true" className="av">
                  {[...link.name][0]}
                </span>
              )}
              <div>
                <b>{link.name}</b>
                <span className="u">{host(link.url)}</span>
                {link.desc_zh && (
                  <p>
                    <Bi en={link.desc_en} zh={link.desc_zh} />
                  </p>
                )}
              </div>
            </a>
          ))}
        </div>
      ) : (
        <div className="empty">
          <img alt="" height="48" src="/shino/avatar.webp" width="48" />
          <T en="Quiet here so far — the first spot's open." zh="这里还空着，欢迎来做第一个邻居。" />
        </div>
      )}
      <p className="ex">
        <T
          en={
            <>
              Want to swap links? <a href={email.href}>Email me</a> your site's name, address and a one-line intro.
            </>
          }
          zh={
            <>
              想交换友链的话，<a href={email.href}>发邮件</a>告诉我你的站点名、地址和一句话介绍就好。
            </>
          }
        />
        <br />
        <T en="This site: " zh="本站信息：" />
        <code>
          <T
            en="Shino · https://acane.dev · Live subtitles, AI agents and desktop apps"
            zh="诗浓 · https://acane.dev · 实时字幕、AI Agent 和桌面应用"
          />
        </code>
      </p>
    </>
  );
}
