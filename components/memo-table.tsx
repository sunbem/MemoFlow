import Link from "next/link";
import { PriorityBadge, StatusBadge } from "@/components/badges";
import { formatAge, formatDateTime } from "@/lib/format";
import { currentParticipant, type MemoListItem } from "@/lib/queries";

type Column =
  | "number"
  | "subject"
  | "author"
  | "department"
  | "category"
  | "priority"
  | "status"
  | "current"
  | "submitted"
  | "lastActivity"
  | "requiredAction"
  | "age";

export function MemoTable({
  memos,
  columns,
  emptyTitle,
  emptyHint,
  currentUserIds = [],
}: {
  memos: MemoListItem[];
  columns: Column[];
  emptyTitle: string;
  emptyHint?: string;
  /** Ids counted as "you" when working out the required action. */
  currentUserIds?: string[];
}) {
  if (memos.length === 0) {
    return (
      <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-ink-100 text-ink-400">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="h-5 w-5">
            <path d="M6 3h9l4 4v14H6z" strokeLinejoin="round" />
            <path d="M15 3v5h4" strokeLinejoin="round" />
          </svg>
        </div>
        <p className="text-sm font-semibold text-ink-700">{emptyTitle}</p>
        {emptyHint && <p className="mt-1 max-w-sm text-sm text-ink-500">{emptyHint}</p>}
      </div>
    );
  }

  const headings: Record<Column, string> = {
    number: "Memo no.",
    subject: "Subject",
    author: "Sender",
    department: "Department",
    category: "Category",
    priority: "Priority",
    status: "Status",
    current: "With",
    submitted: "Submitted",
    lastActivity: "Last activity",
    requiredAction: "Required action",
    age: "Pending",
  };

  const requiredAction = (memo: MemoListItem) => {
    const step = memo.workflowSteps.find(
      (s) => s.status === "ACTIVE" && currentUserIds.includes(s.assigneeId),
    );
    if (!step) return "—";
    const onBehalf = step.assigneeId !== currentUserIds[0] ? " (delegated)" : "";
    return `${step.stepType === "REVIEW" ? "Review" : "Approve or reject"}${onBehalf}`;
  };

  const cell = (memo: MemoListItem, column: Column) => {
    switch (column) {
      case "number":
        return <span className="font-mono text-xs font-semibold text-ink-700">{memo.memoNumber}</span>;
      case "subject":
        return (
          <Link
            href={`/memos/${memo.id}`}
            className="font-semibold text-ink-900 hover:text-brand-600 hover:underline"
          >
            {memo.subject}
          </Link>
        );
      case "author":
        return memo.author.name;
      case "department":
        return memo.department?.name ?? "—";
      case "category":
        return memo.category?.name ?? "—";
      case "priority":
        return <PriorityBadge priority={memo.priority} />;
      case "status":
        return <StatusBadge status={memo.status} />;
      case "current":
        return currentParticipant(memo);
      case "submitted":
        return formatDateTime(memo.submittedAt);
      case "lastActivity":
        return formatDateTime(memo.lastActivityAt);
      case "requiredAction":
        return <span className="font-medium text-ink-700">{requiredAction(memo)}</span>;
      case "age":
        return formatAge(memo.lastActivityAt);
    }
  };

  return (
    <>
      {/* Table on wide screens */}
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="table-head border-b border-ink-200">
              {columns.map((c) => (
                <th key={c} className="whitespace-nowrap px-4 py-2.5">
                  {headings[c]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {memos.map((memo) => (
              <tr key={memo.id} className="transition hover:bg-ink-50/60">
                {columns.map((c) => (
                  <td
                    key={c}
                    className={`px-4 py-3 align-middle text-ink-600 ${
                      c === "subject" ? "min-w-[220px]" : "whitespace-nowrap"
                    }`}
                  >
                    {cell(memo, c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stacked cards on phones */}
      <ul className="space-y-3 md:hidden">
        {memos.map((memo) => (
          <li key={memo.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <Link href={`/memos/${memo.id}`} className="font-semibold text-ink-900">
                {memo.subject}
              </Link>
              <PriorityBadge priority={memo.priority} />
            </div>
            <p className="mt-1 font-mono text-xs text-ink-500">{memo.memoNumber}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={memo.status} />
              <span className="text-xs text-ink-500">
                {memo.department?.name ?? "No department"}
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-ink-100 pt-3 text-xs">
              {columns
                .filter((c) => !["subject", "number", "priority", "status"].includes(c))
                .map((c) => (
                  <div key={c} className="contents">
                    <dt className="text-ink-500">{headings[c]}</dt>
                    <dd className="text-right text-ink-700">{cell(memo, c)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
