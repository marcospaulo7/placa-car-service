import type { EmailProvider } from '../domain/email-provider';
import { ResendEmailProvider } from './resend-adapter';

export function resolveEmailProvider(): EmailProvider {
  if (process.env.EMAIL_ENABLED !== 'true') throw Error('EMAIL_DISABLED');
  if (process.env.EMAIL_PROVIDER !== 'resend') throw Error('UNKNOWN_EMAIL_PROVIDER');

  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || key.startsWith('PLACEHOLDER') || !from || from.startsWith('PLACEHOLDER')) {
    throw Error('EMAIL_NOT_CONFIGURED');
  }
  return new ResendEmailProvider(key, from);
}
