import { issueLink } from "./analytics";
import { useState, type ReactNode } from "react";
import { marked, type Token } from "marked";
export function safeLink(raw: string) {
  if (!/^https?:\/\//i.test(raw) || /[\s\\]/.test(raw)) return;
  try {
    const u = new URL(raw);
    if (!u.username && !u.password) return u.href;
  } catch {
    return;
  }
}
function Code({ text }: { text: string }) {
  const [hint, set] = useState("Copy code");
  return (
    <div className="codeBlock">
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            set("Copied");
          } catch {
            set("Select code to copy");
          }
        }}
      >
        {hint}
      </button>
      <pre>
        <code>{text}</code>
      </pre>
    </div>
  );
}
function nodes(tokens: Token[], depth = 0): ReactNode {
  if (depth > 24) return "…";
  return tokens.map((t, k) => {
    const inner = () =>
      "tokens" in t && t.tokens
        ? nodes(t.tokens, depth + 1)
        : "text" in t
          ? String(t.text)
          : "";
    switch (t.type) {
      case "html":
      case "space":
        return null;
      case "code":
        return <Code key={k} text={t.text} />;
      case "codespan":
        return <code key={k}>{t.text}</code>;
      case "br":
        return <br key={k} />;
      case "heading":
        return <h4 key={k}>{inner()}</h4>;
      case "strong":
        return <strong key={k}>{inner()}</strong>;
      case "em":
        return <em key={k}>{inner()}</em>;
      case "del":
        return <del key={k}>{inner()}</del>;
      case "paragraph":
        return <p key={k}>{inner()}</p>;
      case "blockquote":
        return <blockquote key={k}>{inner()}</blockquote>;
      case "hr":
        return <hr key={k} />;
      case "image":
        return t.text;
      case "link": {
        const url = safeLink(t.href);
        return url ? (
          <a
            href={url}
            {...issueLink("drawer", url)}
            key={k}
            target="_blank"
            rel="noopener noreferrer"
          >
            {inner()}
          </a>
        ) : (
          inner()
        );
      }
      case "list": {
        const List = t.ordered ? "ol" : "ul";
        return <List key={k}>{nodes(t.items, depth + 1)}</List>;
      }
      case "list_item":
        return (
          <li key={k}>
            {t.task ? (t.checked ? "☑ " : "☐ ") : null}
            {inner()}
          </li>
        );
      case "table":
        return (
          <div className="tableScroll" key={k}>
            <table>
              <tbody>
                {[t.header, ...t.rows].map((row, n) => (
                  <tr key={n}>
                    {row.map((cell: { tokens: Token[] }, c: number) => {
                      const Cell = n ? "td" : "th";
                      return (
                        <Cell key={c}>{nodes(cell.tokens, depth + 1)}</Cell>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      default:
        return <span key={k}>{inner()}</span>;
    }
  });
}
export default function Markdown({ body }: { body: string }) {
  if (!body.trim()) return <p>No description provided.</p>;
  const text = body.slice(0, 32000);
  try {
    return (
      <div className="md">
        {nodes(marked.lexer(text, { gfm: true }))}
        {body.length > text.length && (
          <p>Truncated · Read the full issue on GitHub.</p>
        )}
      </div>
    );
  } catch {
    return <pre className="md">{text}</pre>;
  }
}
