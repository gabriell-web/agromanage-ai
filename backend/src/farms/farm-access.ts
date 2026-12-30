export function activeMembership(userId: string) {
  return { userId, revokedAt: null };
}

export function readableFarm(userId: string) {
  return {
    OR: [{ ownerId: userId }, { members: { some: activeMembership(userId) } }],
  };
}

import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

// A gravação e o arquivamento devem ocorrer em ordem, mesmo em sessões diferentes.
export async function lockActiveFarm(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "Farm" WHERE "id"=${id} AND "archivedAt" IS NULL FOR SHARE`;
  if (!rows.length)
    throw new NotFoundException('Roça indisponível para alterações.');
}

import type { Account } from '../auth/account-session.js';
import { checkSeason } from './season.js';
export async function lockWriter(
  tx: Prisma.TransactionClient,
  farmId: string,
  account: Account,
  seasonNo: number,
) {
  const farms = await tx.$queryRaw<
    { ownerId: string }[]
  >`SELECT "ownerId" FROM "Farm" WHERE "id"=${farmId} AND "archivedAt" IS NULL FOR UPDATE`;
  if (!farms.length) throw new NotFoundException();
  if (farms[0].ownerId !== account.id) {
    const active = await tx.$queryRaw<
      { userId: string }[]
    >`SELECT "userId" FROM "FarmMember" WHERE "farmId"=${farmId} AND "userId"=${account.id} AND "role"='contributor' AND "revokedAt" IS NULL FOR SHARE`;
    if (!active.length) throw new NotFoundException();
  }
  await checkSeason(tx, farmId, seasonNo);
}
