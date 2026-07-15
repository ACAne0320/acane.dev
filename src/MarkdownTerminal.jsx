import { useMemo, useState } from "react";
import { tokenizeMarkdown } from "./markdown.js";

function linkTarget(href = "") {
  if (/^(?:#|\/|\.\/|\.\.\/)/.test(href)) return { href, external: false };
  try {
    const url = new URL(href);
    if (["http:", "https:", "mailto:"].includes(url.protocol)) {
      return { href, external: ["http:", "https:"].includes(url.protocol) };
    }
  } catch {
    // Unsafe or malformed URLs stay visible as text but do not become links.
  }
  return null;
}

function cleanAlt(value = "") {
  return value.replace(/\\([\\`*_[\]{}()#+\-.!])/g, "$1");
}

function MarkdownImage({ alt, target }) {
  const [failed, setFailed] = useState(false);
  const label = cleanAlt(alt) || "untitled";
  if (failed) {
    return (
      <span className="md-image-reference">
        [image unavailable: {label}]
        <a
          className="md-link"
          href={target.href}
          rel={target.external ? "noreferrer" : undefined}
          target={target.external ? "_blank" : undefined}
        >
          {target.href}
        </a>
      </span>
    );
  }
  return (
    <span className="md-image-frame">
      <img alt={label} className="md-image" loading="lazy" onError={() => setFailed(true)} src={target.href} />
      {alt && <span className="md-image-caption">[image: {label}]</span>}
    </span>
  );
}

function InlineTokens({ tokens = [], prefix = "inline" }) {
  return tokens.map((token, index) => {
    const key = `${prefix}-${index}-${token.type}`;
    const children = token.tokens ? <InlineTokens tokens={token.tokens} prefix={key} /> : token.text;

    if (token.type === "strong") return <strong key={key}>{children}</strong>;
    if (token.type === "em") return <em key={key}>{children}</em>;
    if (token.type === "del") return <del key={key}>{children}</del>;
    if (token.type === "codespan") return <code className="md-inline-code" key={key}>{token.text}</code>;
    if (token.type === "br") return <br key={key} />;
    if (token.type === "link") {
      const target = linkTarget(token.href);
      if (!target) return <span key={key}>{children} &lt;{token.href}&gt;</span>;
      return (
        <a
          className="md-link"
          href={target.href}
          key={key}
          rel={target.external ? "noreferrer" : undefined}
          target={target.external ? "_blank" : undefined}
          title={token.title ?? undefined}
        >
          {children}
        </a>
      );
    }
    if (token.type === "image") {
      const target = linkTarget(token.href);
      if (target && !target.href.startsWith("mailto:")) {
        return <MarkdownImage alt={token.text || ""} key={key} target={target} />;
      }
      return (
        <span className="md-image-reference" key={key}>
          [image: {token.text || "untitled"}]
          {target ? (
            <a className="md-link" href={target.href} rel="noreferrer" target="_blank">{token.href}</a>
          ) : (
            ` ${token.href}`
          )}
        </span>
      );
    }
    if (token.type === "html") return <span className="md-html-literal" key={key}>{token.raw}</span>;
    return <span key={key}>{children ?? token.raw}</span>;
  });
}

function MarkdownBlocks({ tokens = [], prefix = "block" }) {
  return tokens.map((token, index) => {
    const key = `${prefix}-${index}-${token.type}`;
    const inline = token.tokens ? <InlineTokens tokens={token.tokens} prefix={key} /> : token.text;

    if (token.type === "space" || token.type === "def") return null;
    if (token.type === "heading") {
      const level = Math.min(Math.max(token.depth ?? 2, 1), 6);
      const Heading = `h${level}`;
      return <Heading className={`md-heading md-heading-${level}`} key={key}>{inline}</Heading>;
    }
    if (token.type === "paragraph") return <p className="md-paragraph" key={key}>{inline}</p>;
    if (token.type === "text") return <p className="md-paragraph" key={key}>{inline}</p>;
    if (token.type === "blockquote") {
      return (
        <blockquote className="md-blockquote" key={key}>
          <MarkdownBlocks tokens={token.tokens} prefix={key} />
        </blockquote>
      );
    }
    if (token.type === "list") {
      const List = token.ordered ? "ol" : "ul";
      return (
        <List className="md-list" key={key} start={token.ordered && token.start ? token.start : undefined}>
          {token.items.map((item, itemIndex) => (
            <li className="md-list-item" key={`${key}-item-${itemIndex}`}>
              {item.task && <span className="md-task-marker" aria-label={item.checked ? "complete" : "incomplete"}>[{item.checked ? "x" : " "}] </span>}
              <MarkdownBlocks tokens={item.tokens} prefix={`${key}-item-${itemIndex}`} />
            </li>
          ))}
        </List>
      );
    }
    if (token.type === "code") {
      return (
        <figure className="md-code-block" key={key}>
          {token.lang && <figcaption className="md-code-language">{token.lang}</figcaption>}
          <pre><code>{token.text}</code></pre>
        </figure>
      );
    }
    if (token.type === "hr") return <hr className="md-rule" key={key} />;
    if (token.type === "table") {
      return (
        <div className="md-table-wrap" key={key}>
          <table className="md-table">
            <thead>
              <tr>
                {token.header.map((cell, cellIndex) => (
                  <th key={`${key}-head-${cellIndex}`} style={{ textAlign: token.align?.[cellIndex] ?? "left" }}>
                    <InlineTokens tokens={cell.tokens} prefix={`${key}-head-${cellIndex}`} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {token.rows.map((row, rowIndex) => (
                <tr key={`${key}-row-${rowIndex}`}>
                  {row.map((cell, cellIndex) => (
                    <td key={`${key}-cell-${rowIndex}-${cellIndex}`} style={{ textAlign: token.align?.[cellIndex] ?? "left" }}>
                      <InlineTokens tokens={cell.tokens} prefix={`${key}-cell-${rowIndex}-${cellIndex}`} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (token.type === "html") return <pre className="md-html-block" key={key}>{token.raw}</pre>;
    return token.tokens ? <MarkdownBlocks tokens={token.tokens} prefix={key} key={key} /> : null;
  });
}

export function MarkdownTerminal({ source }) {
  const result = useMemo(() => {
    try {
      return { tokens: tokenizeMarkdown(source), error: null };
    } catch (error) {
      return { tokens: [], error };
    }
  }, [source]);

  if (result.error) return <div className="tone-error">markdown: {result.error.message}</div>;
  return (
    <article className="markdown-terminal">
      <MarkdownBlocks tokens={result.tokens} />
    </article>
  );
}
