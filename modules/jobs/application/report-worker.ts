import { trackServerCommerceEvent } from '../../observability/posthog';
import { placadataBalanceBlocked, placadataOperationalBalance, recordPlacadataBalanceFailure } from '../../shared/placadata-balance';
import { database } from '../../shared/db';
import { claimReportJob } from '../infrastructure/claim';
import { admitPaidProvider, type PaidProvider } from '../infrastructure/paid-provider-admission';
import { providerCircuitOpen } from '../../shared/provider-circuit';
import { deliveryNonce, deliveryToken, tokenHash } from '../../notifications/application/delivery-token';
import { resolveCommercialReportProvider, resolveHistoryProvider } from '../../vehicles/infrastructure/history-registry';
import { resolveVehicleProvider } from '../../consultations/infrastructure/provider-registry';
import { commercialReportConfiguration } from '../../vehicles/application/commercial-report-config';
import { positiveCents } from '../../vehicles/application/history-config';
import { guestProviderCost, guestProducts } from '../../orders/application/guest-checkout';
import type { HistoryProvider, HistoryReport } from '../../vehicles/domain/history-provider';

type Product = typeof guestProducts[number];
type Order = {
  guest_analytics_id: string | null;
  id: string; product_code: Product; price_cents: number; includes_recall: boolean; guest_commercial_report: boolean;
  plate: string; guest_access_hash: string | null; guest_provider_cost_cents: number | null; created_at: Date;
};

type ClaimedJob = NonNullable<Awaited<ReturnType<typeof claimReportJob>>>;

async function reserveHistoryCharge(job: ClaimedJob, provider?: HistoryProvider) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    // Serialize with payment reconciliation before checking eligibility.
    const orders = await db.query<Order>(
      `SELECT o.id, o.guest_analytics_id, o.product_code, o.price_cents, o.includes_recall, o.guest_access_hash, o.guest_provider_cost_cents, o.guest_commercial_report, o.created_at, c.plate
       FROM orders o JOIN consultations c ON c.id = o.consultation_id
       WHERE o.id = $1 AND o.status = 'paid' AND o.checkout_mode = $2
         AND (o.guest_access_hash IS NULL OR o.created_at > now()-interval '30 days') FOR UPDATE OF o`,
      [job.order_id, process.env.MP_CHECKOUT_MODE],
    );
    const order = orders.rows[0];
    if (!order || !guestProducts.includes(order.product_code)) {
      throw Error('INVALID_ORDER');
    }
    const funding = await db.query(
      `SELECT id FROM payments
       WHERE order_id = $1 AND status = 'approved' AND refunded_cents = 0
         AND amount_cents = $2 AND currency = 'BRL' LIMIT 2`,
      [order.id, order.price_cents],
    );
    if (funding.rowCount !== 1) throw Error('INVALID_FUNDING');

    const guest = Boolean(order.guest_access_hash);
    const commercial = order.guest_commercial_report ? commercialReportConfiguration() : undefined;
    const quote = order.guest_commercial_report ? commercial?.costCents : guest ? guestProviderCost(order.product_code)
      : order.product_code !== 'basic' ? provider?.quoteCents(order.product_code, { includesRecall: order.includes_recall }) : undefined;
    const max = order.product_code === 'basic' ? quote : Number(process.env.HISTORY_MAX_COST_CENTS);
    if (!quote || !max || !Number.isSafeInteger(quote) || quote <= 0 ||
        !Number.isSafeInteger(max) || max <= 0 || quote > max || quote >= order.price_cents) {
      throw Error('HISTORY_COST_EXCEEDED');
    }
    const providerCode = order.guest_commercial_report || order.product_code === 'basic'
      ? 'placadata' : process.env.HISTORY_PROVIDER;
    if (providerCode !== 'placadata' && providerCode !== 'credpro') throw Error('INVALID_PROVIDER');
    const paidProvider: PaidProvider = providerCode;
    const usesPlacadata = paidProvider === 'placadata';
    // No reservation or upstream request is made when admission fails. The job is deferred.
    if (!await admitPaidProvider(db, paidProvider) || await providerCircuitOpen(db, paidProvider)) {
      const deferred = await db.query(
        `UPDATE jobs SET status='pending', lease_until=NULL, attempts=attempts-1,
           available_at=clock_timestamp()+interval '15 seconds'
         WHERE id=$1 AND attempts=$2 AND status='processing' AND lease_until>clock_timestamp()`,
        [job.id, job.attempts],
      );
      if (!deferred.rowCount) throw Error('LEASE_EXPIRED');
      await db.query('COMMIT');
      return undefined;
    }
    if (usesPlacadata && await placadataBalanceBlocked(db, placadataOperationalBalance()?.observedAt)) {
      throw Error('PLACADATA_BALANCE_RECONCILIATION_REQUIRED');
    }
    if (guest) {
      if (order.guest_provider_cost_cents !== null && quote > order.guest_provider_cost_cents) {
        throw Error('GUEST_PROVIDER_COST_CHANGED');
      }
      const dailyLimit = positiveCents(process.env.GUEST_DAILY_PROVIDER_LIMIT_CENTS);
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended('guest-provider-budget', 0))");
      const { rows: [usage] } = await db.query<{ cents: string }>(
        `SELECT COALESCE(SUM(h.cost_cents),0) AS cents
         FROM history_charge_reservations h JOIN jobs j ON j.id=h.job_id
         JOIN orders o ON o.id=j.order_id
         WHERE o.guest_access_hash IS NOT NULL AND h.reserved_at >= date_trunc('day',now())`,
      );
      if (!dailyLimit || Number(usage.cents) + quote > dailyLimit) throw Error('GUEST_PROVIDER_BUDGET_EXCEEDED');
    }
    const nonce = guest ? null : deliveryNonce();
    const hash = order.guest_access_hash ?? tokenHash(deliveryToken(order.id, nonce!));
    const lease = await db.query(
      `SELECT id FROM jobs WHERE id = $1 AND attempts = $2 AND status = 'processing'
       AND lease_until > clock_timestamp() FOR UPDATE`,
      [job.id, job.attempts],
    );
    if (!lease.rowCount) throw Error('LEASE_EXPIRED');

    const reservation = await db.query(
      `INSERT INTO history_charge_reservations(job_id, cost_cents, provider)
       VALUES ($1, $2, $3) ON CONFLICT (job_id) DO NOTHING`,
      [job.id, quote, paidProvider],
    );
    if (!reservation.rowCount) throw Error('HISTORY_CHARGE_ALREADY_RESERVED');
    await db.query('COMMIT');
    return { order, nonce, hash, commercial };
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

export async function runReportJob(provider?: HistoryProvider) {
  if (process.env.REPORT_WORKER_ENABLED !== 'true') return 'disabled';
  const job = await claimReportJob(Boolean(provider));
  if (!job) return 'idle';
  const startedAt = Date.now();
  let trackedOrder: { plan: string; subject: string | null } | undefined;

  try {
    const admitted = await reserveHistoryCharge(job, provider);
    if (!admitted) return 'deferred';
    const { order, nonce, hash, commercial } = admitted;
    trackedOrder = { plan: order.guest_commercial_report ? 'full' : order.product_code, subject: order.guest_analytics_id };
    void trackServerCommerceEvent('report_processing_started', { plan: trackedOrder.plan }, job.id, trackedOrder.subject);
    let payload;
    if (commercial) {
      payload = await resolveCommercialReportProvider(commercial).lookupCommercial(order.plate);
    } else if (order.product_code === 'basic') {
      const binding = resolveVehicleProvider();
      if (binding.code !== 'placadata') throw Error('INVALID_PROVIDER');
      const identified = await binding.provider.identify(order.plate);
      if (!identified || identified.plate !== order.plate) throw Error('IDENTITY_UNAVAILABLE');
      const { plate, make, model, year } = identified;
      payload = { vehicleIdentity: { plate, make, model, year, source: 'placadata' } };
    } else {
      const activeProvider = order.guest_access_hash ? resolveHistoryProvider() : provider;
      if (!activeProvider) throw Error('INVALID_PROVIDER');
      const report: HistoryReport = await activeProvider.lookup(order.plate, order.product_code, job.id, { includesRecall: order.includes_recall });
      if (![report.auction, report.accident, report.theft, report.restrictions].some(evidence => evidence?.status === 'found' || evidence?.status === 'not_found')) {
        throw Error('HISTORY_COVERAGE_UNAVAILABLE');
      }
      if (order.product_code === 'complete') {
        const details = report.vehicleDetails;
        if (!details || details.plate !== order.plate ||
            (!details.fipe.length && !Object.keys(details.technical).length)) {
          throw Error('COMPLETE_DETAILS_UNAVAILABLE');
        }
      }
      if (order.includes_recall && (!report.recall || report.recall.status === 'unavailable')) {
        throw Error('RECALL_COVERAGE_UNAVAILABLE');
      }
      payload = report;
    }

    const db = await database().connect();
    try {
      await db.query('BEGIN');
      const paid = await db.query(
        "SELECT id FROM orders WHERE id = $1 AND status = 'paid' FOR UPDATE",
        [order.id],
      );
      if (!paid.rowCount) throw Error('ORDER_CHANGED');
      const lease = await db.query(
        `UPDATE jobs SET status = 'done', lease_until = NULL
         WHERE id = $1 AND attempts = $2 AND status = 'processing'
           AND lease_until > clock_timestamp()`,
        [job.id, job.attempts],
      );
      if (!lease.rowCount) throw Error('LEASE_EXPIRED');
      await db.query(
        `INSERT INTO reports(order_id, token_hash, payload, expires_at)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()) + interval '30 days')`,
        [order.id, hash, JSON.stringify(payload), order.guest_access_hash ? order.created_at : null],
      );
      await db.query("UPDATE orders SET status = 'ready' WHERE id = $1", [order.id]);
      if (nonce) await db.query(
        `INSERT INTO jobs(order_id, kind, status, delivery_nonce)
         VALUES ($1, 'deliver-report', 'pending', $2)`,
        [order.id, nonce],
      );
      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
    void trackServerCommerceEvent('report_generated', { plan: trackedOrder.plan, durationMs: Date.now() - startedAt }, job.id, trackedOrder.subject);
    return 'done';
  } catch (error) {
    await recordPlacadataBalanceFailure(error);
    const reviewed = await database().query(
      `UPDATE jobs SET status = 'review', lease_until = NULL
       WHERE id = $1 AND attempts = $2 AND status = 'processing'`,
      [job.id, job.attempts],
    );
    if (reviewed.rowCount && trackedOrder) {
      void trackServerCommerceEvent('report_generation_failed', { plan: trackedOrder.plan, durationMs: Date.now() - startedAt }, job.id, trackedOrder.subject);
    }
    return 'review';
  }
}
