import { useMemo } from "react";
import { tokenizeMarkdown } from "../lib/markdown.js";

// Markdown is rendered from lexer tokens into React elements. Raw HTML in
// a document is shown as text and never injected.

function linkTarget(href = "") {
  if (/^(?:#|\/|\.\/|\.\.\/)/.test(href)) return { href, external: false };
  try {
    const url = new URL(href);
    if (["http:", "https:", "mailto:"].includes(url.protocol)) return { href, external: url.protocol !== "mailto:" };
  } catch {
    // Malformed or unsafe URLs stay as text.
  }
  return null;
}

const unescape = (value = "") => value.replace(/\\([\\`*_[\]{}()#+\-.!])/g, "$1");

function Inline({ tokens = [], prefix }) {
  return tokens.map((token, index) => {
    const key = `${prefix}-${index}`;
    const children = token.tokens ? <Inline tokens={token.tokens} prefix={key} /> : unescape(token.text);
    switch (token.type) {
      case "strong":
        return <strong key={key}>{children}</strong>;
      case "em":
        return <em key={key}>{children}</em>;
      case "del":
        return <del key={key}>{children}</del>;
      case "codespan":
        return <code key={key}>{token.text}</code>;
      case "br":
        return <br key={key} />;
      case "escape":
        return token.text;
      case "link": {
        const target = linkTarget(token.href);
        if (!target) return <span key={key}>{children}</span>;
        return (
          <a
            href={target.href}
            key={key}
            rel={target.external ? "noopener noreferrer" : undefined}
            target={target.external ? "_blank" : undefined}
          >
            {children}
          </a>
        );
      }
      case "image": {
        const target = linkTarget(token.href);
        if (!target || target.href.startsWith("mailto:")) return <span key={key}>[{token.text}]</span>;
        return <img alt={unescape(token.text)} decoding="async" key={key} loading="lazy" src={target.href} />;
      }
      case "html":
        return <span key={key}>{token.raw}</span>;
      default:
        return <span key={key}>{children ?? token.raw}</span>;
    }
  });
}

function Blocks({ tokens = [], prefix = "b", shift = 1 }) {
  return tokens.map((token, index) => {
    const key = `${prefix}-${index}`;
    const inline = token.tokens ? <Inline tokens={token.tokens} prefix={key} /> : token.text;
    switch (token.type) {
      case "space":
      case "def":
        return null;
      case "heading": {
        // The page title is the only h1; each article's top headings are h2,
        // whichever level (#, ## or ###) the source starts at.
        const Heading = `h${Math.min(Math.max(token.depth + shift, 2), 6)}`;
        return <Heading key={key}>{inline}</Heading>;
      }
      case "paragraph": {
        const only = token.tokens?.length === 1 ? token.tokens[0] : null;
        if (only?.type === "image") {
          return (
            <figure key={key}>
              <Inline tokens={token.tokens} prefix={key} />
              {only.text && <figcaption>{unescape(only.text)}</figcaption>}
            </figure>
          );
        }
        return <p key={key}>{inline}</p>;
      }
      case "text":
        return <p key={key}>{inline}</p>;
      case "blockquote":
        return (
          <blockquote key={key}>
            <Blocks shift={shift} prefix={key} tokens={token.tokens} />
          </blockquote>
        );
      case "list": {
        const List = token.ordered ? "ol" : "ul";
        return (
          <List key={key} start={token.ordered && token.start !== 1 ? token.start : undefined}>
            {token.items.map((item, itemIndex) => (
              <li className={item.task ? "task" : undefined} key={`${key}-${itemIndex}`}>
                {item.task && <input checked={item.checked} disabled type="checkbox" />}
                {item.loose ? (
                  <Blocks shift={shift} prefix={`${key}-${itemIndex}`} tokens={item.tokens} />
                ) : (
                  item.tokens.map((child, childIndex) =>
                    child.type === "text" ? (
                      <Inline
                        key={childIndex}
                        prefix={`${key}-${itemIndex}-${childIndex}`}
                        tokens={child.tokens ?? [child]}
                      />
                    ) : (
                      <Blocks
                        key={childIndex}
                        shift={shift}
                        prefix={`${key}-${itemIndex}-${childIndex}`}
                        tokens={[child]}
                      />
                    ),
                  )
                )}
              </li>
            ))}
          </List>
        );
      }
      case "code":
        return (
          <figure className="code" key={key}>
            {token.lang && <figcaption>{token.lang}</figcaption>}
            <pre>
              <code>{token.text}</code>
            </pre>
          </figure>
        );
      case "hr":
        return <hr key={key} />;
      case "table":
        return (
          <div className="table" key={key}>
            <table>
              <thead>
                <tr>
                  {token.header.map((cell, cellIndex) => (
                    <th key={cellIndex} style={{ textAlign: token.align?.[cellIndex] ?? undefined }}>
                      <Inline prefix={`${key}-h${cellIndex}`} tokens={cell.tokens} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {token.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} style={{ textAlign: token.align?.[cellIndex] ?? undefined }}>
                        <Inline prefix={`${key}-${rowIndex}-${cellIndex}`} tokens={cell.tokens} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "html":
        return <pre key={key}>{token.raw}</pre>;
      default:
        return token.tokens ? <Blocks key={key} shift={shift} prefix={key} tokens={token.tokens} /> : null;
    }
  });
}

export function Markdown({ source, className = "prose" }) {
  const tokens = useMemo(() => tokenizeMarkdown(source), [source]);
  const top = Math.min(7, ...tokens.filter((token) => token.type === "heading").map((token) => token.depth));
  return (
    <div className={className}>
      <Blocks shift={top === 7 ? 1 : 2 - top} tokens={tokens} />
    </div>
  );
}
