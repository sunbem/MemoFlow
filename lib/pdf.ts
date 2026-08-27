import "server-only";

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { markdownToPlainText } from "./markdown";
import { formatDateTime, PRIORITY_LABELS, STATUS_LABELS, STEP_TYPE_LABELS } from "./format";
import type { AccessibleMemo } from "./tenant";

/**
 * Memo export (spec section 20).
 *
 * pdf-lib builds the file in-process with the standard PDF fonts, so the
 * export works on a serverless host with no headless browser and no font
 * assets to ship.
 */

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 54;
const CONTENT_WIDTH = A4.width - MARGIN * 2;

const INK = rgb(0.11, 0.14, 0.19);
const MUTED = rgb(0.42, 0.46, 0.53);
const LINE = rgb(0.85, 0.87, 0.9);
const BRAND = rgb(0.31, 0.27, 0.9);
const GOOD = rgb(0.06, 0.5, 0.35);
const BAD = rgb(0.72, 0.16, 0.16);
const WARN = rgb(0.72, 0.44, 0.09);

type Ctx = {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  regular: PDFFont;
  bold: PDFFont;
};

function newPage(ctx: Ctx): void {
  ctx.page = ctx.doc.addPage([A4.width, A4.height]);
  ctx.y = A4.height - MARGIN;
}

/** Reserves vertical space, starting a new page when the current one is full. */
function ensure(ctx: Ctx, needed: number): void {
  if (ctx.y - needed < MARGIN) newPage(ctx);
}

/** Greedy word wrap against the real glyph widths of the chosen font. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];

  for (const paragraph of text.split("\n")) {
    if (paragraph.trim() === "") {
      lines.push("");
      continue;
    }

    let current = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);

      // A single word longer than the line has to be broken by character.
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let chunk = "";
        for (const char of word) {
          if (font.widthOfTextAtSize(chunk + char, size) > maxWidth) {
            lines.push(chunk);
            chunk = char;
          } else {
            chunk += char;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

function drawText(
  ctx: Ctx,
  text: string,
  options: {
    size?: number;
    bold?: boolean;
    color?: ReturnType<typeof rgb>;
    indent?: number;
    lineGap?: number;
  } = {},
): void {
  const size = options.size ?? 10;
  const font = options.bold ? ctx.bold : ctx.regular;
  const indent = options.indent ?? 0;
  const lineHeight = size * 1.45 + (options.lineGap ?? 0);

  // pdf-lib's standard fonts are WinAnsi-encoded and throw on characters
  // outside that set, so normalise the typographic ones first.
  const safe = text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/•/g, "-")
    .replace(/[^\x00-\xFF]/g, "?");

  for (const line of wrap(safe, font, size, CONTENT_WIDTH - indent)) {
    ensure(ctx, lineHeight);
    ctx.y -= lineHeight;
    if (line) {
      ctx.page.drawText(line, {
        x: MARGIN + indent,
        y: ctx.y,
        size,
        font,
        color: options.color ?? INK,
      });
    }
  }
}

function drawRule(ctx: Ctx, gap = 10): void {
  ensure(ctx, gap * 2);
  ctx.y -= gap;
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y },
    end: { x: A4.width - MARGIN, y: ctx.y },
    thickness: 0.7,
    color: LINE,
  });
  ctx.y -= gap;
}

function sectionHeading(ctx: Ctx, title: string): void {
  ensure(ctx, 34);
  ctx.y -= 14;
  drawText(ctx, title.toUpperCase(), { size: 9, bold: true, color: MUTED });
  ctx.y -= 3;
}

function labelledRow(ctx: Ctx, label: string, value: string): void {
  const size = 9.5;
  ensure(ctx, size * 1.6);
  ctx.y -= size * 1.6;
  ctx.page.drawText(label, { x: MARGIN, y: ctx.y, size, font: ctx.bold, color: MUTED });
  const valueLines = wrap(value, ctx.regular, size, CONTENT_WIDTH - 120);
  ctx.page.drawText(valueLines[0] ?? "-", {
    x: MARGIN + 120,
    y: ctx.y,
    size,
    font: ctx.regular,
    color: INK,
  });
  for (const extra of valueLines.slice(1)) {
    ensure(ctx, size * 1.5);
    ctx.y -= size * 1.5;
    ctx.page.drawText(extra, { x: MARGIN + 120, y: ctx.y, size, font: ctx.regular, color: INK });
  }
}

function statusColor(status: string) {
  if (status === "APPROVED") return GOOD;
  if (status === "REJECTED" || status === "CANCELLED") return BAD;
  if (status === "CHANGES_REQUESTED") return WARN;
  return BRAND;
}

export async function buildMemoPdf(memo: AccessibleMemo): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const ctx: Ctx = { doc, page: doc.addPage([A4.width, A4.height]), y: A4.height - MARGIN, regular, bold };

  doc.setTitle(`${memo.memoNumber} — ${memo.subject}`);
  doc.setAuthor(memo.author.name);
  doc.setSubject(memo.subject);
  doc.setProducer("MemoFlow");
  doc.setCreationDate(new Date());

  // ---- organization letterhead
  drawText(ctx, memo.organization.name, { size: 16, bold: true });
  const contactBits = [
    memo.organization.address,
    memo.organization.contactEmail,
    memo.organization.contactPhone,
  ].filter(Boolean);
  if (contactBits.length) {
    drawText(ctx, contactBits.join("  ·  "), { size: 8.5, color: MUTED });
  }
  drawRule(ctx);

  drawText(ctx, "INTER-OFFICE MEMORANDUM", { size: 11, bold: true, color: MUTED });
  ctx.y -= 6;
  drawText(ctx, memo.subject, { size: 15, bold: true });

  // ---- the headline status stamp
  ctx.y -= 8;
  const stamp =
    memo.status === "APPROVED"
      ? "STATUS: APPROVED"
      : memo.status === "REJECTED"
        ? "STATUS: REJECTED"
        : memo.status === "CANCELLED"
          ? "STATUS: CANCELLED"
          : `STATUS: IN PROGRESS — ${STATUS_LABELS[memo.status].toUpperCase()}`;
  drawText(ctx, stamp, { size: 11, bold: true, color: statusColor(memo.status) });

  drawRule(ctx);

  // ---- metadata
  labelledRow(ctx, "Memo number", memo.memoNumber);
  labelledRow(ctx, "Author", `${memo.author.name}${memo.author.designation ? `, ${memo.author.designation}` : ""}`);
  labelledRow(ctx, "Department", memo.department?.name ?? "-");
  labelledRow(ctx, "Category", memo.category?.name ?? "-");
  labelledRow(ctx, "Priority", PRIORITY_LABELS[memo.priority]);
  labelledRow(ctx, "Created", formatDateTime(memo.createdAt));
  labelledRow(ctx, "Submitted", formatDateTime(memo.submittedAt));
  if (memo.completedAt) {
    labelledRow(ctx, memo.status === "REJECTED" ? "Rejected on" : "Completed", formatDateTime(memo.completedAt));
  }
  if (memo.finalApprover) {
    labelledRow(ctx, "Final approver", memo.finalApprover.name);
  }
  labelledRow(ctx, "Version", String(memo.versionNumber));

  drawRule(ctx);

  // ---- body
  sectionHeading(ctx, "Memo");
  drawText(ctx, markdownToPlainText(memo.body), { size: 10.5 });

  // ---- workflow
  sectionHeading(ctx, "Workflow participants and approval history");
  if (memo.workflowSteps.length === 0) {
    drawText(ctx, "No workflow has been defined for this memo.", { size: 10, color: MUTED });
  } else {
    for (const step of memo.workflowSteps) {
      const acted = step.actedAt ? formatDateTime(step.actedAt) : "no action yet";
      const delegate = step.actedBy ? ` (acted by ${step.actedBy.name} as delegate)` : "";
      drawText(
        ctx,
        `${step.position + 1}. ${step.assignee.name}${step.label ? ` — ${step.label}` : ""} · ${STEP_TYPE_LABELS[step.stepType]}`,
        { size: 10, bold: true },
      );
      drawText(ctx, `${statusWord(step.status)} · ${acted}${delegate}`, {
        size: 9,
        color: MUTED,
        indent: 14,
      });
      if (step.comment) {
        drawText(ctx, `"${step.comment}"`, { size: 9.5, indent: 14 });
      }
      ctx.y -= 4;
    }
  }

  // ---- attachments
  sectionHeading(ctx, "Attachments");
  if (memo.attachments.length === 0) {
    drawText(ctx, "None.", { size: 10, color: MUTED });
  } else {
    for (const file of memo.attachments) {
      drawText(
        ctx,
        `- ${file.filename} (${(file.size / 1024).toFixed(1)} KB) — uploaded by ${file.uploadedBy.name} on ${formatDateTime(file.createdAt)}`,
        { size: 9.5 },
      );
    }
  }

  // ---- comments
  sectionHeading(ctx, "Comments");
  if (memo.comments.length === 0) {
    drawText(ctx, "None.", { size: 10, color: MUTED });
  } else {
    for (const comment of memo.comments) {
      const author = comment.onBehalfOf
        ? `${comment.author.name} on behalf of ${comment.onBehalfOf.name}`
        : comment.author.name;
      drawText(ctx, `${author} · ${formatDateTime(comment.createdAt)} · ${commentWord(comment.type)}`, {
        size: 9,
        bold: true,
        color: MUTED,
      });
      drawText(ctx, comment.body, { size: 9.5, indent: 10 });
      ctx.y -= 4;
    }
  }

  // ---- footer on every page
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    page.drawText(
      `${memo.organization.name} · ${memo.memoNumber} · page ${index + 1} of ${pages.length} · generated ${formatDateTime(new Date())}`,
      { x: MARGIN, y: MARGIN - 22, size: 7.5, font: regular, color: MUTED },
    );
  });

  return doc.save();
}

function statusWord(status: string): string {
  return (
    {
      PENDING: "Waiting",
      ACTIVE: "Current step",
      APPROVED: "Approved",
      REJECTED: "Rejected",
      CHANGES_REQUESTED: "Changes requested",
      REVIEWED: "Reviewed",
      SKIPPED: "Not reached",
    }[status] ?? status
  );
}

function commentWord(type: string): string {
  return (
    {
      GENERAL: "Comment",
      APPROVAL: "Approval note",
      REJECTION: "Rejection reason",
      CHANGE_REQUEST: "Change request",
    }[type] ?? type
  );
}
