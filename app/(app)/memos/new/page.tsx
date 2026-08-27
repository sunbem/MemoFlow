import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MemoEditor } from "@/components/memo-editor";
import { PageHeader } from "@/components/page-header";
import { createMemoAction } from "../actions";

export const metadata: Metadata = { title: "New memo" };

export default async function NewMemoPage() {
  const user = await requireUser();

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

  return (
    <>
      <PageHeader
        title="New memo"
        description="Write the memo first. Once it is saved you can attach files and define the approval sequence."
      />
      <MemoEditor
        action={createMemoAction}
        departments={departments}
        categories={categories}
        submitLabel="Save draft"
      />
    </>
  );
}
