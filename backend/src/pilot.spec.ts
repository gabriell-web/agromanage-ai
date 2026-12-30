import { ReadyController } from './ready.controller.js';
import type { PrismaService } from './prisma/prisma.service.js';
import { pilotOrigin } from './local-expo.js';
import { VerificationMail } from './auth/verification-mail.js';
import { vi, test, expect } from 'vitest';
test('readiness fails without disclosing database errors', async () => {
  const query = vi
    .fn()
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error('private error'));
  const controller = new ReadyController({
    $queryRaw: query,
  } as unknown as PrismaService);
  await expect(controller.ready()).resolves.toEqual({ status: 'ok' });
  await expect(controller.ready()).rejects.toThrow(
    'Serviço temporariamente indisponível.',
  );
});
test('accepts only an exact HTTPS origin', () => {
  expect(pilotOrigin('https://example.org')).toBe('https://example.org');
  for (const input of [
    undefined,
    'http://example.org',
    'https://example.org/login',
    'https://user@example.org',
    'https://example.org/',
  ])
    expect(() => pilotOrigin(input)).toThrow();
});
test('HTTPS mail uses server credentials only and handles rejection', async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: false });
  vi.stubGlobal('fetch', send);
  vi.stubEnv('BREVO_API_KEY', 'fixture');
  vi.stubEnv('SMTP_FROM', 'app@example.org');
  try {
    const mail = new VerificationMail();
    await mail.send('a@example.org', '123456');
    expect(send).toHaveBeenCalledWith(
      'https://api.brevo.com/v3/smtp/email',
      expect.objectContaining({ method: 'POST', redirect: 'error' }),
    );
    await expect(mail.sendInvitation('a@example.org')).rejects.toThrow(
      'indisponível',
    );
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
