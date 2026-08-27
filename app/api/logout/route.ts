import { NextResponse } from "next/server";
import { destroySession, getSessionUser } from "@/lib/session";
import { recordAudit } from "@/lib/audit";

/**
 * Sign-out lives in a POST route rather than a link so that it cannot be
 * triggered by a stray GET (an <img> tag pointing at a logout URL would
 * otherwise sign people out).
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (user) {
    await recordAudit({
      eventType: "USER_LOGOUT",
      description: `${user.name} signed out`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "User",
      entityId: user.id,
    });
  }
  await destroySession();
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
