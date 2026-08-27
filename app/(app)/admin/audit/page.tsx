import type { Metadata } from "next";
import Link from "next/link";
import { requireOrgAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

/** Groups event types so the filter is a short list rather than forty options. */
const EVENT_GROUPS: Record<string, string[]> = {
  Authentication: ["USER_LOGIN", "USER_LOGIN_FAILED", "USER_LOGOUT"],
  "User management": [
    "USER_CREATED",
    "USER_UPDATED",
    "USER_ACTIVATED",
    "USER_DEACTIVATED",
    "PASSWORD_CHANGED",
    "PASSWORD_RESET_REQUESTED",
    "PASSWORD_RESET_COMPLETED",
  ],
  Memos: [
    "MEMO_CREATED",
    "MEMO_MODIFIED",
    "MEMO_SUBMITTED",
    "MEMO_RESUBMITTED",
    "MEMO_DELETED",
    "MEMO_CANCELLED",
    "MEMO_EXPORTED",
  ],
  Workflow: [
    "WORKFLOW_ASSIGNED",
    "WORKFLOW_APPROVED",
    "WORKFLOW_REJECTED",
    "WORKFLOW_CHANGES_REQUESTED",
    "WORKFLOW_REVIEWED",
    "WORKFLOW_COMPLETED",
    "COMMENT_ADDED",
  ],
  Attachments: ["ATTACHMENT_UPLOADED", "ATTACHMENT_DOWNLOADED", "ATTACHMENT_DELETED"],
  Configuration: [
    "ORGANIZATION_CREATED",
    "ORGANIZATION_UPDATED",
    "DEPARTMENT_CREATED",
    "DEPARTMENT_UPDATED",
    "CATEGORY_CREATED",
    "CATEGORY_UPDATED",
    "TEMPLATE_CREATED",
    "TEMPLATE_UPDATED",
    "DELEGATION_CREATED",
    "DELEGATION_REVOKED",
  ],
};

const EVENT_TONE: Record<string, string> = {
  USER_LOGIN_FAILED: "bg-red-100 text-red-700",
  WORKFLOW_REJECTED: "bg-red-100 text-red-700",
  MEMO_DELETED: "bg-red-100 text-red-700",
  WORKFLOW_APPROVED: "bg-emerald-100 text-emerald-700",
  WORKFLOW_COMPLETED: "bg-emerald-100 text-emerald-700",
  WORKFLOW_CHANGES_REQUESTED: "bg-orange-100 text-orange-700",
};

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const user = await requireOrgAdmin();
  const params = await searchParams;

  const group = typeof params.group === "string" ? params.group : "";
  const page = Math.max(1, Number(params.page) || 1);
  const events = EVENT_GROUPS[group];

  const where = {
    organizationId: user.organizationId,
    ...(events ? { eventType: { in: events } } : {}),
  };

  const [entries, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { name: true, email: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const linkFor = (nextPage: number) =>
    `/admin/audit?${new URLSearchParams({
      ...(group ? { group } : {}),
      page: String(nextPage),
    })}`;

  return (
    <>
      <PageHeader
        title="Audit log"
        description={`${total} recorded event${total === 1 ? "" : "s"}. Records are append-only — nothing in the application can edit or delete them.`}
      />

      <form action="/admin/audit" method="get" className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="group" className="field-label">
            Event category
          </label>
          <select id="group" name="group" defaultValue={group} className="field-input">
            <option value="">All events</option>
            {Object.keys(EVENT_GROUPS).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-secondary">
          Apply
        </button>
        {group && (
          <Link href="/admin/audit" className="btn-secondary">
            Clear
          </Link>
        )}
      </form>

      {entries.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <p className="text-sm font-semibold text-ink-700">No audit records</p>
          <p className="mt-1 text-sm text-ink-500">Nothing matches this filter yet.</p>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="table-head border-b border-ink-200">
                <th className="whitespace-nowrap px-4 py-2.5">When</th>
                <th className="whitespace-nowrap px-4 py-2.5">Event</th>
                <th className="whitespace-nowrap px-4 py-2.5">User</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="whitespace-nowrap px-4 py-2.5">Entity</th>
                <th className="whitespace-nowrap px-4 py-2.5">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {entries.map((entry) => (
                <tr key={entry.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-500">
                    {formatDateTime(entry.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`badge ${EVENT_TONE[entry.eventType] ?? "bg-ink-100 text-ink-600"}`}
                    >
                      {entry.eventType.replace(/_/g, " ").toLowerCase()}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-700">
                    {entry.user?.name ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-ink-600">{entry.description}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-400">
                    {entry.entityType ?? "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-400">
                    {entry.ipAddress ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 && (
        <nav className="mt-5 flex items-center justify-between gap-3" aria-label="Pagination">
          {page > 1 ? (
            <Link href={linkFor(page - 1)} className="btn-secondary">
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          <p className="text-sm text-ink-500">
            Page {page} of {pageCount}
          </p>
          {page < pageCount ? (
            <Link href={linkFor(page + 1)} className="btn-secondary">
              Next →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
