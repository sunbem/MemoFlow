/**
 * Minimal Markdown renderer for memo bodies (spec section 3.1, "basic
 * rich-text formatting").
 *
 * Why hand-written rather than a library: the memo body is user input that is
 * later shown to other users in the same organization, so it is a stored-XSS
 * target. This renderer escapes every HTML-significant character *first* and
 * only then introduces its own tags, so no attacker-supplied markup can
 * survive into the output — the safety property holds by construction rather
 * than by keeping an allowlist correct. Link targets are additionally checked
 * against a protocol allowlist so `javascript:` URLs cannot slip through.
 */

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (ch) => ESCAPES[ch]!);
}

function safeUrl(raw: string): string | null {
  const url = raw.trim();
  if (/^https?:\/\/[^\s]+$/i.test(url)) return url;
  if (/^mailto:[^\s]+@[^\s]+$/i.test(url)) return url;
  return null;
}

/** Inline formatting, applied to already-escaped text. */
function renderInline(escaped: string): string {
  let out = escaped;

  // `code`
  out = out.replace(/`([^`\n]+)`/g, "<code>$1</code>");

  // [label](url) — the label is already escaped; the URL must pass the allowlist.
  out = out.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (match, label: string, href: string) => {
    // The escape pass turned & into &amp; inside URLs; undo just that.
    const candidate = safeUrl(href.replace(/&amp;/g, "&"));
    if (!candidate) return match;
    const safeHref = escapeHtml(candidate);
    return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer nofollow">${label}</a>`;
  });

  // **bold** before *italic*, so the longer marker wins.
  out = out.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  out = out.replace(/__([^_\n]+)__/g, "<u>$1</u>");

  return out;
}

export function renderMarkdown(source: string): string {
  const lines = escapeHtml(source ?? "").split(/\r?\n/);
  const html: string[] = [];

  let listMode: "ul" | "ol" | null = null;
  let paragraph: string[] = [];

  const closeList = () => {
    if (listMode) {
      html.push(`</${listMode}>`);
      listMode = null;
    }
  };

  const closeParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${renderInline(paragraph.join("<br />"))}</p>`);
      paragraph = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed === "") {
      closeParagraph();
      closeList();
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed);
    if (heading) {
      closeParagraph();
      closeList();
      const level = heading[1]!.length + 1; // h1 is reserved for the page title
      html.push(`<h${level}>${renderInline(heading[2]!)}</h${level}>`);
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      closeParagraph();
      closeList();
      html.push("<hr />");
      continue;
    }

    const quote = /^&gt;\s?(.*)$/.exec(trimmed);
    if (quote) {
      closeParagraph();
      closeList();
      html.push(`<blockquote>${renderInline(quote[1]!)}</blockquote>`);
      continue;
    }

    const bullet = /^[-*+]\s+(.*)$/.exec(trimmed);
    if (bullet) {
      closeParagraph();
      if (listMode !== "ul") {
        closeList();
        html.push("<ul>");
        listMode = "ul";
      }
      html.push(`<li>${renderInline(bullet[1]!)}</li>`);
      continue;
    }

    const numbered = /^\d+[.)]\s+(.*)$/.exec(trimmed);
    if (numbered) {
      closeParagraph();
      if (listMode !== "ol") {
        closeList();
        html.push("<ol>");
        listMode = "ol";
      }
      html.push(`<li>${renderInline(numbered[1]!)}</li>`);
      continue;
    }

    closeList();
    paragraph.push(trimmed);
  }

  closeParagraph();
  closeList();

  return html.join("\n");
}

/** Strips formatting — used for PDF output and list previews. */
export function markdownToPlainText(source: string): string {
  return (source ?? "")
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/^&gt;\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/^(-{3,}|\*{3,})$/gm, "----------")
    .trim();
}

export function excerpt(source: string, length = 160): string {
  const text = markdownToPlainText(source).replace(/\s+/g, " ");
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}
