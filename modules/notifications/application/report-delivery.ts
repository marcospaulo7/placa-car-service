import type { EmailProvider } from '../domain/email-provider';
import { resolveEmailProvider } from '../infrastructure/provider-registry';

export function createReportDelivery(provider: EmailProvider, baseUrl: string) {
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' || base.username || base.password) throw Error('INVALID_BASE_URL');

  return async (email: string, token: string, key?: string, orderId?: string) => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw Error('INVALID_TOKEN');
    const url = new URL('/report', base);
    url.hash = new URLSearchParams({ token }).toString();
    const text = ['Acesse seu relatório privado: ' + url.href];
    if (orderId) {
      const recovery = new URL('/report/recover', base);
      text.push('Número do pedido: ' + orderId);
      text.push('Para solicitar o reenvio, use o número do pedido e este e-mail em ' + recovery.href);
    }
    await provider.send({
      to: email,
      subject: 'Seu relatório Placa Car',
      text: text.join('\n\n'),
      idempotencyKey: key,
    });
  };
}

export async function deliverReport(email: string, token: string) {
  return createReportDelivery(resolveEmailProvider(), process.env.APP_BASE_URL || '')(email, token);
}
