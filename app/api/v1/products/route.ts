import { emailAuthConfigured } from '../../../../modules/auth/email-session';
import { guestOrdersEnabled, guestWorkerHealthy } from '../../../../modules/orders/application/guest-config';
import { guestProviderCost } from '../../../../modules/orders/application/guest-checkout';
import { historyConfiguration } from '../../../../modules/vehicles/application/history-config';
import { hasOwnerLookupAccess } from '../../../../modules/consultations/application/owner-access';
import { checkoutHistoryQuotes, publicReportCheckoutEnabled } from '../../../../modules/catalog/application/checkout-release';
import { freeLookupEnabled, publicLookupEnabled } from '../../../../modules/consultations/application/lookup-release';
import { database } from '../../../../modules/shared/db';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const result = await database().query<{ code: string; price_cents: number; active: boolean }>(
      'SELECT code, price_cents, active FROM products ORDER BY price_cents',
    );
    const quotes = checkoutHistoryQuotes();
    const history = historyConfiguration(process.env);
    const freeEnabled = publicLookupEnabled() || (hasOwnerLookupAccess(request.headers.get('authorization')) && freeLookupEnabled());
    const basicCost = guestProviderCost('basic');
    const basicEnabled = basicCost !== undefined && guestOrdersEnabled() &&
      (process.env.GUEST_EMAIL_CHECKOUT_ENABLED !== 'true' || emailAuthConfigured()) && await guestWorkerHealthy();
    const products = result.rows.map(product => {
      const { code, price_cents: priceCents } = product;
      const quote = code === 'provenance' || code === 'complete' ? quotes[code] : undefined;
      const active = code === 'free'
        ? freeEnabled
        : code === 'basic'
          ? product.active && basicEnabled && basicCost !== undefined && priceCents > basicCost
          : product.active && quote !== undefined && priceCents > quote;
      return {
        code, priceCents, active,
        ...(code === 'complete' && history?.provider === 'credpro' && history.includesRecall
          ? { includesRecall: true } : {}),
      };
    });
    return Response.json({ products, publicCheckout: publicReportCheckoutEnabled() }, { headers });
  } catch {
    return Response.json({ code: 'UNAVAILABLE' }, { status: 503, headers });
  }
}
