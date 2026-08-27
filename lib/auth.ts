import "server-only";

import { redirect } from "next/navigation";
import { getSessionUser, type SessionUser } from "./session";

/**
 * Every protected page and every mutating action funnels through one of these.
 * Authorisation is decided here on the server; hiding a button in the UI is
 * only ever a convenience, never the control (spec section 2.3).
 */

export class AuthorizationError extends Error {
  constructor(message = "You are not allowed to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** For pages: bounce anonymous visitors to the login screen. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireOrgAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ORG_ADMIN") redirect("/dashboard?error=admin-only");
  return user;
}

/** For server actions and route handlers: throw instead of redirecting. */
export async function requireUserStrict(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthorizationError("You must be signed in.");
  return user;
}

export async function requireOrgAdminStrict(): Promise<SessionUser> {
  const user = await requireUserStrict();
  if (user.role !== "ORG_ADMIN") {
    throw new AuthorizationError("This action requires organization administrator access.");
  }
  return user;
}

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new AuthorizationError(message);
}
