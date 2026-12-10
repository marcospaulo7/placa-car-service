import { purgeExpiredEmailAuthData } from '../../auth/email-session';
import { guestCheckoutBlockers } from '../../orders/application/guest-config';
import { guestProviderCost } from '../../orders/application/guest-checkout';
import { database } from '../../shared/db';
import { runReportJob } from '../application/report-worker';
import { recoverExpiredJobs } from './recovery';

let started = false;

export function startGuestWorker() {
  if (started) return;
  started = true;
  const blockers = guestCheckoutBlockers();
  if (guestProviderCost('basic') === undefined) blockers.push('PLACADATA_BASIC_CONFIGURATION');
  console.info('Guest checkout configuration: ' + (blockers.join(', ') || 'ready'));
  let nextCleanup = 0;
  async function tick() {
    try {
      if (process.env.REPORT_WORKER_ENABLED === 'true') {
        await recoverExpiredJobs();
        await database().query(
          `INSERT INTO guest_worker_heartbeat(singleton,checked_at) VALUES(true,now())
           ON CONFLICT(singleton) DO UPDATE SET checked_at=excluded.checked_at`,
        );
        await runReportJob();
        if (Date.now() >= nextCleanup) {
          nextCleanup = Date.now() + 60_000;
          await purgeExpiredEmailAuthData();
          await database().query(`
            UPDATE vehicle_preview_reservations SET plate_hash=NULL,vehicle=NULL
            WHERE id IN (
              SELECT id FROM vehicle_preview_reservations
              WHERE plate_hash IS NOT NULL AND expires_at <= clock_timestamp()
              ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
            )
          `);
        }
      }
    } catch {
      console.error('Guest report worker cycle failed');
    } finally {
      setTimeout(() => void tick(), 10_000).unref();
    }
  }
  void tick();
}
