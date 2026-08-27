import type { Metadata } from "next";
import { requireOrgAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { UserManager } from "./user-manager";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const user = await requireOrgAdmin();

  const [users, departments] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: user.organizationId },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        designation: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        departmentId: true,
        department: { select: { name: true } },
        _count: { select: { authoredMemos: true } },
      },
    }),
    prisma.department.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Users"
        description={`${users.filter((u) => u.isActive).length} active of ${users.length} total. Deactivating a user signs them out immediately.`}
      />
      <UserManager
        currentUserId={user.id}
        users={users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          designation: u.designation,
          role: u.role,
          isActive: u.isActive,
          lastLoginAt: u.lastLoginAt,
          createdAt: u.createdAt,
          departmentId: u.departmentId,
          departmentName: u.department?.name ?? null,
          memoCount: u._count.authoredMemos,
        }))}
        departments={departments}
      />
    </>
  );
}
