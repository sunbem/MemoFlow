import type { Metadata } from "next";
import { requireOrgAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { CategoryManager } from "./category-manager";

export const metadata: Metadata = { title: "Memo categories" };

export default async function CategoriesPage() {
  const user = await requireOrgAdmin();

  const categories = await prisma.memoCategory.findMany({
    where: { organizationId: user.organizationId },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { _count: { select: { memos: true } } },
  });

  return (
    <>
      <PageHeader
        title="Memo categories"
        description="Categories let people classify and filter memos — Administrative, Financial, Procurement and so on."
      />
      <CategoryManager
        categories={categories.map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          isActive: c.isActive,
          memoCount: c._count.memos,
        }))}
      />
    </>
  );
}
