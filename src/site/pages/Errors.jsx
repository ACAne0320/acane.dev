import { T } from "../i18n.jsx";

export function NotFound() {
  return (
    <div className="err">
      <img alt="" height="148" src="/shino/avatar.webp" width="148" />
      <div className="n">404</div>
      <h1>
        <T en="This page wandered off." zh="这页好像走丢了。" />
      </h1>
      <p>
        <T en="The link might be mistyped, or I removed it." zh="链接可能打错了，或者被我顺手删掉了。" />
      </p>
      <div className="acts">
        <a className="pri" href="/">
          <T en="Home" zh="回首页" />
        </a>
        <a href="/blog/">
          <T en="Writing" zh="看看文章" />
        </a>
      </div>
    </div>
  );
}

export function ErrorPage({ status = 500 }) {
  return (
    <div className="err">
      <img alt="" height="148" src="/shino/avatar.webp" width="148" />
      <div className="n">{status}</div>
      <h1>
        <T en="Sorry, something went wrong." zh="抱歉，刚才出了点问题。" />
      </h1>
      <p>
        <T en="It's not you. Give it a moment and refresh." zh="不是你的错，稍等一下再刷新试试。" />
      </p>
      <div className="acts">
        {/* A plain link reloads the page without needing JavaScript. */}
        <a className="pri" data-reload href="">
          <T en="Refresh" zh="刷新" />
        </a>
        <a href="/">
          <T en="Home" zh="回首页" />
        </a>
      </div>
    </div>
  );
}
