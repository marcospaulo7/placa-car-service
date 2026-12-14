import { commercialReportPriceCents } from '../../../../modules/orders/application/guest-offer-policy';
import { guestWorkerHealthy } from '../../../../modules/orders/application/guest-config';
import { guestProducts, guestPurchaseOptions, type GuestProduct } from '../../../../modules/orders/application/guest-checkout';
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
    const { checkoutConfigured, costs, commercialV1, vehiclePreview, coverage } = guestPurchaseOptions();
    const guestReady = process.env.GUEST_ORDERS_ENABLED === 'true' && checkoutConfigured && await guestWorkerHealthy();
    if (commercialV1) {
      const provenance = result.rows.find(product => product.code === 'provenance');
      const quote = costs.provenance;
      const priceCents = provenance?.price_cents ?? commercialReportPriceCents;
      const active = Boolean(provenance?.active && guestReady && quote !== undefined && priceCents > quote);
      return Response.json({
        products: [
          { code: 'free', priceCents: 0, active: vehiclePreview },
          { code: 'provenance', priceCents, active, ...(active ? { coverage } : {}) },
        ],
        commercialV1,
        publicCheckout: false,
      }, { headers });
    }
    const products = result.rows.map(product => {
      const { code, price_cents: priceCents } = product;
      const quote = code === 'provenance' || code === 'complete' ? quotes[code] : undefined;
      const guestCost = guestProducts.includes(code as GuestProduct) ? costs[code as GuestProduct] : undefined;
      const guestActive = product.active && guestReady && guestCost !== undefined && priceCents > guestCost;
      const active = code === 'free' ? freeEnabled
        : guestActive || (code !== 'basic' && product.active && quote !== undefined && priceCents > quote);
      return {
        code, priceCents, active,
        ...(code === 'complete' && history?.provider === 'credpro' && history.includesRecall
          ? { includesRecall: true } : {}),
      };
    });
    return Response.json({ products, commercialV1, publicCheckout: publicReportCheckoutEnabled() }, { headers });
  } catch {
    return Response.json({ code: 'UNAVAILABLE' }, { status: 503, headers });
  }
}
