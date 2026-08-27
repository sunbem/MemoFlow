import { formatDateTime } from "@/lib/format";
import type { AccessibleMemo } from "@/lib/tenant";

type TimelineEvent = {
  at: Date;
  actor: string;
  action: string;
  comment?: string | null;
  tone: "neutral" | "good" | "bad" | "warn" | "info";
};

const TONE_DOT = {
  neutral: "bg-ink-300",
  good: "bg-emerald-500",
  bad: "bg-red-500",
  warn: "bg-orange-500",
  info: "bg-brand-500",
};

/**
 * Chronological history of the memo (spec section 7).
 *
 * Built from the memo's own records — versions, workflow step decisions and
 * comments — rather than from the audit log, so it shows exactly the events
 * that shaped this document and nothing else.
 */
export function MemoTimeline({ memo }: { memo: AccessibleMemo }) {
  const events: TimelineEvent[] = [];

  events.push({
    at: memo.createdAt,
    actor: memo.author.name,
    action: `created memo ${memo.memoNumber}`,
    tone: "neutral",
  });

  if (memo.submittedAt) {
    events.push({
      at: memo.submittedAt,
      actor: memo.author.name,
      action: "submitted the memo into the workflow",
      tone: "info",
    });
  }

  // Versions after the first mark a revision following a change request.
  for (const version of memo.versions) {
    if (version.versionNumber === 1) continue;
    events.push({
      at: version.createdAt,
      actor: version.editedBy.name,
      action: `revised the memo (version ${version.versionNumber})`,
      tone: "warn",
    });
  }

  for (const step of memo.workflowSteps) {
    if (!step.actedAt) continue;
    const actorName = step.actedBy
      ? `${step.actedBy.name} on behalf of ${step.assignee.name}`
      : step.assignee.name;

    const detail =
      step.status === "APPROVED"
        ? { action: "approved the memo", tone: "good" as const }
        : step.status === "REJECTED"
          ? { action: "rejected the memo", tone: "bad" as const }
          : step.status === "CHANGES_REQUESTED"
            ? { action: "requested changes", tone: "warn" as const }
            : { action: "completed their review", tone: "info" as const };

    events.push({
      at: step.actedAt,
      actor: actorName,
      action: `${detail.action} at step ${step.position + 1}`,
      comment: step.comment,
      tone: detail.tone,
    });
  }

  // Free-standing discussion comments; approval and rejection comments are
  // already carried on their step above.
  for (const comment of memo.comments) {
    if (comment.type !== "GENERAL") continue;
    events.push({
      at: comment.createdAt,
      actor: comment.onBehalfOf
        ? `${comment.author.name} on behalf of ${comment.onBehalfOf.name}`
        : comment.author.name,
      action: "added a comment",
      comment: comment.body,
      tone: "neutral",
    });
  }

  if (memo.completedAt) {
    const closing =
      memo.status === "APPROVED"
        ? { action: "workflow completed — memo fully approved", tone: "good" as const }
        : memo.status === "REJECTED"
          ? { action: "workflow terminated — memo rejected", tone: "bad" as const }
          : { action: "memo cancelled", tone: "neutral" as const };

    events.push({
      at: memo.completedAt,
      actor: memo.finalApprover?.name ?? "System",
      action: closing.action,
      tone: closing.tone,
    });
  }

  events.sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <ol className="relative space-y-5 pl-6">
      {/* the connecting rail */}
      <span className="absolute left-[5px] top-1.5 bottom-1.5 w-px bg-ink-200" aria-hidden />

      {events.map((event, index) => (
        <li key={index} className="relative">
          <span
            className={`absolute -left-6 top-1.5 h-[11px] w-[11px] rounded-full ring-2 ring-white ${TONE_DOT[event.tone]}`}
            aria-hidden
          />
          <p className="text-sm text-ink-800">
            <span className="font-semibold text-ink-900">{event.actor}</span> {event.action}
          </p>
          <p className="mt-0.5 text-xs text-ink-400">{formatDateTime(event.at)}</p>
          {event.comment && (
            <p className="mt-2 rounded-lg border border-ink-200 bg-ink-50 px-3 py-2 text-sm text-ink-700">
              {event.comment}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
