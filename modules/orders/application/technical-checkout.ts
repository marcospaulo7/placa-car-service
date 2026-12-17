import { providerCircuitOpen } from '../../shared/provider-circuit';
import type { PoolClient } from 'pg';
import { emailAuthConfigured } from '../../auth/email-session';
import { approvedCommercialPlan, commercialV2Enabled, technicalFulfillmentConfiguration } from '../../catalog/application/commercial-plans';
import { quoteProviderGroups } from '../../shared/provider-pricing.ts';
import { database } from '../../shared/db';
import { placadataOperationalBalance, remainingPlacadataBalance } from '../../shared/placadata-balance';
import { guestOrdersEnabled, guestWorkerHealthy } from './guest-config';

export function technicalCheckoutConfigured() {
  return commercialV2Enabled() && process.env.FEATURE_CHECKOUT_ENABLED === 'true' &&
    process.env.FEATURE_TECHNICAL_REPORT_ENABLED === 'true' &&
    Boolean(technicalFulfillmentConfiguration()) && Boolean(placadataOperationalBalance()) &&
    guestOrdersEnabled() && emailAuthConfigured();
}

export async function technicalSalePlan(db: Pick<PoolClient, 'query'>, priceCents: number) {
  if (!technicalCheckoutConfigured()) return undefined;
  const plan = approvedCommercialPlan('technical', priceCents);
  const config = technicalFulfillmentConfiguration();
  if (!plan || !config) return undefined;
  const groups = plan.components[0].groups;
  const quote = await quoteProviderGroups(db, 'placadata', groups);
  if (!quote || quote.costCents <= 0 || quote.costCents > config.dailyLimit || quote.costCents > plan.costCents) return undefined;
  return { groups, costCents: quote.costCents };
}

// Catalog availability is advisory. Checkout rechecks inventory with the financial lock.
export async function availableTechnicalOffer() {
  if (!technicalCheckoutConfigured() || !await guestWorkerHealthy()) return undefined;
  const db: PoolClient = await database().connect();
  try {
    const { rows: [product] } = await db.query<{ price_cents: number }>(
      "SELECT price_cents FROM products WHERE code='technical' AND active",
    );
    const offer = product && await technicalSalePlan(db, product.price_cents);
    const balance = placadataOperationalBalance();
    if (!offer || !balance || await providerCircuitOpen(db, 'placadata') ||
        await remainingPlacadataBalance(db, balance) < offer.costCents) return undefined;
    return { code: 'technical' as const, priceCents: product.price_cents };
  } finally {
    db.release();
  }
}
