import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { listMemos } from "@/lib/queries";
import { visibleMemoWhere } from "@/lib/tenant";
import { filterTerms, orderByFor, parseListParams, SORT_OPTIONS } from "@/lib/filters";
import { MemoTable } from "@/components/memo-table";
import { FilterBar } from "@/components/filter-bar";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Completed memos" };

export default async function CompletedPage({ searchParams }: PageProps<"/completed">) {
  const user = await requireUser();
  const params = parseListParams(await searchParams);

  const [visible, departments, categories] = await Promise.all([
    visibleMemoWhere(user),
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
    {
      AND: [
        visible,
        { status: { in: ["APPROVED", "REJECTED", "CANCELLED"] } },
        ...filterTerms(params),
      ],
    },
    200,
    orderByFor(params.sort),
  );

  return (
    <>
      <PageHeader
        title="Completed memos"
        description="Workflows that have finished — approved, rejected or cancelled — that you are authorised to see."
      />

      <FilterBar
        action="/completed"
        current={params as unknown as Record<string, string | undefined>}
        departments={departments.map((d) => ({ value: d.id, label: d.name }))}
        categories={categories.map((c) => ({ value: c.id, label: c.name }))}
        sortOptions={SORT_OPTIONS}
      />

      <MemoTable
        memos={memos}
        columns={["number", "subject", "author", "department", "status", "priority", "lastActivity"]}
        emptyTitle="No completed workflows yet"
        emptyHint="Approved, rejected and cancelled memos collect here."
      />
    </>
  );
}
