import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { listMemos } from "@/lib/queries";
import { visibleMemoWhere } from "@/lib/tenant";
import { filterTerms, orderByFor, parseListParams, SORT_OPTIONS } from "@/lib/filters";
import { MemoTable } from "@/components/memo-table";
import { FilterBar } from "@/components/filter-bar";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const user = await requireUser();
  const params = parseListParams(await searchParams);

  const [visible, departments, categories, people] = await Promise.all([
    visibleMemoWhere(user),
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
    prisma.user.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const terms = filterTerms(params);
  const hasQuery = terms.length > 0;

  // The visible-memo clause is applied first and always: a search can only ever
  // narrow what the caller was already allowed to see, never widen it, so
  // results can never cross an organization or authorisation boundary
  // (spec section 11).
  const memos = hasQuery
    ? await listMemos({ AND: [visible, ...terms] }, 200, orderByFor(params.sort))
    : [];

  return (
    <>
      <PageHeader
        title="Search"
        description="Search across the memos you are authorised to see within your organization."
      />

      <FilterBar
        action="/search"
        current={params as unknown as Record<string, string | undefined>}
        departments={departments.map((d) => ({ value: d.id, label: d.name }))}
        categories={categories.map((c) => ({ value: c.id, label: c.name }))}
        sortOptions={SORT_OPTIONS}
      >
        <div className="w-full">
          <label htmlFor="q" className="field-label">
            Keywords
          </label>
          <input
            id="q"
            name="q"
            defaultValue={params.q ?? ""}
            maxLength={200}
            className="field-input"
            placeholder="Memo number, subject, body text or author name…"
          />
        </div>

        <div className="min-w-[160px] flex-1">
          <label htmlFor="authorId" className="field-label">
            Author
          </label>
          <select
            id="authorId"
            name="authorId"
            defaultValue={params.authorId ?? ""}
            className="field-input"
          >
            <option value="">Anyone</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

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

      {hasQuery ? (
        <>
          <p className="mb-3 text-sm text-ink-500">
            {memos.length === 0
              ? "No memos matched."
              : `${memos.length} memo${memos.length === 1 ? "" : "s"} matched.`}
          </p>
          <MemoTable
            memos={memos}
            columns={[
              "number",
              "subject",
              "author",
              "department",
              "category",
              "status",
              "priority",
              "lastActivity",
            ]}
            emptyTitle="No memos matched"
            emptyHint="Try fewer filters or a shorter keyword."
          />
        </>
      ) : (
        <div className="card px-6 py-14 text-center">
          <p className="text-sm font-semibold text-ink-700">Start a search</p>
          <p className="mt-1 text-sm text-ink-500">
            Enter keywords or pick a filter, then choose Apply.
          </p>
        </div>
      )}
    </>
  );
}
