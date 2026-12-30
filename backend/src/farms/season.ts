import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
export class SeasonPipe {
  transform(value: unknown) {
    if (value === undefined) return 1;
    if (
      typeof value !== 'string' ||
      !/^\d{1,9}$/.test(value) ||
      Number(value) < 1
    )
      throw new BadRequestException();
    return Number(value);
  }
}
export async function checkSeason(
  tx: Prisma.TransactionClient,
  farmId: string,
  seasonNo: number,
) {
  if (seasonNo === 1) return;
  if (
    !(await tx.season.findUnique({
      where: { farmId_number: { farmId, number: seasonNo } },
      select: { number: true },
    }))
  )
    throw new NotFoundException();
}
