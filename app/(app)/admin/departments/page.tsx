import type { Metadata } from "next";
import { requireOrgAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { DepartmentManager } from "./department-manager";

export const metadata: Metadata = { title: "Departments" };

export default async function DepartmentsPage() {
  const user = await requireOrgAdmin();

  const departments = await prisma.department.findMany({
    where: { organizationId: user.organizationId },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      _count: { select: { users: true, memos: true } },
    },
  });

  return (
    <>
      <PageHeader
        title="Departments"
        description="Deactivating a department stops it being chosen for new memos. Existing memos and their history are untouched."
      />
      <DepartmentManager
        departments={departments.map((d) => ({
          id: d.id,
          name: d.name,
          description: d.description,
          isActive: d.isActive,
          userCount: d._count.users,
          memoCount: d._count.memos,
        }))}
      />
    </>
  );
}
