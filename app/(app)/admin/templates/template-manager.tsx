"use client";

import { useActionState, useState } from "react";
import { saveTemplateAction, toggleTemplateAction } from "../actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import { SectionTitle } from "@/components/page-header";
import type { StepType } from "@/lib/generated/prisma/enums";

type TemplateStep = { label: string; stepType: StepType };
type Template = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  steps: TemplateStep[];
};

export function TemplateManager({ templates }: { templates: Template[] }) {
  const [saveState, save] = useActionState(saveTemplateAction, emptyFormState);
  const [toggleState, toggle] = useActionState(toggleTemplateAction, emptyFormState);

  const [editing, setEditing] = useState<Template | null>(null);
  const [steps, setSteps] = useState<TemplateStep[]>([{ label: "", stepType: "APPROVAL" }]);

  useRefreshOnSuccess(saveState);
  useRefreshOnSuccess(toggleState);

  const startEdit = (template: Template | null) => {
    setEditing(template);
    setSteps(
      template && template.steps.length > 0
        ? template.steps.map((s) => ({ ...s }))
        : [{ label: "", stepType: "APPROVAL" }],
    );
  };

  const updateStep = (index: number, patch: Partial<TemplateStep>) =>
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  const move = (index: number, delta: number) =>
    setSteps((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });

  const usableSteps = steps.filter((s) => s.label.trim());
  const payload = JSON.stringify(
    usableSteps.map((s) => ({ label: s.label.trim(), stepType: s.stepType })),
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <section className="card h-fit p-6">
        <SectionTitle>{editing ? "Edit template" : "New template"}</SectionTitle>

        <form key={editing?.id ?? "new"} action={save} className="space-y-4">
          {saveState.error && <Alert tone="error">{saveState.error}</Alert>}
          {saveState.success && <Alert tone="success">{saveState.success}</Alert>}

          {editing && <input type="hidden" name="templateId" value={editing.id} />}
          <input type="hidden" name="steps" value={payload} />

          <div>
            <label htmlFor="name" className="field-label">
              Template name
            </label>
            <input
              id="name"
              name="name"
              required
              maxLength={100}
              defaultValue={editing?.name ?? ""}
              className="field-input"
              placeholder="Purchase Request"
            />
          </div>

          <div>
            <label htmlFor="description" className="field-label">
              Description <span className="font-normal text-ink-400">(optional)</span>
            </label>
            <input
              id="description"
              name="description"
              maxLength={300}
              defaultValue={editing?.description ?? ""}
              className="field-input"
              placeholder="Employee → Department Head → Finance → Director"
            />
          </div>

          <div>
            <p className="field-label">Positions in order</p>
            <ol className="space-y-2">
              {steps.map((step, index) => (
                <li key={index} className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[11px] font-bold text-white">
                    {index + 1}
                  </span>
                  <input
                    value={step.label}
                    onChange={(e) => updateStep(index, { label: e.target.value })}
                    maxLength={80}
                    placeholder="Department Head"
                    aria-label={`Label for position ${index + 1}`}
                    className="field-input min-w-0 flex-1"
                  />
                  <select
                    value={step.stepType}
                    onChange={(e) => updateStep(index, { stepType: e.target.value as StepType })}
                    aria-label={`Type for position ${index + 1}`}
                    className="field-input w-[130px] shrink-0"
                  >
                    <option value="APPROVAL">Approve</option>
                    <option value="REVIEW">Review</option>
                  </select>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move position ${index + 1} up`}
                      className="rounded-md border border-ink-200 px-1.5 py-1 text-xs text-ink-500 hover:bg-ink-50 disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === steps.length - 1}
                      aria-label={`Move position ${index + 1} down`}
                      className="rounded-md border border-ink-200 px-1.5 py-1 text-xs text-ink-500 hover:bg-ink-50 disabled:opacity-40"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSteps((prev) =>
                          prev.length === 1 ? prev : prev.filter((_, i) => i !== index),
                        )
                      }
                      disabled={steps.length === 1}
                      aria-label={`Remove position ${index + 1}`}
                      className="rounded-md border border-ink-200 px-1.5 py-1 text-xs text-ink-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              ))}
            </ol>

            <button
              type="button"
              onClick={() => setSteps((prev) => [...prev, { label: "", stepType: "APPROVAL" }])}
              disabled={steps.length >= 12}
              className="btn-secondary btn-sm mt-3"
            >
              + Add position
            </button>
          </div>

          <div className="flex gap-2 border-t border-ink-100 pt-4">
            <SubmitButton
              className="btn-primary"
              disabled={usableSteps.length === 0}
              pendingLabel="Saving…"
            >
              {editing ? "Save changes" : "Create template"}
            </SubmitButton>
            {editing && (
              <button type="button" onClick={() => startEdit(null)} className="btn-secondary">
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section>
        {toggleState.error && (
          <div className="mb-4">
            <Alert tone="error">{toggleState.error}</Alert>
          </div>
        )}

        <ul className="space-y-3">
          {templates.map((template) => (
            <li
              key={template.id}
              className={`card p-4 ${template.isActive ? "" : "border-dashed bg-ink-50/60"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                    {template.name}
                    {!template.isActive && (
                      <span className="badge bg-ink-200 text-ink-600">Inactive</span>
                    )}
                  </p>
                  {template.description && (
                    <p className="mt-1 text-sm text-ink-500">{template.description}</p>
                  )}
                  <ol className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {template.steps.map((step, index) => (
                      <li key={index} className="flex items-center gap-1.5">
                        <span
                          className={`badge ${
                            step.stepType === "REVIEW"
                              ? "bg-sky-100 text-sky-700"
                              : "bg-ink-100 text-ink-700"
                          }`}
                        >
                          {step.label}
                        </span>
                        {index < template.steps.length - 1 && (
                          <span aria-hidden className="text-ink-300">
                            →
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(template)}
                    className="btn-secondary btn-sm"
                  >
                    Edit
                  </button>
                  <form action={toggle}>
                    <input type="hidden" name="templateId" value={template.id} />
                    <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
                      {template.isActive ? "Deactivate" : "Reactivate"}
                    </SubmitButton>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
