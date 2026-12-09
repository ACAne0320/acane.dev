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
              想交换友链的话，<a href={email.href}>发封邮件</a>，附上你的站点名、地址和一句话介绍就好。
            </>
          }
        />
        <br />
        <T en="My site: " zh="我的站点：" />
        <code>
          <T en="ACAne · https://acane.dev · Shino's Little Corner" zh="ACAne · https://acane.dev · 诗浓的小角落" />
          <br />
          <T en="Avatar: " zh="头像：" />
          https://acane.dev/shino/avatar.jpg
        </code>
      </p>
    </>
  );
}
