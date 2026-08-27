import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { visibleMemoWhere } from "@/lib/tenant";
import { recordAudit } from "@/lib/audit";

/**
 * Authorised attachment download (spec sections 9 and 21.12).
 *
 * Files are held in the database rather than on public object storage, so
 * there is no URL that serves bytes without passing through this handler. The
 * lookup joins the attachment to the set of memos the caller may see, which
 * means guessing or editing an id yields the same 404 as a non-existent file —
 * it never leaks whether the id was real.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/attachments/[id]">) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await params;
  const memoWhere = await visibleMemoWhere(user);

  const attachment = await prisma.attachment.findFirst({
    where: {
      id,
      organizationId: user.organizationId,
      memo: memoWhere,
    },
    select: {
      id: true,
      filename: true,
      mimeType: true,
      size: true,
      data: true,
      memoId: true,
      memo: { select: { memoNumber: true } },
    },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  await recordAudit({
    eventType: "ATTACHMENT_DOWNLOADED",
    description: `${attachment.filename} downloaded from ${attachment.memo.memoNumber}`,
    organizationId: user.organizationId,
    userId: user.id,
    entityType: "Attachment",
    entityId: attachment.id,
  });

  // RFC 5987 encoding keeps non-ASCII filenames intact, and quotes are
  // stripped so the header cannot be broken out of.
  const safeName = attachment.filename.replace(/["\r\n]/g, "");

  return new NextResponse(new Uint8Array(attachment.data), {
    status: 200,
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Length": String(attachment.size),
      // `attachment` forces a download rather than letting the browser render
      // an uploaded HTML or SVG file in our own origin.
      "Content-Disposition": `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
