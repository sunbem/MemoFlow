import type { Metadata } from "next";
import { requireOrgAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { filterTerms, parseListParams } from "@/lib/filters";
import { formatDuration, STATUS_LABELS } from "@/lib/format";
import { FilterBar } from "@/components/filter-bar";
import { PageHeader, SectionTitle, StatCard } from "@/components/page-header";
import { StatusBadge } from "@/components/badges";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const user = await requireOrgAdmin();
  const params = parseListParams(await searchParams);

  // Reports are organization-wide but still tenant-scoped by construction.
  const where = { AND: [{ organizationId: user.organizationId }, ...filterTerms(params)] };

  const [
    departments,
    categories,
    total,
    byStatus,
    byDepartment,
    byCategory,
    urgent,
    pendingApprovals,
    rejected,
    changeRequests,
    completed,
  ] = await Promise.all([
    prisma.department.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.memoCategory.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.memo.count({ where }),
    prisma.memo.groupBy({ by: ["status"], where, _count: { _all: true } }),
    prisma.memo.groupBy({ by: ["departmentId"], where, _count: { _all: true } }),
    prisma.memo.groupBy({ by: ["categoryId"], where, _count: { _all: true } }),
    prisma.memo.count({ where: { AND: [where, { priority: "URGENT" }] } }),
    prisma.memo.count({ where: { AND: [where, { status: "PENDING_APPROVAL" }] } }),
    prisma.memo.count({ where: { AND: [where, { status: "REJECTED" }] } }),
    prisma.memo.count({ where: { AND: [where, { status: "CHANGES_REQUESTED" }] } }),
    // Only fully finished workflows contribute to the average duration.
    prisma.memo.findMany({
      where: {
        AND: [where, { status: { in: ["APPROVED", "REJECTED"] } }, { submittedAt: { not: null } }],
      },
      select: { submittedAt: true, completedAt: true },
    }),
  ]);

  const durations = completed
    .filter((m) => m.submittedAt && m.completedAt)
    .map((m) => m.completedAt!.getTime() - m.submittedAt!.getTime());
  const averageMs =
    durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

  const departmentName = (id: string | null) =>
    id ? (departments.find((d) => d.id === id)?.name ?? "Unknown") : "No department";
  const categoryName = (id: string | null) =>
    id ? (categories.find((c) => c.id === id)?.name ?? "Unknown") : "Uncategorised";

  const maxDepartment = Math.max(1, ...byDepartment.map((d) => d._count._all));
  const maxCategory = Math.max(1, ...byCategory.map((c) => c._count._all));

  return (
    <>
      <PageHeader
        title="Reports"
        description="Organization-wide statistics. Filters apply to every figure on this page."
      />

      <FilterBar
        action="/admin/reports"
        current={params as unknown as Record<string, string | undefined>}
        departments={departments.map((d) => ({ value: d.id, label: d.name }))}
        categories={categories.map((c) => ({ value: c.id, label: c.name }))}
      >
        <div className="min-w-[140px] flex-1">
          <label htmlFor="from" className="field-label">
            Created from
          </label>
          <input
            id="from"
            name="from"
            type="date"
            defaultValue={params.from ?? ""}
            className="field-input"
          />
        </div>
        <div className="min-w-[140px] flex-1">
          <label htmlFor="to" className="field-label">
            Created to
          </label>
          <input
            id="to"
            name="to"
            type="date"
            defaultValue={params.to ?? ""}
            className="field-input"
          />
        </div>
      </FilterBar>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Memos in range" value={total} />
        <StatCard label="Urgent memos" value={urgent} tone={urgent > 0 ? "danger" : "default"} />
        <StatCard label="Pending approvals" value={pendingApprovals} tone="warn" />
        <StatCard label="Change requests" value={changeRequests} />
        <StatCard label="Rejected" value={rejected} tone="danger" />
        <StatCard
          label="Completed workflows"
          value={durations.length}
          tone="good"
          hint="Approved or rejected"
        />
        <StatCard
          label="Average completion time"
          value={formatDuration(averageMs)}
          hint="From submission to final decision"
        />
        <StatCard
          label="Still in flight"
          value={
            (byStatus.find((s) => s.status === "PENDING_APPROVAL")?._count._all ?? 0) +
            (byStatus.find((s) => s.status === "PENDING_REVIEW")?._count._all ?? 0)
          }
          tone="brand"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card p-5">
          <SectionTitle>Memos by status</SectionTitle>
          {byStatus.length === 0 ? (
            <p className="text-sm text-ink-500">No memos in this range.</p>
          ) : (
            <ul className="space-y-2.5">
              {byStatus
                .slice()
                .sort((a, b) => b._count._all - a._count._all)
                .map((row) => (
                  <li key={row.status} className="flex items-center justify-between gap-3">
                    <StatusBadge status={row.status} />
                    <span className="text-sm font-bold tabular-nums text-ink-800">
                      {row._count._all}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <SectionTitle>Memos by department</SectionTitle>
          <BarList
            rows={byDepartment.map((d) => ({
              label: departmentName(d.departmentId),
              count: d._count._all,
            }))}
            max={maxDepartment}
          />
        </section>

        <section className="card p-5">
          <SectionTitle>Memos by category</SectionTitle>
          <BarList
            rows={byCategory.map((c) => ({
              label: categoryName(c.categoryId),
              count: c._count._all,
            }))}
            max={maxCategory}
          />
        </section>
      </div>

      <p className="mt-6 text-xs text-ink-400">
        Status labels: {Object.values(STATUS_LABELS).join(" · ")}
      </p>
    </>
  );
}

function BarList({ rows, max }: { rows: { label: string; count: number }[]; max: number }) {
  if (rows.length === 0) return <p className="text-sm text-ink-500">No memos in this range.</p>;

  return (
    <ul className="space-y-3">
      {rows
        .slice()
        .sort((a, b) => b.count - a.count)
        .map((row) => (
          <li key={row.label}>
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="truncate text-sm text-ink-700">{row.label}</span>
              <span className="text-sm font-bold tabular-nums text-ink-800">{row.count}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-ink-100">
              <div
                className="h-full rounded-full bg-brand-500"
                style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }}
              />
            </div>
          </li>
        ))}
    </ul>
  );
}
