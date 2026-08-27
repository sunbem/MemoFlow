import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "./db";

const COOKIE_NAME = process.env.SESSION_COOKIE_NAME || "memo_session";
const TTL_HOURS = Number(process.env.SESSION_TTL_HOURS || 12);

/**
 * Sessions are opaque random tokens kept server-side. Only the SHA-256 of the
 * token is stored, so a leaked database dump cannot be replayed as a login.
 * Server-side storage also means logout and deactivation revoke immediately,
 * which a self-contained JWT could not do.
 */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_HOURS * 60 * 60 * 1000);

  const headerList = await headers();
  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt,
      ipAddress: clientIp(headerList),
      userAgent: headerList.get("user-agent")?.slice(0, 255) ?? null,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true, // not reachable from JavaScript, so XSS cannot steal it
    secure: process.env.NODE_ENV === "production", // HTTPS only once deployed
    sameSite: "lax", // blocks cross-site POSTs, our CSRF baseline
    path: "/",
    expires: expiresAt,
  });
}

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "ORG_ADMIN" | "USER";
  designation: string | null;
  organizationId: string;
  departmentId: string | null;
  departmentName: string | null;
  organizationName: string;
  organizationSlug: string;
};

/**
 * Resolves the caller from the session cookie. Returns null rather than
 * throwing so callers can decide between redirecting and returning 401.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: { organization: true, department: true },
      },
    },
  });

  if (!session) return null;

  // Expired session: clean it up rather than leaving rows to accumulate.
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  const { user } = session;
  // A user deactivated mid-session loses access on their next request, and so
  // does every user of a deactivated organization.
  if (!user.isActive || !user.organization.isActive) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    designation: user.designation,
    organizationId: user.organizationId,
    departmentId: user.departmentId,
    departmentName: user.department?.name ?? null,
    organizationName: user.organization.name,
    organizationSlug: user.organization.slug,
  };
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  cookieStore.delete(COOKIE_NAME);
}

/** Drops every session for a user — used on password change and deactivation. */
export async function destroyAllSessionsForUser(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}

export function clientIp(headerList: Headers): string | null {
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim().slice(0, 64);
  return headerList.get("x-real-ip")?.slice(0, 64) ?? null;
}
