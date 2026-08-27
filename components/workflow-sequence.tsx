import { StepStatusBadge } from "@/components/badges";
import { formatDateTime, STEP_TYPE_LABELS } from "@/lib/format";
import type { AccessibleMemo } from "@/lib/tenant";

/**
 * The ordered workflow, showing completed steps, the current step, future
 * steps, who is responsible and what they did (spec section 4.2).
 */
export function WorkflowSequence({ memo }: { memo: AccessibleMemo }) {
  if (memo.workflowSteps.length === 0) {
    return (
      <p className="text-sm text-ink-500">
        No workflow has been defined yet. Submitting this memo is where you choose the sequence of
        participants.
      </p>
    );
  }

  return (
    <ol className="space-y-3">
      {memo.workflowSteps.map((step) => {
        const isCurrent = step.status === "ACTIVE";
        const isDone = ["APPROVED", "REVIEWED", "REJECTED", "CHANGES_REQUESTED"].includes(
          step.status,
        );

        return (
          <li
            key={step.id}
            className={`rounded-xl border p-4 transition ${
              isCurrent
                ? "border-brand-300 bg-brand-50/60 ring-1 ring-brand-200"
                : isDone
                  ? "border-ink-200 bg-white"
                  : "border-dashed border-ink-200 bg-ink-50/50"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isCurrent
                      ? "bg-brand-600 text-white"
                      : isDone
                        ? "bg-ink-800 text-white"
                        : "bg-ink-200 text-ink-500"
                  }`}
                >
                  {step.position + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink-900">
                    {step.assignee.name}
                    {step.label && (
                      <span className="ml-2 font-normal text-ink-500">· {step.label}</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {step.assignee.designation || step.assignee.email} ·{" "}
                    {STEP_TYPE_LABELS[step.stepType]} step
                  </p>
                </div>
              </div>
              <StepStatusBadge status={step.status} />
            </div>

            {step.actedAt && (
              <div className="mt-3 border-t border-ink-100 pt-3">
                <p className="text-xs text-ink-500">
                  {step.actedBy ? (
                    <>
                      Acted by <span className="font-medium text-ink-700">{step.actedBy.name}</span>{" "}
                      as delegate ·{" "}
                    </>
                  ) : null}
                  {formatDateTime(step.actedAt)}
                </p>
                {step.comment && (
                  <p className="mt-2 rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-700">
                    {step.comment}
                  </p>
                )}
              </div>
            )}

            {isCurrent && (
              <p className="mt-3 border-t border-brand-200/70 pt-3 text-xs font-semibold text-brand-700">
                Waiting on {step.assignee.name} to{" "}
                {step.stepType === "REVIEW" ? "complete their review" : "approve or reject"}.
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
