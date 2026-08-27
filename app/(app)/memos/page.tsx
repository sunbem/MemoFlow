import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { listMemos } from "@/lib/queries";
import { filterTerms, orderByFor, parseListParams, SORT_OPTIONS } from "@/lib/filters";
import { MemoTable } from "@/components/memo-table";
import { FilterBar } from "@/components/filter-bar";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "My memos" };

export default async function MyMemosPage({ searchParams }: PageProps<"/memos"> ) {
  const user = await requireUser();
  const params = parseListParams(await searchParams);

  const [departments, categories] = await Promise.all([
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
        { organizationId: user.organizationId, authorId: user.id },
        ...filterTerms(params),
      ],
    },
    200,
    orderByFor(params.sort),
  );

  const drafts = memos.filter((m) => m.status === "DRAFT").length;

  return (
    <>
      <PageHeader
        title="My memos"
        description={`Everything you have created${drafts > 0 ? ` · ${drafts} draft${drafts === 1 ? "" : "s"}` : ""}`}
        actions={
          <Link href="/memos/new" className="btn-primary">
            New memo
          </Link>
        }
      />

      <FilterBar
        action="/memos"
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
          "status",
          "current",
          "priority",
          "submitted",
          "lastActivity",
        ]}
        emptyTitle="No memos yet"
        emptyHint="Create a memo, define who needs to see it, and submit it into the workflow."
      />
    </>
  );
}
