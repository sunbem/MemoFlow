"use client";

import { useActionState, useState } from "react";
import { workflowAction } from "@/app/(app)/memos/actions";
import { Alert, SubmitButton, useRefreshOnSuccess } from "@/components/form";
import { emptyFormState } from "@/lib/forms";
import type { StepType } from "@/lib/generated/prisma/enums";

type Choice = {
  value: "APPROVE" | "REJECT" | "REQUEST_CHANGES" | "COMPLETE_REVIEW";
  label: string;
  hint: string;
  className: string;
  commentRequired: boolean;
};

const APPROVAL_CHOICES: Choice[] = [
  {
    value: "APPROVE",
    label: "Approve",
    hint: "The memo moves to the next participant, or completes if you are last.",
    className: "btn-success",
    commentRequired: false,
  },
  {
    value: "REQUEST_CHANGES",
    label: "Request changes",
    hint: "The memo goes back to the author for revision and resubmission.",
    className: "btn-secondary",
    commentRequired: true,
  },
  {
    value: "REJECT",
    label: "Reject",
    hint: "The workflow ends here and the memo is marked rejected.",
    className: "btn-danger",
    commentRequired: true,
  },
];

const REVIEW_CHOICES: Choice[] = [
  {
    value: "COMPLETE_REVIEW",
    label: "Complete review",
    hint: "Marks your review done and forwards the memo to the next participant.",
    className: "btn-primary",
    commentRequired: false,
  },
  {
    value: "REQUEST_CHANGES",
    label: "Request changes",
    hint: "The memo goes back to the author for revision and resubmission.",
    className: "btn-secondary",
    commentRequired: true,
  },
];

export function WorkflowActions({
  memoId,
  stepType,
  onBehalfOf,
}: {
  memoId: string;
  stepType: StepType;
  onBehalfOf: string | null;
}) {
  const [state, action] = useActionState(workflowAction, emptyFormState);
  useRefreshOnSuccess(state);

  const choices = stepType === "REVIEW" ? REVIEW_CHOICES : APPROVAL_CHOICES;
  const [selected, setSelected] = useState<Choice>(choices[0]!);

  return (
    <div className="card border-brand-200 bg-brand-50/40 p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-brand-700">
        It is your turn to act
      </h2>
      {onBehalfOf && (
        <p className="mt-1 text-sm text-brand-700">
          You are acting as a delegate for <strong>{onBehalfOf}</strong>. Both names are recorded.
        </p>
      )}

      {state.error && (
        <div className="mt-4">
          <Alert tone="error">{state.error}</Alert>
        </div>
      )}
      {state.success && (
        <div className="mt-4">
          <Alert tone="success">{state.success}</Alert>
        </div>
      )}

      <form action={action} className="mt-4 space-y-4">
        <input type="hidden" name="memoId" value={memoId} />
        <input type="hidden" name="action" value={selected.value} />

        <fieldset>
          <legend className="field-label">Decision</legend>
          <div className="flex flex-wrap gap-2">
            {choices.map((choice) => (
              <button
                key={choice.value}
                type="button"
                onClick={() => setSelected(choice)}
                aria-pressed={selected.value === choice.value}
                className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${
                  selected.value === choice.value
                    ? "border-brand-500 bg-white text-brand-700 ring-2 ring-brand-200"
                    : "border-ink-200 bg-white text-ink-600 hover:border-ink-300"
                }`}
              >
                {choice.label}
              </button>
            ))}
          </div>
          <p className="field-hint">{selected.hint}</p>
        </fieldset>

        <div>
          <label htmlFor="comment" className="field-label">
            Comment{" "}
            {selected.commentRequired ? (
              <span className="text-red-600">(required)</span>
            ) : (
              <span className="font-normal text-ink-400">(optional)</span>
            )}
          </label>
          <textarea
            id="comment"
            name="comment"
            rows={3}
            required={selected.commentRequired}
            maxLength={2000}
            className="field-input resize-y"
            placeholder={
              selected.value === "REJECT"
                ? "Explain why this memo is being rejected…"
                : selected.value === "REQUEST_CHANGES"
                  ? "Explain what needs to change…"
                  : "Add a note for the record…"
            }
          />
        </div>

        <SubmitButton className={selected.className} pendingLabel="Recording…">
          {selected.label}
        </SubmitButton>
      </form>
    </div>
  );
}
