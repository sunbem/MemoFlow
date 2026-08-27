import type { MemoStatus, Priority } from "./generated/prisma/enums";

/**
 * Query-parameter parsing for the list and search screens.
 *
 * Values arriving from the URL are matched against known enum members rather
 * than passed through, so a hand-edited query string cannot smuggle anything
 * into the Prisma filter.
 */

const STATUSES: MemoStatus[] = [
  "DRAFT",
  "SUBMITTED",
  "PENDING_REVIEW",
  "PENDING_APPROVAL",
  "CHANGES_REQUESTED",
  "REJECTED",
  "APPROVED",
  "CANCELLED",
];

const PRIORITIES: Priority[] = ["NORMAL", "HIGH", "URGENT"];

export type ListParams = {
  q?: string;
  status?: MemoStatus;
  priority?: Priority;
  departmentId?: string;
  categoryId?: string;
  authorId?: string;
  from?: string;
  to?: string;
  sort: string;
};

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export function parseListParams(
  params: Record<string, string | string[] | undefined>,
): ListParams {
  const status = single(params.status);
  const priority = single(params.priority);

  return {
    q: single(params.q)?.slice(0, 200),
    status: STATUSES.includes(status as MemoStatus) ? (status as MemoStatus) : undefined,
    priority: PRIORITIES.includes(priority as Priority) ? (priority as Priority) : undefined,
    departmentId: single(params.departmentId)?.slice(0, 40),
    categoryId: single(params.categoryId)?.slice(0, 40),
    authorId: single(params.authorId)?.slice(0, 40),
    from: single(params.from),
    to: single(params.to),
    sort: single(params.sort) ?? "recent",
  };
}

/** Turns parsed parameters into extra Prisma `where` terms. */
export function filterTerms(params: ListParams): object[] {
  const terms: object[] = [];

  if (params.status) terms.push({ status: params.status });
  if (params.priority) terms.push({ priority: params.priority });
  if (params.departmentId) terms.push({ departmentId: params.departmentId });
  if (params.categoryId) terms.push({ categoryId: params.categoryId });
  if (params.authorId) terms.push({ authorId: params.authorId });

  if (params.from) {
    const from = new Date(params.from);
    if (!Number.isNaN(from.getTime())) terms.push({ createdAt: { gte: from } });
  }
  if (params.to) {
    const to = new Date(params.to);
    if (!Number.isNaN(to.getTime())) {
      // Treat the end of the range as inclusive of the whole day.
      to.setHours(23, 59, 59, 999);
      terms.push({ createdAt: { lte: to } });
    }
  }

  if (params.q) {
    // `mode: insensitive` maps to ILIKE. Prisma parameterises the value, so
    // the search box cannot be used for SQL injection (spec section 21.15).
    const contains = params.q;
    terms.push({
      OR: [
        { memoNumber: { contains, mode: "insensitive" as const } },
        { subject: { contains, mode: "insensitive" as const } },
        { body: { contains, mode: "insensitive" as const } },
        { author: { name: { contains, mode: "insensitive" as const } } },
      ],
    });
  }

  return terms;
}

export const SORT_OPTIONS = [
  { value: "recent", label: "Latest activity" },
  { value: "oldest", label: "Oldest activity" },
  { value: "priority", label: "Priority" },
  { value: "submitted", label: "Date submitted" },
  { value: "subject", label: "Subject A–Z" },
];

export function orderByFor(sort: string) {
  switch (sort) {
    case "oldest":
      return [{ lastActivityAt: "asc" as const }];
    case "priority":
      // Enum order in the schema is NORMAL, HIGH, URGENT, so descending puts
      // urgent first.
      return [{ priority: "desc" as const }, { lastActivityAt: "desc" as const }];
    case "submitted":
      return [{ submittedAt: "desc" as const }];
    case "subject":
      return [{ subject: "asc" as const }];
    default:
      return [{ lastActivityAt: "desc" as const }];
  }
}
