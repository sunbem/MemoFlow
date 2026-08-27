"use client";

import { useActionState, useState } from "react";
import { submitMemoAction } from "@/app/(app)/memos/actions";
import { Alert, SubmitButton } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import type { StepType } from "@/lib/generated/prisma/enums";

export type PickableUser = {
  id: string;
  name: string;
  designation: string | null;
  departmentName: string | null;
};

export type PickableTemplate = {
  id: string;
  name: string;
  description: string | null;
  steps: { label: string; stepType: StepType }[];
};

type Row = { key: string; userId: string; stepType: StepType; label: string };

let rowCounter = 0;
const newRow = (partial: Partial<Row> = {}): Row => ({
  key: `row-${rowCounter++}`,
  userId: "",
  stepType: "APPROVAL",
  label: "",
  ...partial,
});

/**
 * Builds the ordered participant sequence for a memo (spec sections 4 and 15).
 * A template fills in the positions and their labels; the author then assigns
 * a real user to each one. A fully custom sequence is equally valid.
 */
export function WorkflowBuilder({
  memoId,
  users,
  templates,
  initialRows,
  isResubmission,
}: {
  memoId: string;
  users: PickableUser[];
  templates: PickableTemplate[];
  initialRows?: { userId: string; stepType: StepType; label: string }[];
  isResubmission: boolean;
}) {
  const [state, action] = useActionState(submitMemoAction, emptyFormState);
  const [rows, setRows] = useState<Row[]>(
    initialRows?.length ? initialRows.map((r) => newRow(r)) : [newRow()],
  );
  const [templateId, setTemplateId] = useState("");

  const update = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const removeRow = (key: string) =>
    setRows((prev) => (prev.length === 1 ? prev : prev.filter((r) => r.key !== key)));

  const move = (index: number, delta: number) =>
    setRows((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const template = templates.find((t) => t.id === id);
    if (!template) return;
    setRows(
      template.steps.map((step) => newRow({ label: step.label, stepType: step.stepType })),
    );
  };

  // Duplicate participants are rejected server-side; flag them here too so the
  // author does not have to submit to find out.
  const chosen = rows.map((r) => r.userId).filter(Boolean);
  const hasDuplicate = new Set(chosen).size !== chosen.length;
  const incomplete = rows.some((r) => !r.userId);

  const payload = JSON.stringify(
    rows
      .filter((r) => r.userId)
      .map((r) => ({
        userId: r.userId,
        stepType: r.stepType,
        label: r.label.trim() || null,
      })),
  );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="memoId" value={memoId} />
      <input type="hidden" name="participants" value={payload} />

      {state.error && <Alert tone="error">{state.error}</Alert>}

      {isResubmission && (
        <Alert tone="info">
          Resubmitting restarts the workflow at the first participant, because the memo has changed
          since the earlier decisions were made. Every previous decision stays in the history.
        </Alert>
      )}

      {templates.length > 0 && (
        <div>
          <label htmlFor="template" className="field-label">
            Start from a workflow template <span className="font-normal text-ink-400">(optional)</span>
          </label>
          <select
            id="template"
            value={templateId}
            onChange={(e) => applyTemplate(e.target.value)}
            className="field-input"
          >
            <option value="">Custom workflow</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.description ? ` — ${t.description}` : ""}
              </option>
            ))}
          </select>
          <p className="field-hint">
            A template fills in the positions; you still choose who fills each one.
          </p>
        </div>
      )}

      <div>
        <p className="field-label">Approval sequence</p>
        <ol className="space-y-2.5">
          {rows.map((row, index) => (
            <li
              key={row.key}
              className="rounded-xl border border-ink-200 bg-white p-3.5 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[11px] font-bold text-white">
                  {index + 1}
                </span>
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                  Step {index + 1}
                </span>
                <div className="ml-auto flex gap-1">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={`Move step ${index + 1} up`}
                    className="rounded-md border border-ink-200 px-2 py-1 text-xs text-ink-500 transition hover:bg-ink-50 disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === rows.length - 1}
                    aria-label={`Move step ${index + 1} down`}
                    className="rounded-md border border-ink-200 px-2 py-1 text-xs text-ink-500 transition hover:bg-ink-50 disabled:opacity-40"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    disabled={rows.length === 1}
                    aria-label={`Remove step ${index + 1}`}
                    className="rounded-md border border-ink-200 px-2 py-1 text-xs text-ink-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-[2fr_1fr_1fr]">
                <div>
                  <label className="sr-only" htmlFor={`user-${row.key}`}>
                    Participant for step {index + 1}
                  </label>
                  <select
                    id={`user-${row.key}`}
                    value={row.userId}
                    onChange={(e) => update(row.key, { userId: e.target.value })}
                    className="field-input"
                  >
                    <option value="">Choose a participant…</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                        {u.designation ? ` — ${u.designation}` : ""}
                        {u.departmentName ? ` (${u.departmentName})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="sr-only" htmlFor={`type-${row.key}`}>
                    Step type for step {index + 1}
                  </label>
                  <select
                    id={`type-${row.key}`}
                    value={row.stepType}
                    onChange={(e) => update(row.key, { stepType: e.target.value as StepType })}
                    className="field-input"
                  >
                    <option value="APPROVAL">Must approve</option>
                    <option value="REVIEW">Review only</option>
                  </select>
                </div>

                <div>
                  <label className="sr-only" htmlFor={`label-${row.key}`}>
                    Position label for step {index + 1}
                  </label>
                  <input
                    id={`label-${row.key}`}
                    value={row.label}
                    onChange={(e) => update(row.key, { label: e.target.value })}
                    maxLength={80}
                    placeholder="Role, e.g. Finance"
                    className="field-input"
                  />
                </div>
              </div>
            </li>
          ))}
        </ol>

        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, newRow()])}
          disabled={rows.length >= 12}
          className="btn-secondary btn-sm mt-3"
        >
          + Add step
        </button>
      </div>

      {hasDuplicate && (
        <Alert tone="error">The same person appears more than once in the sequence.</Alert>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 pt-4">
        <SubmitButton
          className="btn-primary"
          disabled={incomplete || hasDuplicate}
          pendingLabel="Submitting…"
        >
          {isResubmission ? "Resubmit memo" : "Submit memo"}
        </SubmitButton>
        {incomplete && (
          <p className="text-xs text-ink-500">Assign a participant to every step first.</p>
        )}
      </div>
    </form>
  );
}
