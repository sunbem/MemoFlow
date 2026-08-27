import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { activeDelegatorIdsFor } from "@/lib/delegation";
import { getInboxMemos, getMyMemos, inboxWhere, listMemos } from "@/lib/queries";
import { visibleMemoWhere } from "@/lib/tenant";
import { formatDateTime } from "@/lib/format";
import { MemoTable } from "@/components/memo-table";
import { PageHeader, SectionTitle, StatCard } from "@/components/page-header";
import { StatusBadge } from "@/components/badges";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const params = await searchParams;

  const visible = await visibleMemoWhere(user);
  const inbox = await inboxWhere(user);
  const delegatorIds = await activeDelegatorIdsFor(user);

  const [
    inboxMemos,
    myMemos,
    recentCompleted,
    urgentMemos,
    pendingApprovals,
    pendingReviews,
    statusCounts,
    myInFlight,
    recentActivity,
    adminStats,
  ] = await Promise.all([
    getInboxMemos(user, 8),
    getMyMemos(user, 5),
    listMemos({ AND: [visible, { status: { in: ["APPROVED", "REJECTED"] } }] }, 5),
    listMemos(
      {
        AND: [
          visible,
          { priority: "URGENT" },
          { status: { in: ["PENDING_APPROVAL", "PENDING_REVIEW", "CHANGES_REQUESTED"] } },
        ],
      },
      5,
    ),
    prisma.memo.count({ where: { AND: [inbox, { status: "PENDING_APPROVAL" }] } }),
    prisma.memo.count({ where: { AND: [inbox, { status: "PENDING_REVIEW" }] } }),
    prisma.memo.groupBy({
      by: ["status"],
      where: visible,
      _count: { _all: true },
    }),
    // Memos this user authored that are still moving through a workflow.
    prisma.memo.count({
      where: {
        organizationId: user.organizationId,
        authorId: user.id,
        status: { in: ["PENDING_APPROVAL", "PENDING_REVIEW", "CHANGES_REQUESTED"] },
      },
    }),
    prisma.auditLog.findMany({
      where: {
        organizationId: user.organizationId,
        ...(user.role === "ORG_ADMIN" ? {} : { userId: user.id }),
      },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { user: { select: { name: true } } },
    }),
    user.role === "ORG_ADMIN" ? loadAdminStats(user.organizationId) : Promise.resolve(null),
  ]);

  const countFor = (status: string) =>
    statusCounts.find((s) => s.status === status)?._count._all ?? 0;

  return (
    <>
      <PageHeader
        title={`Good to see you, ${user.name.split(" ")[0]}`}
        description={`${user.organizationName} · ${
          user.role === "ORG_ADMIN" ? "Organization administrator" : user.designation || "Member"
        }`}
        actions={
          <Link href="/memos/new" className="btn-primary">
            New memo
          </Link>
        }
      />

      {params.error === "admin-only" && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          That area is restricted to organization administrators.
        </div>
      )}

      {delegatorIds.length > 0 && (
        <div className="mb-6 rounded-lg border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-sm text-brand-700">
          You are currently acting as a delegate for {delegatorIds.length} colleague
          {delegatorIds.length === 1 ? "" : "s"}. Their pending items appear in your inbox.
        </div>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Awaiting your action"
          value={inboxMemos.length}
          hint="In your inbox now"
          tone={inboxMemos.length > 0 ? "brand" : "default"}
          href="/inbox"
        />
        <StatCard label="Pending approvals" value={pendingApprovals} hint="You must approve or reject" tone="warn" />
        <StatCard label="Pending reviews" value={pendingReviews} hint="You must complete a review" />
        <StatCard
          label="Your memos in flight"
          value={myInFlight}
          hint="Submitted by you, not yet closed"
          href="/memos"
        />
      </div>

      {adminStats && (
        <section className="mb-8">
          <SectionTitle
            action={
              <Link href="/admin/reports" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                Full reports →
              </Link>
            }
          >
            Organization overview
          </SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Users" value={adminStats.users} hint={`${adminStats.activeUsers} active`} href="/admin/users" />
            <StatCard label="Departments" value={adminStats.departments} href="/admin/departments" />
            <StatCard label="Total memos" value={adminStats.memos} />
            <StatCard label="Pending workflows" value={adminStats.pending} tone="warn" />
            <StatCard label="Completed workflows" value={adminStats.completed} tone="good" />
            <StatCard label="Rejected workflows" value={adminStats.rejected} tone="danger" />
            <StatCard label="Change requests" value={adminStats.changesRequested} />
            <StatCard label="Drafts" value={adminStats.drafts} />
          </div>
        </section>
      )}

      <section className="mb-8">
        <SectionTitle
          action={
            <Link href="/inbox" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
              Open inbox →
            </Link>
          }
        >
          Awaiting your action
        </SectionTitle>
        <MemoTable
          memos={inboxMemos}
          columns={["number", "subject", "author", "priority", "requiredAction", "age"]}
          currentUserIds={[user.id, ...delegatorIds]}
          emptyTitle="Nothing needs your action"
          emptyHint="When a memo reaches your step in a workflow it will appear here."
        />
      </section>

      {urgentMemos.length > 0 && (
        <section className="mb-8">
          <SectionTitle>Urgent memos in flight</SectionTitle>
          <MemoTable
            memos={urgentMemos}
            columns={["number", "subject", "author", "status", "current", "age"]}
            emptyTitle="No urgent memos"
          />
        </section>
      )}

      <div className="grid gap-8 xl:grid-cols-2">
        <section>
          <SectionTitle
            action={
              <Link href="/memos" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                All my memos →
              </Link>
            }
          >
            Your recent memos
          </SectionTitle>
          <MemoTable
            memos={myMemos}
            columns={["number", "subject", "status", "current"]}
            emptyTitle="You have not created a memo yet"
            emptyHint="Use the New memo button to draft one."
          />
        </section>

        <section>
          <SectionTitle
            action={
              <Link href="/completed" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                All completed →
              </Link>
            }
          >
            Recently completed
          </SectionTitle>
          <MemoTable
            memos={recentCompleted}
            columns={["number", "subject", "status", "lastActivity"]}
            emptyTitle="No completed workflows yet"
          />
        </section>
      </div>

      <section className="mt-8">
        <SectionTitle>Recent activity</SectionTitle>
        <div className="card divide-y divide-ink-100">
          {recentActivity.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-500">No activity recorded yet.</p>
          ) : (
            recentActivity.map((entry) => (
              <div key={entry.id} className="flex items-start gap-3 px-5 py-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink-800">{entry.description}</p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    {entry.user?.name ?? "System"} · {formatDateTime(entry.createdAt)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="mt-8">
        <SectionTitle>Memo counts by status</SectionTitle>
        <div className="card flex flex-wrap gap-x-6 gap-y-3 p-5">
          {(
            [
              "DRAFT",
              "PENDING_REVIEW",
              "PENDING_APPROVAL",
              "CHANGES_REQUESTED",
              "APPROVED",
              "REJECTED",
              "CANCELLED",
            ] as const
          ).map((status) => (
            <div key={status} className="flex items-center gap-2">
              <StatusBadge status={status} />
              <span className="text-sm font-bold tabular-nums text-ink-800">
                {countFor(status)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

async function loadAdminStats(organizationId: string) {
  const [
    users,
    activeUsers,
    departments,
    memos,
    pending,
    completed,
    rejected,
    changesRequested,
    drafts,
  ] = await Promise.all([
    prisma.user.count({ where: { organizationId } }),
    prisma.user.count({ where: { organizationId, isActive: true } }),
    prisma.department.count({ where: { organizationId, isActive: true } }),
    prisma.memo.count({ where: { organizationId } }),
    prisma.memo.count({
      where: { organizationId, status: { in: ["PENDING_APPROVAL", "PENDING_REVIEW"] } },
    }),
    prisma.memo.count({ where: { organizationId, status: "APPROVED" } }),
    prisma.memo.count({ where: { organizationId, status: "REJECTED" } }),
    prisma.memo.count({ where: { organizationId, status: "CHANGES_REQUESTED" } }),
    prisma.memo.count({ where: { organizationId, status: "DRAFT" } }),
  ]);

  return { users, activeUsers, departments, memos, pending, completed, rejected, changesRequested, drafts };
}
