import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthorizationError, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getAccessibleMemo } from "@/lib/tenant";
import { isEditable } from "@/lib/workflow";
import { MemoEditor } from "@/components/memo-editor";
import { PageHeader } from "@/components/page-header";
import { updateMemoAction } from "../../actions";

export const metadata: Metadata = { title: "Edit memo" };

export default async function EditMemoPage({ params }: PageProps<"/memos/[id]/edit">) {
  const user = await requireUser();
  const { id } = await params;

  let memo;
  try {
    memo = await getAccessibleMemo(id, user);
  } catch (error) {
    if (error instanceof AuthorizationError) notFound();
    throw error;
  }

  // The server action enforces these too; redirecting here just avoids showing
  // a form that could never be saved.
  if (memo.authorId !== user.id || !isEditable(memo.status)) {
    redirect(`/memos/${memo.id}`);
  }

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
        title="Edit memo"
        description={`${memo.memoNumber} · ${
          memo.status === "CHANGES_REQUESTED"
            ? "Changes were requested. Revising creates a new version."
            : "Draft"
        }`}
        actions={
          <Link href={`/memos/${memo.id}`} className="btn-secondary">
            Back to memo
          </Link>
        }
      />

      <MemoEditor
        action={updateMemoAction}
        memoId={memo.id}
        departments={departments}
        categories={categories}
        submitLabel="Save changes"
        initial={{
          subject: memo.subject,
          body: memo.body,
          departmentId: memo.departmentId,
          categoryId: memo.categoryId,
          priority: memo.priority,
        }}
      />
    </>
  );
}
