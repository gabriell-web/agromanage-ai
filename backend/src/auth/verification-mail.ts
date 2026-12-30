import { invitationMessage } from './invitation-message.js';
import { verificationMessage } from './verification-message.js';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { z } from 'zod';

const httpsMail = z.object({
  BREVO_API_KEY: z.string().trim().min(1),
  SMTP_FROM: z.email(),
});
const smtp = z.object({
  SMTP_HOST: z.string().trim().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().min(1),
  SMTP_PASS: z.string().min(1),
  SMTP_FROM: z.email(),
});

@Injectable()
export class VerificationMail {
  checkConfig() {
    const result = process.env.BREVO_API_KEY
      ? httpsMail.safeParse(process.env)
      : smtp.safeParse(process.env);
    if (!result.success) {
      throw new ServiceUnavailableException('Envio de e-mail indisponível.');
    }
    return result.data;
  }

  async send(email: string, code: string) {
    return this.deliver(email, verificationMessage(code));
  }

  async sendRecovery(email: string, code: string) {
    return this.deliver(email, verificationMessage(code, false, true));
  }

  async sendInvitation(email: string) {
    return this.deliver(email, invitationMessage());
  }

  async sendPreview() {
    return this.deliver(
      this.checkConfig().SMTP_FROM,
      verificationMessage('012345', true),
    );
  }

  private async deliver(
    email: string,
    message: ReturnType<typeof verificationMessage>,
  ) {
    const config = this.checkConfig();
    if ('BREVO_API_KEY' in config) {
      try {
        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
          headers: {
            'api-key': config.BREVO_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sender: { name: 'AgroManage AI', email: config.SMTP_FROM },
            to: [{ email }],
            subject: message.subject,
            textContent: message.text,
            htmlContent: message.html.replace(
              /<img src="cid:logo@agromanage"[^>]*>/g,
              'AgroManage AI',
            ),
          }),
        });
        if (!response.ok) throw new Error();
        return;
      } catch {
        throw new ServiceUnavailableException('Envio de e-mail indisponível.');
      }
    }
    const transport = createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === 465,
      requireTLS: true,
      auth: { user: config.SMTP_USER, pass: config.SMTP_PASS },
      connectionTimeout: 10000,
      socketTimeout: 20000,
    });
    try {
      return await transport.sendMail({
        from: { name: 'AgroManage AI', address: config.SMTP_FROM },
        to: email,
        ...message,
      });
    } catch {
      throw new ServiceUnavailableException('Envio de e-mail indisponível.');
    }
  }
}
