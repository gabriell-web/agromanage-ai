export function activeMembership(userId: string) {
  return { userId, revokedAt: null };
}

export function readableFarm(userId: string) {
  return {
    OR: [{ ownerId: userId }, { members: { some: activeMembership(userId) } }],
  };
}
