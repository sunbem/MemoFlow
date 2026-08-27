import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/auth";
import { getSessionUser } from "@/lib/session";
import { getAccessibleMemo } from "@/lib/tenant";
import { buildMemoPdf } from "@/lib/pdf";
import { recordAudit } from "@/lib/audit";

/** Exports a memo as a PDF, for anyone authorised to read that memo. */
export async function GET(_request: Request, { params }: RouteContext<"/api/memos/[id]/pdf">) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await params;

  try {
    const memo = await getAccessibleMemo(id, user);
    const pdf = await buildMemoPdf(memo);

    await recordAudit({
      eventType: "MEMO_EXPORTED",
      description: `${memo.memoNumber} exported to PDF`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Memo",
      entityId: memo.id,
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${memo.memoNumber}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    console.error("[pdf export]", error);
    return NextResponse.json({ error: "Could not generate the PDF." }, { status: 500 });
  }
}
