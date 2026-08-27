import "server-only";

import { prisma } from "./db";
import type { SessionUser } from "./session";

/**
 * Delegation (spec section 16). A delegate may act in place of the delegator
 * while the delegation is active and inside its date window. Every action a
 * delegate takes records both identities, so the audit trail never loses track
 * of who physically performed it.
 */

/** Ids of the users who have delegated to `user` right now. */
export async function activeDelegatorIdsFor(user: SessionUser): Promise<string[]> {
  const now = new Date();
  const delegations = await prisma.delegation.findMany({
    where: {
      organizationId: user.organizationId,
      delegateId: user.id,
      isActive: true,
      startDate: { lte: now },
      endDate: { gte: now },
    },
    select: { delegatorId: true },
  });
  return delegations.map((d) => d.delegatorId);
}

export async function activeDelegationsFor(user: SessionUser) {
  const now = new Date();
  return prisma.delegation.findMany({
    where: {
      organizationId: user.organizationId,
      delegateId: user.id,
      isActive: true,
      startDate: { lte: now },
      endDate: { gte: now },
    },
    include: { delegator: { select: { id: true, name: true, designation: true } } },
  });
}

/**
 * Decides whether `user` may act on a step assigned to `assigneeId`, and if so
 * on whose behalf. Returns null when the caller has no standing to act.
 */
export async function resolveActingAuthority(
  user: SessionUser,
  assigneeId: string,
): Promise<{ actingAs: string; onBehalfOf: string | null } | null> {
  if (assigneeId === user.id) {
    return { actingAs: user.id, onBehalfOf: null };
  }
  const delegatorIds = await activeDelegatorIdsFor(user);
  if (delegatorIds.includes(assigneeId)) {
    return { actingAs: user.id, onBehalfOf: assigneeId };
  }
  return null;
}
