import { requireOrgAdmin } from "@/lib/auth";

/**
 * Server-side gate for the whole administration area. Each action inside also
 * re-checks the role, so this is defence in depth rather than the only control.
 */
export default async function AdminLayout({ children }: LayoutProps<"/">) {
  await requireOrgAdmin();
  return <>{children}</>;
}
