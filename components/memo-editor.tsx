"use client";

import { useActionState, useRef, useState } from "react";
import { Alert, SubmitButton } from "@/components/form";
import { emptyFormState, type FormState } from "@/lib/forms";
import { renderMarkdown } from "@/lib/markdown";

type Option = { id: string; name: string };

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  departments: Option[];
  categories: Option[];
  submitLabel: string;
  memoId?: string;
  initial?: {
    subject: string;
    body: string;
    departmentId: string | null;
    categoryId: string | null;
    priority: "NORMAL" | "HIGH" | "URGENT";
  };
};

/**
 * Memo composer with lightweight Markdown formatting (spec section 3.1).
 * The preview uses exactly the same renderer the server uses, so what the
 * author sees here is what other participants will see.
 */
export function MemoEditor({
  action,
  departments,
  categories,
  submitLabel,
  memoId,
  initial,
}: Props) {
  const [state, formAction] = useActionState(action, emptyFormState);
  const [body, setBody] = useState(initial?.body ?? state.values?.body ?? "");
  const [preview, setPreview] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  /** Wraps or prefixes the current selection with a Markdown marker. */
  const applyFormat = (kind: "bold" | "italic" | "heading" | "bullet" | "number" | "quote") => {
    const el = bodyRef.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = body.slice(start, end);

    const wrap = (marker: string) => ({
      text: `${body.slice(0, start)}${marker}${selected || "text"}${marker}${body.slice(end)}`,
      caret: start + marker.length + (selected || "text").length + marker.length,
    });

    const prefixLines = (prefix: string | ((i: number) => string)) => {
      const lineStart = body.lastIndexOf("\n", start - 1) + 1;
      const chunk = body.slice(lineStart, end) || "text";
      const prefixed = chunk
        .split("\n")
        .map((line, i) => `${typeof prefix === "function" ? prefix(i) : prefix}${line}`)
        .join("\n");
      return {
        text: `${body.slice(0, lineStart)}${prefixed}${body.slice(end)}`,
        caret: lineStart + prefixed.length,
      };
    };

    const result =
      kind === "bold"
        ? wrap("**")
        : kind === "italic"
          ? wrap("*")
          : kind === "heading"
            ? prefixLines("## ")
            : kind === "bullet"
              ? prefixLines("- ")
              : kind === "number"
                ? prefixLines((i) => `${i + 1}. `)
                : prefixLines("> ");

    setBody(result.text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(result.caret, result.caret);
    });
  };

  const toolbarButtons: { kind: Parameters<typeof applyFormat>[0]; label: string; title: string }[] =
    [
      { kind: "bold", label: "B", title: "Bold" },
      { kind: "italic", label: "I", title: "Italic" },
      { kind: "heading", label: "H", title: "Heading" },
      { kind: "bullet", label: "•", title: "Bulleted list" },
      { kind: "number", label: "1.", title: "Numbered list" },
      { kind: "quote", label: "❝", title: "Quote" },
    ];

  return (
    <form action={formAction} className="space-y-5">
      {memoId && <input type="hidden" name="memoId" value={memoId} />}

      {state.error && <Alert tone="error">{state.error}</Alert>}

      <div className="card p-5">
        <div>
          <label htmlFor="subject" className="field-label">
            Subject
          </label>
          <input
            id="subject"
            name="subject"
            required
            maxLength={200}
            defaultValue={initial?.subject ?? state.values?.subject}
            className="field-input"
            placeholder="Request for procurement of laboratory equipment"
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="departmentId" className="field-label">
              Department
            </label>
            <select
              id="departmentId"
              name="departmentId"
              defaultValue={initial?.departmentId ?? state.values?.departmentId ?? ""}
              className="field-input"
            >
              <option value="">Use my department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="categoryId" className="field-label">
              Category
            </label>
            <select
              id="categoryId"
              name="categoryId"
              defaultValue={initial?.categoryId ?? state.values?.categoryId ?? ""}
              className="field-input"
            >
              <option value="">Uncategorised</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="priority" className="field-label">
              Priority
            </label>
            <select
              id="priority"
              name="priority"
              defaultValue={initial?.priority ?? state.values?.priority ?? "NORMAL"}
              className="field-input"
            >
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="body" className="field-label mb-0">
            Memo body
          </label>
          <div className="flex items-center gap-1.5">
            {!preview &&
              toolbarButtons.map((button) => (
                <button
                  key={button.kind}
                  type="button"
                  title={button.title}
                  aria-label={button.title}
                  onClick={() => applyFormat(button.kind)}
                  className="h-7 min-w-7 rounded-md border border-ink-200 px-1.5 text-xs font-bold text-ink-600 transition hover:bg-ink-50"
                >
                  {button.label}
                </button>
              ))}
            <button
              type="button"
              onClick={() => setPreview((p) => !p)}
              className="ml-1 h-7 rounded-md border border-ink-200 px-2.5 text-xs font-semibold text-ink-600 transition hover:bg-ink-50"
            >
              {preview ? "Write" : "Preview"}
            </button>
          </div>
        </div>

        {preview ? (
          <div
            className="memo-body min-h-[320px] rounded-lg border border-ink-200 bg-ink-50/40 px-4 py-3"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }}
          />
        ) : (
          <textarea
            id="body"
            name="body"
            ref={bodyRef}
            required
            rows={16}
            maxLength={20000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="field-input resize-y font-mono text-[13px] leading-relaxed"
            placeholder={"## Background\n\nDescribe the matter…\n\n- Point one\n- Point two\n\n**Requested action:** …"}
          />
        )}

        {preview && <input type="hidden" name="body" value={body} />}

        <p className="field-hint">
          Markdown formatting: <code>**bold**</code>, <code>*italic*</code>, <code>## heading</code>,{" "}
          <code>- list</code>, <code>&gt; quote</code>, <code>[link](https://…)</code>.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <SubmitButton className="btn-primary" pendingLabel="Saving…">
          {submitLabel}
        </SubmitButton>
        <p className="self-center text-sm text-ink-500">
          Saved as a draft — you choose the workflow and submit on the next screen.
        </p>
      </div>
    </form>
  );
}
