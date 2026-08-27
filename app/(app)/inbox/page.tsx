import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { activeDelegatorIdsFor } from "@/lib/delegation";
import { inboxWhere, listMemos } from "@/lib/queries";
import { filterTerms, orderByFor, parseListParams, SORT_OPTIONS } from "@/lib/filters";
import { MemoTable } from "@/components/memo-table";
import { FilterBar } from "@/components/filter-bar";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  const user = await requireUser();
  const params = parseListParams(await searchParams);

  const [base, delegatorIds, departments, categories] = await Promise.all([
    inboxWhere(user),
    activeDelegatorIdsFor(user),
    prisma.department.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.memoCategory.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const memos = await listMemos(
    { AND: [base, ...filterTerms(params)] },
    200,
    orderByFor(params.sort),
  );

  return (
    <>
      <PageHeader
        title="Inbox"
        description="Memos waiting on you. Only the participant whose turn it is can act on a memo."
      />

      <FilterBar
        action="/inbox"
        current={params as unknown as Record<string, string | undefined>}
        departments={departments.map((d) => ({ value: d.id, label: d.name }))}
        categories={categories.map((c) => ({ value: c.id, label: c.name }))}
        sortOptions={SORT_OPTIONS}
      />

      <MemoTable
        memos={memos}
        columns={[
          "number",
          "subject",
          "author",
          "department",
          "priority",
          "status",
          "submitted",
          "requiredAction",
          "age",
        ]}
        currentUserIds={[user.id, ...delegatorIds]}
        emptyTitle="Your inbox is empty"
        emptyHint="Memos appear here when a workflow reaches your step."
      />
    </>
  );
}
