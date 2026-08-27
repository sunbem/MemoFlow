/**
 * Exports the complete Claude Code prompt-and-response history for this project
 * into a single readable, self-contained HTML file (spec section 27).
 *
 * Usage:
 *   npm run export:ai-history
 *   npm run export:ai-history -- --transcripts "C:/path/to/project/dir"
 *
 * What it does:
 *   - Reads every .jsonl transcript Claude Code wrote for this project.
 *   - Keeps the interaction in chronological order: human prompts, assistant
 *     replies, tool calls and tool results, including the failed attempts and
 *     corrections, which the specification explicitly asks to be retained.
 *   - Redacts credentials before writing anything out, replacing each one with
 *     a visible marker so the surrounding interaction stays intact and it is
 *     obvious that a secret was removed rather than silently dropped.
 *
 * Very large tool payloads are elided with an explicit marker showing how much
 * was removed. Nothing is summarised or rewritten.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// ------------------------------------------------------------------ options

const args = process.argv.slice(2);
function flag(name: string): string | undefined {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}

const STUDENT_NAME = flag("student") ?? "Sunbeam Hasan Shrabon";
const COURSE = "CSE226 — Foundations of Vibe Coding, North South University";
const MAX_TOOL_INPUT = Number(flag("max-input") ?? 4000);
const MAX_TOOL_RESULT = Number(flag("max-result") ?? 1500);

/** Claude Code stores transcripts under ~/.claude/projects/<slugified-cwd>/. */
function defaultTranscriptDir(): string {
  // Claude Code slugifies the working directory: separators, colons and spaces
  // all become hyphens.
  const slug = process.cwd().replace(/[\\/:\s]/g, "-");
  return path.join(os.homedir(), ".claude", "projects", slug);
}

const transcriptDir = flag("transcripts") ?? defaultTranscriptDir();
const outputPath = flag("out") ?? path.join(process.cwd(), "ai-history", "ai-prompt-response-history.html");

// ----------------------------------------------------------------- redaction

/**
 * Each rule replaces a secret with a marker. The goal is that the reader can
 * still follow what happened — "the connection string was pasted here" — while
 * the value itself never reaches the submitted file (spec section 27).
 */
const REDACTIONS: { pattern: RegExp; replace: string; label: string }[] = [
  {
    label: "Postgres connection string",
    pattern: /postgres(?:ql)?:\/\/[^\s"'`<>]+/gi,
    replace: "[REDACTED: database connection string]",
  },
  {
    label: "Neon database password",
    pattern: /\bnpg_[A-Za-z0-9]{8,}\b/g,
    replace: "[REDACTED: database password]",
  },
  {
    // The password is what protects the database, but naming the endpoint still
    // points an attacker at it, so the host goes too.
    label: "Database hostname",
    pattern: /\b[A-Za-z0-9-]+\.(?:[a-z0-9-]+\.)*(?:neon\.tech|supabase\.co|rds\.amazonaws\.com|render\.com|railway\.app)\b/gi,
    replace: "[REDACTED: database host]",
  },
  {
    label: "API key or access token",
    pattern: /\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
    replace: "[REDACTED: API key]",
  },
  {
    label: "Private key block",
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    replace: "[REDACTED: private key]",
  },
  {
    label: "Bearer token",
    pattern: /\bBearer\s+[A-Za-z0-9._-]{20,}/g,
    replace: "Bearer [REDACTED: token]",
  },
];

const redactionCounts = new Map<string, number>();

function redact(text: string): string {
  let out = text;
  for (const rule of REDACTIONS) {
    out = out.replace(rule.pattern, () => {
      redactionCounts.set(rule.label, (redactionCounts.get(rule.label) ?? 0) + 1);
      return rule.replace;
    });
  }
  return out;
}

// ------------------------------------------------------------------- parsing

type Entry = {
  kind: "prompt" | "reply" | "thinking" | "tool_use" | "tool_result";
  timestamp: string;
  title: string;
  body: string;
  isError?: boolean;
};

function readTranscripts(dir: string): unknown[] {
  if (!fs.existsSync(dir)) {
    console.error(`No transcript directory at:\n  ${dir}\n`);
    console.error("Pass the right one with:  npm run export:ai-history -- --transcripts \"<dir>\"");
    process.exit(1);
  }

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".jsonl"))
    .map((f) => path.join(dir, f));

  if (files.length === 0) {
    console.error(`No .jsonl transcripts found in ${dir}`);
    process.exit(1);
  }

  const records: unknown[] = [];
  for (const file of files) {
    const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
    for (const line of lines) {
      try {
        records.push(JSON.parse(line));
      } catch {
        // A partially flushed final line is normal; skip it.
      }
    }
  }
  console.log(`Read ${records.length} records from ${files.length} transcript file(s).`);
  return records;
}

function elide(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const removed = text.length - limit;
  return `${text.slice(0, limit)}\n\n… [${removed.toLocaleString()} more characters elided for readability; the full content is in the submitted source code] …`;
}

function stringify(value: unknown, limit: number): string {
  if (typeof value === "string") return elide(value, limit);
  try {
    return elide(JSON.stringify(value, null, 2), limit);
  } catch {
    return String(value);
  }
}

function toEntries(records: unknown[]): Entry[] {
  const entries: Entry[] = [];

  for (const raw of records) {
    const record = raw as Record<string, any>;
    const timestamp: string = record.timestamp ?? "";

    // ---- human prompts
    if (record.type === "user" && record.message) {
      // Tool results also arrive as "user" records; only genuine typed input
      // carries origin.kind === "human".
      const content = record.message.content;

      if (record.origin?.kind === "human" || typeof content === "string") {
        const text =
          typeof content === "string"
            ? content
            : Array.isArray(content)
              ? content
                  .filter((b: any) => b.type === "text")
                  .map((b: any) => b.text)
                  .join("\n")
              : "";
        if (text.trim()) {
          entries.push({ kind: "prompt", timestamp, title: "Prompt", body: text });
          continue;
        }
      }

      if (Array.isArray(content)) {
        for (const block of content) {
          if (block.type === "tool_result") {
            const body = stringify(block.content, MAX_TOOL_RESULT);
            if (body.trim()) {
              entries.push({
                kind: "tool_result",
                timestamp,
                title: block.is_error ? "Tool result (error)" : "Tool result",
                body,
                isError: Boolean(block.is_error),
              });
            }
          }
        }
      }
      continue;
    }

    // ---- assistant turns
    if (record.type === "assistant" && record.message?.content) {
      const content = record.message.content;
      if (!Array.isArray(content)) continue;

      for (const block of content) {
        if (block.type === "text" && block.text?.trim()) {
          entries.push({ kind: "reply", timestamp, title: "Claude", body: block.text });
        } else if (block.type === "thinking" && block.thinking?.trim()) {
          entries.push({ kind: "thinking", timestamp, title: "Reasoning", body: block.thinking });
        } else if (block.type === "tool_use") {
          entries.push({
            kind: "tool_use",
            timestamp,
            title: `Tool call — ${block.name}`,
            body: stringify(block.input, MAX_TOOL_INPUT),
          });
        }
      }
    }
  }

  // Redact on the raw text, before any HTML escaping, so the patterns match
  // what was actually written rather than an escaped form of it.
  return entries.map((entry) => ({ ...entry, body: redact(entry.body) }));
}

// -------------------------------------------------------------------- output

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatStamp(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function buildHtml(entries: Entry[]): string {
  const prompts = entries.filter((e) => e.kind === "prompt");
  const first = entries.find((e) => e.timestamp)?.timestamp ?? "";
  const last = [...entries].reverse().find((e) => e.timestamp)?.timestamp ?? "";

  const redactionRows =
    redactionCounts.size === 0
      ? "<li>No credentials were found in the transcript.</li>"
      : [...redactionCounts.entries()]
          .map(([label, count]) => `<li><strong>${escapeHtml(label)}</strong> — ${count} occurrence(s) removed</li>`)
          .join("\n");

  const body = entries
    .map((entry, index) => {
      const anchor = entry.kind === "prompt" ? ` id="p${prompts.indexOf(entry) + 1}"` : "";
      const label =
        entry.kind === "prompt"
          ? `Prompt ${prompts.indexOf(entry) + 1}`
          : escapeHtml(entry.title);

      return `<section class="entry ${entry.kind}${entry.isError ? " is-error" : ""}"${anchor}>
  <header><span class="label">${label}</span><time>${escapeHtml(formatStamp(entry.timestamp))}</time></header>
  <pre>${escapeHtml(entry.body)}</pre>
</section>`;
    })
    .join("\n");

  const toc = prompts
    .map((entry, index) => {
      const preview = entry.body.replace(/\s+/g, " ").slice(0, 110);
      return `<li><a href="#p${index + 1}">${index + 1}. ${escapeHtml(preview)}${entry.body.length > 110 ? "…" : ""}</a></li>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AI Prompt and Response History — ${escapeHtml(STUDENT_NAME)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f6f7f9; color: #252b38;
         font: 15px/1.6 ui-sans-serif, system-ui, "Segoe UI", sans-serif; }
  .wrap { max-width: 1000px; margin: 0 auto; padding: 32px 20px 80px; }
  h1 { font-size: 26px; margin: 0 0 6px; letter-spacing: -0.02em; }
  .sub { color: #667085; margin: 0 0 28px; }
  .panel { background: #fff; border: 1px solid #d6dae2; border-radius: 12px;
           padding: 20px 22px; margin-bottom: 28px; }
  .panel h2 { font-size: 15px; text-transform: uppercase; letter-spacing: .05em;
              color: #4c5567; margin: 0 0 12px; }
  .meta { display: grid; grid-template-columns: 180px 1fr; gap: 8px 16px; margin: 0; }
  .meta dt { color: #667085; }
  .meta dd { margin: 0; font-weight: 600; }
  ul.toc { max-height: 340px; overflow-y: auto; margin: 0; padding-left: 20px; }
  ul.toc li { margin-bottom: 5px; }
  a { color: #4f46e5; }
  .entry { background: #fff; border: 1px solid #d6dae2; border-left-width: 4px;
           border-radius: 10px; margin-bottom: 14px; overflow: hidden; }
  .entry header { display: flex; justify-content: space-between; align-items: center;
                  gap: 12px; padding: 9px 14px; background: #f6f7f9;
                  border-bottom: 1px solid #eceef2; }
  .label { font-weight: 700; font-size: 12px; text-transform: uppercase;
           letter-spacing: .05em; }
  time { color: #8a93a5; font-size: 11.5px; white-space: nowrap; }
  pre { margin: 0; padding: 14px; white-space: pre-wrap; word-wrap: break-word;
        font: 12.5px/1.65 ui-monospace, "SF Mono", Menlo, monospace; }
  .prompt { border-left-color: #4f46e5; }
  .prompt .label { color: #4338ca; }
  .prompt pre { background: #eef2ff; }
  .reply { border-left-color: #667085; }
  .reply .label { color: #3a4253; }
  .thinking { border-left-color: #b3bac7; }
  .thinking .label { color: #8a93a5; }
  .thinking pre { color: #667085; font-style: italic; }
  .tool_use { border-left-color: #0284c7; }
  .tool_use .label { color: #0369a1; }
  .tool_result { border-left-color: #10b981; }
  .tool_result .label { color: #047857; }
  .is-error { border-left-color: #dc2626; }
  .is-error .label { color: #b91c1c; }
  .note { background: #fffbeb; border: 1px solid #fde68a; color: #92400e;
          border-radius: 10px; padding: 14px 18px; margin-bottom: 28px; font-size: 14px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>AI Prompt and Response History</h1>
  <p class="sub">Inter-Office Memo Management System · ${escapeHtml(COURSE)}</p>

  <div class="panel">
    <h2>Submission details</h2>
    <dl class="meta">
      <dt>Student</dt><dd>${escapeHtml(STUDENT_NAME)}</dd>
      <dt>AI tool used</dt><dd>Claude Code (Anthropic), model Claude Opus 5</dd>
      <dt>Human prompts</dt><dd>${prompts.length}</dd>
      <dt>Total interaction records</dt><dd>${entries.length}</dd>
      <dt>First interaction</dt><dd>${escapeHtml(formatStamp(first))}</dd>
      <dt>Last interaction</dt><dd>${escapeHtml(formatStamp(last))}</dd>
      <dt>Exported</dt><dd>${escapeHtml(formatStamp(new Date().toISOString()))}</dd>
    </dl>
  </div>

  <div class="note">
    <strong>Credential redaction.</strong> This export was passed through an automatic
    redaction step before being written. Secrets were replaced in place with a visible
    marker so the surrounding interaction is preserved and the removal is obvious.
    <ul style="margin:8px 0 0">
      ${redactionRows}
    </ul>
  </div>

  <div class="panel">
    <h2>Prompts in order</h2>
    <ul class="toc">
${toc}
    </ul>
  </div>

  <div class="panel">
    <h2>How to read this</h2>
    <p style="margin:0">
      Entries are in chronological order exactly as they occurred. Purple entries are
      prompts typed by the student. Grey entries are Claude's replies, with its internal
      reasoning shown in lighter italics. Blue entries are tool calls Claude made — file
      writes, edits, shell commands, database queries, browser checks — and green entries
      are what those tools returned. Failed commands, type errors and the corrections that
      followed are all retained, since they are part of how the system was built.
    </p>
  </div>

${body}

</div>
</body>
</html>`;
}

// ---------------------------------------------------------------------- main

const records = readTranscripts(transcriptDir);
const entries = toEntries(records);

if (entries.length === 0) {
  console.error("No interaction records were extracted — check the transcript directory.");
  process.exit(1);
}

const html = redact(buildHtml(entries));

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, html, "utf8");

const prompts = entries.filter((e) => e.kind === "prompt").length;
console.log(`
Exported AI history
  prompts        ${prompts}
  total records  ${entries.length}
  redactions     ${[...redactionCounts.entries()].map(([k, v]) => `${k} x${v}`).join(", ") || "none found"}
  written to     ${outputPath}
  size           ${(fs.statSync(outputPath).size / 1024 / 1024).toFixed(2)} MB

Open it in a browser to check it reads correctly, then upload it and put the link in
your submission document.
`);
