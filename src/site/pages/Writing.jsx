import { posts } from "../../lib/content.js";
import { readingMinutes } from "../format.js";
import { COPY, L, T } from "../i18n.jsx";
import { Markdown } from "../Markdown.jsx";
import { postPath } from "../router.js";

const LOCALE_NAMES = { "zh-CN": "中文", "en-US": "EN" };

const titleOf = (post, locale) => post.title[locale] ?? Object.values(post.title)[0];

export function BlogIndex() {
  const years = [...new Set(posts.map((post) => post.date.slice(0, 4)))];
  return (
    <>
      <h1 className="pg">
        <L value={COPY.nav.blog} />
      </h1>
      {years.map((year) => (
        <section key={year}>
          <h2 className="year">{year}</h2>
          {posts
            .filter((post) => post.date.startsWith(year))
            .map((post) => (
              <a className="row-link clamp" href={postPath(post.slug)} key={post.slug}>
                <div className="t">
                  <h3>
                    <L value={post.title} />
                  </h3>
                  {!post.markdown["en-US"] && (
                    <small className="l-en only-zh" lang="en-US" title="Written in Chinese">
                      ZH
                    </small>
                  )}
                  <time dateTime={post.date}>{post.date.slice(5)}</time>
                </div>
                <p>
                  <L value={post.excerpt} />
                </p>
              </a>
            ))}
        </section>
      ))}
    </>
  );
}

export function Post({ slug, locale: requested }) {
  const index = posts.findIndex((item) => item.slug === slug);
  const post = posts[index];
  const locales = Object.keys(post.markdown);
  const locale = requested ?? (post.markdown["zh-CN"] ? "zh-CN" : locales[0]);
  const source = post.markdown[locale];
  const newer = posts[index - 1];
  const older = posts[index + 1];

  return (
    <>
      <a className="back" href="/blog/">
        ← <L value={COPY.nav.blog} />
      </a>
      <article lang={locale}>
        <h1>{post.title[locale]}</h1>
        <div className="am">
          <time dateTime={post.date}>{post.date}</time>
          <span>
            <T en={`${readingMinutes(source)} min read`} zh={`约 ${readingMinutes(source)} 分钟`} />
          </span>
          {locales.length > 1 && (
            <span className="lang">
              {locales.map((other) => (
                <a aria-current={other === locale ? "true" : undefined} href={postPath(post.slug, other)} key={other}>
                  {LOCALE_NAMES[other] ?? other}
                </a>
              ))}
            </span>
          )}
        </div>
        <Markdown source={source} />
      </article>
      <nav className="end">
        <div>
          {older && (
            <a href={postPath(older.slug)}>
              <small>
                ← <T en="Previous" zh="上一篇" />
              </small>
              {titleOf(older, locale)}
            </a>
          )}
        </div>
        <div className="r">
          <a href={newer ? postPath(newer.slug) : "/feed.xml"}>
            <small>
              <T en="Next" zh="下一篇" /> →
            </small>
            {newer ? titleOf(newer, locale) : <T en="Nothing yet — follow the RSS" zh="还没有，订阅 RSS 等一等" />}
          </a>
        </div>
      </nav>
    </>
  );
}
