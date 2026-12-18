import type { PoolClient } from 'pg';
import { emailAuthConfigured } from '../../auth/email-session';
import { approvedCommercialPlan, commercialV2Enabled, technicalFulfillmentConfiguration } from '../../catalog/application/commercial-plans';
import { credProLiveConfiguration } from '../../vehicles/infrastructure/credpro-live';
import { quoteProviderGroups } from '../../shared/provider-pricing';
import { lockProviderBalance, providerAvailableBalance } from '../../shared/provider-balance';
import { providerCircuitOpen } from '../../shared/provider-circuit';
import { placadataOperationalBalance, remainingPlacadataBalance } from '../../shared/placadata-balance';
import { database } from '../../shared/db';
import { guestOrdersEnabled, guestWorkerHealthy } from './guest-config';
import { reserveGuestCapacity } from './guest-capacity';

export function fullFulfillmentConfiguration() {
  // Separate switch: pausing new sales must not strand already-paid orders.
  if (process.env.COMMERCIAL_V2_FULL_FULFILLMENT_APPROVED !== 'true' || !credProLiveConfiguration()) return;
  const technical = technicalFulfillmentConfiguration({...process.env,COMMERCIAL_V2_TECHNICAL_FULFILLMENT_APPROVED:'true'});
  return technical;
}
export function fullCheckoutConfigured() {
  return commercialV2Enabled() && process.env.FEATURE_CHECKOUT_ENABLED === 'true' &&
    process.env.FEATURE_FULL_REPORT_ENABLED === 'true' && Boolean(fullFulfillmentConfiguration()) &&
    Boolean(placadataOperationalBalance()) && guestOrdersEnabled() && emailAuthConfigured();
}
export async function fullSalePlan(db: Pick<PoolClient,'query'>,priceCents:number) {
  if (!fullCheckoutConfigured()) return;
  const plan = approvedCommercialPlan('full',priceCents);
  const config = fullFulfillmentConfiguration();
  if (!plan || !config) return;
  const [technical,history] = plan.components;
  if (!technical || !history) return;
  // The public offer promises these five categories. Do not sell an incomplete composition.
  const items=history.groups;
  if (!(items.includes('leilao') || items.includes('leilao_completo')) ||
      !(items.includes('sinistro') || items.includes('leilao_completo')) ||
      !['roubo_furto','recall','gravame'].every(item=>items.includes(item))) return;
  const p = await quoteProviderGroups(db,'placadata',technical.groups);
  const c = await quoteProviderGroups(db,'credpro',items);
  if (!p || !c || p.costCents<=0 || c.costCents<=0 || p.costCents>technical.costCents ||
      c.costCents>history.costCents || p.costCents+c.costCents>=priceCents ||
      p.costCents+c.costCents>config.dailyLimit) return;
  return {groups:technical.groups,items,costCents:p.costCents+c.costCents,
    placadataCostCents:p.costCents,credproCostCents:c.costCents};
}
export type FullSaleQuote = NonNullable<Awaited<ReturnType<typeof fullSalePlan>>>;

// Pending purchases hold the CredPro portion until staged into the provider ledger.
export async function credProRemainingBalance(db:PoolClient) {
  const balance=await providerAvailableBalance(db,'credpro');
  if (!balance) return -1;
  const {rows:[pending]}=await db.query<{cents:string}>(`
    SELECT COALESCE(sum(q.credpro_cost_cents),0) AS cents
    FROM commercial_full_order_quotes q JOIN orders o ON o.id=q.order_id
    WHERE (o.status IN ('paid','processing') OR
      (o.status='pending' AND o.guest_checkout_expires_at>now()-interval '24 hours'))
      AND NOT EXISTS(SELECT 1 FROM provider_requests r WHERE r.order_id=o.id
        AND r.provider='credpro' AND r.environment='production')`);
  return balance.availableCents-Number(pending.cents);
}
export async function reserveFullCapacity(db:PoolClient,quote:FullSaleQuote) {
  // Same lock order at checkout and staging; existing daily/global guest budget is shared.
  await lockProviderBalance(db,'placadata');
  await lockProviderBalance(db,'credpro');
  if (await providerCircuitOpen(db,'credpro') || await credProRemainingBalance(db)<quote.credproCostCents) {
    throw Error('GUEST_CAPACITY_UNAVAILABLE');
  }
  await reserveGuestCapacity(db,quote.costCents,true,quote.placadataCostCents);
}
export async function storeFullQuote(db:PoolClient,orderId:string,quote:FullSaleQuote) {
  await db.query(`INSERT INTO commercial_full_order_quotes(order_id,placadata_groups,credpro_items,placadata_cost_cents,credpro_cost_cents)
    VALUES($1,$2,$3,$4,$5)`,[orderId,quote.groups,quote.items,quote.placadataCostCents,quote.credproCostCents]);
}
export async function availableFullOffer() {
  if (!fullCheckoutConfigured() || !await guestWorkerHealthy()) return;
  const db=await database().connect();
  try {
    const {rows:[product]}=await db.query<{price_cents:number}>("SELECT price_cents FROM products WHERE code='full' AND active");
    const offer=product && await fullSalePlan(db,product.price_cents);
    const balance=placadataOperationalBalance();
    if (!offer || !balance || await providerCircuitOpen(db,'placadata') || await providerCircuitOpen(db,'credpro') ||
      await remainingPlacadataBalance(db,balance)<offer.placadataCostCents ||
      await credProRemainingBalance(db)<offer.credproCostCents) return;
    return {code:'full' as const,priceCents:product.price_cents};
  } finally {db.release();}
}
