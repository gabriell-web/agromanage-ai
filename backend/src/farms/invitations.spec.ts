import { ThrottlerModule } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { VerificationMail } from '../auth/verification-mail.js';
import { InvitationsService } from './invitations.service.js';
import { InvitationsController } from './invitations.controller.js';

const owner = { id: 'owner', name: 'Ana', email: 'owner@example.invalid' };
const guest = { id: 'guest', name: 'Bruno', email: 'guest@example.invalid' };
const invite = {
  id: 'invite',
  farmId: 'farm',
  senderId: owner.id,
  role: 'reader',
};
async function fixture() {
  const db = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'farm' }]),
    farm: { findFirst: vi.fn().mockResolvedValue({ id: 'farm' }) },
    farmInvitation: {
      findFirst: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockResolvedValue(invite),
      update: vi.fn(),
    },
    farmMember: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
  const sendInvitation = vi.fn();
  const module = await Test.createTestingModule({
    imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }])],
    controllers: [InvitationsController],
    providers: [
      InvitationsService,
      {
        provide: PrismaService,
        useValue: { $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
      },
      { provide: VerificationMail, useValue: { sendInvitation } },
    ],
  }).compile();
  return { db, sendInvitation, controller: module.get(InvitationsController) };
}
describe('Farm invitations', () => {
  const target = {
    userId: '40fb94c0-caea-4a50-9bf7-5fd536489270',
    joinedAt: '2026-12-19T12:00:00.000Z',
    currentRole: 'reader',
    action: 'contributor',
  };
  it('only changes the matching current membership on a farm owned by the session', async () => {
    const { db, controller } = await fixture();
    await controller.change(owner, 'farm', target);
    expect(db.farmMember.updateMany).toHaveBeenCalledWith({
      where: {
        farmId: 'farm',
        userId: target.userId,
        joinedAt: new Date(target.joinedAt),
        role: 'reader',
        revokedAt: null,
        farm: { ownerId: owner.id, NOT: { ownerId: target.userId } },
      },
      data: { role: 'contributor' },
    });
  });
  it('rejects self changes, ownership, unchanged roles and forged identities', async () => {
    const { db, controller } = await fixture();
    for (const input of [
      { action: 'owner' },
      { action: 'reader' },
      { ownerId: 'a' },
      { joinedAt: 'bad' },
    ])
      expect(() =>
        controller.change(owner, 'farm', { ...target, ...input }),
      ).toThrow();
    expect(() =>
      controller.change({ ...owner, id: target.userId }, 'farm', {
        ...target,
        action: 'revoke',
      }),
    ).toThrow();
    expect(db.farmMember.updateMany).not.toHaveBeenCalled();
  });
  it('revokes without deleting data and rejects a stale action', async () => {
    const { db, controller } = await fixture();
    await controller.change(owner, 'farm', { ...target, action: 'revoke' });
    expect(db.farmMember.updateMany.mock.calls[0][0].data).toEqual({
      revokedAt: expect.any(Date),
    });
    db.farmMember.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      controller.change(owner, 'farm', target),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('returns the owner and active members with roles separately from pending invitations', async () => {
    const { db, controller } = await fixture();
    db.farm.findFirst.mockResolvedValue({
      members: [
        { role: 'reader', user: guest },
        {
          role: 'contributor',
          user: { name: null, email: 'c@example.invalid' },
        },
      ],
      invitations: [invite],
    });
    const result = await controller.access(owner, 'farm');
    expect(db.farm.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'farm', ownerId: owner.id },
        select: expect.objectContaining({
          members: expect.objectContaining({
            where: { revokedAt: null, userId: { not: owner.id } },
          }),
        }),
      }),
    );
    expect(result).toEqual({
      participants: [
        { name: owner.name, email: owner.email, role: 'owner' },
        { name: guest.name, email: guest.email, role: 'reader' },
        { name: null, email: 'c@example.invalid', role: 'contributor' },
      ],
      invitations: [invite],
    });
  });
  it('denies the access list when the requester is not the owner', async () => {
    const { db, controller } = await fixture();
    db.farm.findFirst.mockResolvedValue(null);
    await expect(controller.access(guest, 'farm')).rejects.toMatchObject({
      status: 404,
    });
    expect(db.farm.findFirst.mock.calls[0][0].where).toEqual({
      id: 'farm',
      ownerId: guest.id,
    });
  });
  it('rejects self invites, malformed addresses and injected permissions', async () => {
    const { controller, sendInvitation } = await fixture();
    for (const input of [
      { email: owner.email.toUpperCase() },
      { email: 'invalid' },
      { email: guest.email, role: 'owner' },
      { email: guest.email, senderId: 'a' },
    ]) {
      expect(() => controller.invite(owner, 'farm', input)).toThrow();
    }
    expect(sendInvitation).not.toHaveBeenCalled();
  });
  it('normalizes the address, defaults to reader and keeps the invitation on SMTP failure', async () => {
    const { db, controller, sendInvitation } = await fixture();
    sendInvitation.mockRejectedValue(new Error('offline'));
    const result = await controller.invite(owner, 'farm', {
      email: ' GUEST@example.invalid ',
    });
    expect(result.notification).toBe('failed');
    expect(sendInvitation).toHaveBeenCalledWith(guest.email);
    const data = db.farmInvitation.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      farmId: 'farm',
      senderId: owner.id,
      email: guest.email,
      role: 'reader',
    });
    expect(data.expiresAt.getTime() - data.createdAt.getTime()).toBe(
      7 * 86400000,
    );
  });
  it('blocks non-owners before delivery', async () => {
    const { db, controller, sendInvitation } = await fixture();
    db.farm.findFirst.mockResolvedValue(null);
    await expect(
      controller.invite(guest, 'farm', { email: owner.email }),
    ).rejects.toMatchObject({ status: 404 });
    expect(sendInvitation).not.toHaveBeenCalled();
  });
  it('blocks duplicate notices during the cooldown', async () => {
    const { db, controller, sendInvitation } = await fixture();
    db.farmInvitation.findFirst.mockResolvedValue({ createdAt: new Date() });
    await expect(
      controller.invite(owner, 'farm', { email: guest.email }),
    ).rejects.toMatchObject({ status: 429 });
    expect(sendInvitation).not.toHaveBeenCalled();
  });
  it('uses the signed-in guest and stored role on acceptance', async () => {
    const { db, controller } = await fixture();
    db.farmInvitation.findFirst.mockResolvedValue({
      ...invite,
      role: 'contributor',
    });
    await controller.accept(guest, 'invite');
    expect(db.farmInvitation.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          email: guest.email,
          status: 'pending',
          expiresAt: { gt: expect.any(Date) },
        }),
      }),
    );
    expect(db.farmMember.create).toHaveBeenCalledWith({
      data: { userId: guest.id, farmId: 'farm', role: 'contributor' },
    });
  });
  it('does not grant membership if the invitation closes before acceptance', async () => {
    const { db, controller } = await fixture();
    db.farmInvitation.findFirst.mockResolvedValue(invite);
    db.farmInvitation.updateMany.mockResolvedValue({ count: 0 });
    await expect(controller.accept(guest, 'invite')).rejects.toMatchObject({
      status: 404,
    });
    expect(db.farmMember.create).not.toHaveBeenCalled();
  });
  it('never adds members on refusal or cancellation', async () => {
    const { db, controller } = await fixture();
    db.farmInvitation.findFirst.mockResolvedValue(invite);
    await controller.decline(guest, 'invite');
    await controller.cancel(owner, 'invite');
    expect(db.farmInvitation.updateMany.mock.calls[0][0].where.email).toBe(
      guest.email,
    );
    expect(db.farmInvitation.updateMany.mock.calls[1][0].where.senderId).toBe(
      owner.id,
    );
    expect(db.farmMember.create).not.toHaveBeenCalled();
    expect(db.farmMember.update).not.toHaveBeenCalled();
  });
});
