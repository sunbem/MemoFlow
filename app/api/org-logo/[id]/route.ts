import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

/**
 * Serves an organization's logo to members of that organization only.
 * The id in the URL is checked against the caller's own tenant, so it cannot
 * be used to read another organization's branding.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/org-logo/[id]">) {
  const user = await getSessionUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const { id } = await params;
  if (id !== user.organizationId) return new NextResponse(null, { status: 404 });

  const organization = await prisma.organization.findUnique({
    where: { id: user.organizationId },
    select: { logoData: true, logoMime: true },
  });

  if (!organization?.logoData || !organization.logoMime) {
    return new NextResponse(null, { status: 404 });
  }

  return new NextResponse(new Uint8Array(organization.logoData), {
    status: 200,
    headers: {
      "Content-Type": organization.logoMime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=60",
    },
  });
}
