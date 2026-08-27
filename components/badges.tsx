import type { MemoStatus, Priority, StepStatus } from "@/lib/generated/prisma/enums";
import {
  PRIORITY_CLASSES,
  PRIORITY_LABELS,
  STATUS_CLASSES,
  STATUS_LABELS,
  STEP_STATUS_LABELS,
} from "@/lib/format";

export function StatusBadge({ status }: { status: MemoStatus }) {
  return <span className={`badge ${STATUS_CLASSES[status]}`}>{STATUS_LABELS[status]}</span>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  // Urgent gets a dot as well as colour, so the distinction does not rely on
  // colour perception alone.
  return (
    <span className={`badge ${PRIORITY_CLASSES[priority]}`}>
      {priority !== "NORMAL" && (
        <span
          aria-hidden
          className={`h-1.5 w-1.5 rounded-full ${
            priority === "URGENT" ? "bg-red-600" : "bg-amber-600"
          }`}
        />
      )}
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

const STEP_CLASSES: Record<StepStatus, string> = {
  PENDING: "bg-ink-100 text-ink-500",
  ACTIVE: "bg-brand-100 text-brand-700",
  APPROVED: "bg-emerald-100 text-emerald-700",
  REJECTED: "bg-red-100 text-red-700",
  CHANGES_REQUESTED: "bg-orange-100 text-orange-700",
  REVIEWED: "bg-sky-100 text-sky-700",
  SKIPPED: "bg-ink-100 text-ink-400",
};

export function StepStatusBadge({ status }: { status: StepStatus }) {
  return <span className={`badge ${STEP_CLASSES[status]}`}>{STEP_STATUS_LABELS[status]}</span>;
}
