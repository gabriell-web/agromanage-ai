import { ServiceUnavailableException } from '@nestjs/common';
import { vi } from 'vitest';
import { VerificationMail } from './verification-mail.js';

it('refuses to send without an SMTP configuration', async () => {
  vi.stubEnv('BREVO_API_KEY', undefined);
  vi.stubEnv('SMTP_HOST', undefined);
  try {
    await expect(
      new VerificationMail().send('test@example.invalid', '012345'),
    ).rejects.toThrow(ServiceUnavailableException);
  } finally {
    vi.unstubAllEnvs();
  }
});
