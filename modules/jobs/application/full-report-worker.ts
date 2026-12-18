import { approvedCommercialPlan } from '../../catalog/application/commercial-plans';
import { fullFulfillmentConfiguration, credProRemainingBalance } from '../../orders/application/full-checkout';
import { lockProviderBalance } from '../../shared/provider-balance';
import { placadataOperationalBalance, remainingPlacadataBalance, recordPlacadataBalanceFailure } from '../../shared/placadata-balance';
import { providerCircuitOpen } from '../../shared/provider-circuit';
import { PlacadataTechnicalReport } from '../../vehicles/infrastructure/placadata-technical-report';
import { PlacadataInsufficientBalance } from '../../vehicles/infrastructure/placadata-billing';
import { createCredProLive } from '../../vehicles/infrastructure/credpro-live';
import { observeProviderRequest } from '../../shared/provider-request-ledger';
import { trackServerCommerceEvent } from '../../observability/posthog';
import { commercialComponentTransaction, completedCommercialPayload, stageCommercialComponents,
  reconcileCommercialComponentTimeouts, processCommercialComponent } from '../infrastructure/commercial-report-components';

const funded=`(SELECT count(*) FROM payments p WHERE p.order_id=o.id AND p.status='approved')=1
  AND EXISTS(SELECT 1 FROM payments p WHERE p.order_id=o.id AND p.status='approved'
    AND p.refunded_cents=0 AND p.amount_cents=o.price_cents AND p.currency='BRL')`;

async function publishFullOrder() {
  return commercialComponentTransaction(async db=>{
    const {rows:[job]}=await db.query<{id:string;order_id:string;access_hash:string;guest_analytics_id:string|null}>(`
      SELECT j.id,o.id AS order_id,o.guest_access_hash AS access_hash,o.guest_analytics_id
      FROM jobs j JOIN orders o ON o.id=j.order_id
      JOIN commercial_full_order_quotes q ON q.order_id=o.id
      WHERE o.product_code='full' AND o.status='paid' AND o.checkout_mode='production' AND o.guest_email_access
        AND o.guest_access_hash IS NOT NULL AND o.created_at>now()-interval '30 days'
        AND j.kind='generate-report' AND j.status='pending' AND ${funded}
        AND 2=(SELECT count(*) FROM commercial_report_components c WHERE c.order_id=o.id AND c.state='ready')
      ORDER BY j.available_at LIMIT 1 FOR UPDATE OF o,j SKIP LOCKED`);
    if (!job) return;
    const payload=await completedCommercialPayload(db,job.order_id);
    if (!payload || payload.plan!=='full') {
      await db.query("UPDATE jobs SET status='review' WHERE id=$1",[job.id]);
      return;
    }
    await db.query(`INSERT INTO reports(order_id,token_hash,payload,expires_at)
      SELECT id,$2,$3,created_at+interval '30 days' FROM orders WHERE id=$1`,[job.order_id,job.access_hash,JSON.stringify(payload)]);
    await db.query("UPDATE orders SET status='ready' WHERE id=$1",[job.order_id]);
    await db.query("UPDATE jobs SET status='done' WHERE id=$1",[job.id]);
    await db.query('DELETE FROM commercial_report_components WHERE order_id=$1',[job.order_id]);
    return job;
  });
}

export async function runFullReportJob(transport?:typeof fetch) {
  const config=fullFulfillmentConfiguration();
  if (!config) return 'idle';
  const completed=await publishFullOrder();
  if (completed) {
    void trackServerCommerceEvent('report_generated',{plan:'full'},completed.id,completed.guest_analytics_id);
    return 'done';
  }
  const {expired,reviewed,candidate}=await commercialComponentTransaction(async db=>{
    const expired=await reconcileCommercialComponentTimeouts(db);
    const {rows:reviewed}=await db.query<{id:string;guest_analytics_id:string|null}>(`
      UPDATE jobs j SET status='review' FROM orders o
      WHERE j.order_id=o.id AND o.product_code='full' AND j.kind='generate-report' AND j.status='pending'
        AND EXISTS(SELECT 1 FROM commercial_report_components c WHERE c.order_id=o.id AND c.state IN ('failed','uncertain'))
      RETURNING j.id,o.guest_analytics_id`);
    const {rows:[job]}=await db.query<{id:string;order_id:string;price_cents:number;guest_analytics_id:string|null;staged:boolean}>(`
      SELECT j.id,o.id AS order_id,o.price_cents,o.guest_analytics_id,
        EXISTS(SELECT 1 FROM commercial_report_components c WHERE c.order_id=o.id) AS staged
      FROM jobs j JOIN orders o ON o.id=j.order_id JOIN commercial_full_order_quotes q ON q.order_id=o.id
      WHERE o.product_code='full' AND o.status='paid' AND o.checkout_mode='production' AND o.guest_email_access
        AND o.created_at>now()-interval '30 days' AND j.kind='generate-report' AND j.status='pending'
        AND j.available_at<=now() AND ${funded}
        AND (NOT EXISTS(SELECT 1 FROM commercial_report_components c WHERE c.order_id=o.id)
          OR EXISTS(SELECT 1 FROM commercial_report_components c WHERE c.order_id=o.id AND
            ((c.state IN ('queued','awaiting_result') AND c.available_at<=now()) OR (c.state='polling' AND c.lease_until<now()))))
      ORDER BY j.available_at LIMIT 1 FOR UPDATE OF o,j SKIP LOCKED`);
    if (!job) return {expired,reviewed,candidate:null};
    // Reservations are already included in these balance calculations, including pending purchases.
    await lockProviderBalance(db,'placadata');
    await lockProviderBalance(db,'credpro');
    const balance=placadataOperationalBalance();
    if (!balance || await remainingPlacadataBalance(db,balance)<0 || await credProRemainingBalance(db)<0 ||
        await providerCircuitOpen(db,'placadata') || await providerCircuitOpen(db,'credpro')) {
      return {expired,reviewed,candidate:null};
    }
    if (!job.staged) {
      const plan=approvedCommercialPlan('full',job.price_cents,process.env,true);
      if (!plan) return {expired,reviewed,candidate:null};
      const {rows:[q]}=await db.query<{cost:number}>(`SELECT placadata_cost_cents+credpro_cost_cents AS cost
        FROM commercial_full_order_quotes WHERE order_id=$1`,[job.order_id]);
      const {rows:[usage]}=await db.query<{cents:string}>(`SELECT COALESCE(sum(h.cost_cents),0) AS cents
        FROM history_charge_reservations h JOIN jobs j ON j.id=h.job_id JOIN orders o ON o.id=j.order_id
        WHERE o.guest_access_hash IS NOT NULL AND h.reserved_at>=date_trunc('day',now())`);
      if (!q || Number(usage.cents)+q.cost>config.dailyLimit) return {expired,reviewed,candidate:null};
      // Composition or contracted cost drift is never a reason to create a new quote automatically.
      await db.query('SAVEPOINT full_stage');
      try {
        if (!await stageCommercialComponents(db,job.order_id,true)) throw Error('COMPONENT_STAGE_FAILED');
        await db.query('INSERT INTO history_charge_reservations(job_id,cost_cents) VALUES($1,$2)',[job.id,q.cost]);
        await db.query('RELEASE SAVEPOINT full_stage');
      } catch {
        await db.query('ROLLBACK TO SAVEPOINT full_stage');
        await db.query('RELEASE SAVEPOINT full_stage');
        await db.query("UPDATE jobs SET status='review' WHERE id=$1",[job.id]);
        return {expired,reviewed:[...reviewed,job],candidate:null};
      }
    }
    return {expired,reviewed,candidate:job};
  });
  for (const id of expired) observeProviderRequest(id,'finished');
  for (const job of reviewed) void trackServerCommerceEvent('report_generation_failed',{plan:'full',reason:'review'},job.id,job.guest_analytics_id);
  if (!candidate) return 'idle';
  const placadata=new PlacadataTechnicalReport(config.key,transport);
  const result=await processCommercialComponent({
    provider:'placadata',environment:'production',
    async create(plate,groups) {
      void trackServerCommerceEvent('report_processing_started',{plan:'full'},candidate.id,candidate.guest_analytics_id);
      try {
        const payload=await placadata.lookup(plate,groups);
        return {kind:'ready',payload,charge:{outcome:'succeeded',chargeState:'estimated'}};
      } catch(error) {
        await recordPlacadataBalanceFailure(error);
        if (!(error instanceof PlacadataInsufficientBalance)) throw error;
        return {kind:'failed',charge:{outcome:'insufficient_balance',chargeState:'uncertain',httpStatus:402}};
      }
    },
  },candidate.order_id);
  // Do not create a second potentially charged request in the same pass after failure/uncertainty.
  if (result!=='idle' && result!=='ready') return result;
  // Only submit CredPro after the technical component is ready; no charge after technical failure.
  const technicalReady=await commercialComponentTransaction(async db=>
    (await db.query("SELECT 1 FROM commercial_report_components WHERE order_id=$1 AND provider='placadata' AND state='ready'",[candidate.order_id])).rowCount===1);
  if (!technicalReady) return result;
  const history=await processCommercialComponent(createCredProLive(process.env,transport),candidate.order_id);
  if (history==='ready') {
    const published=await publishFullOrder();
    if (published) void trackServerCommerceEvent('report_generated',{plan:'full'},published.id,published.guest_analytics_id);
  }
  return history==='idle'?result:history;
}
