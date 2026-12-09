import {purgeExpiredData} from '../../shared/retention';
import {runDeliveryJob} from '../application/delivery-worker';
import {recoverExpiredJobs} from './recovery';
import {runReportJob} from '../application/report-worker';
import {resolveHistoryProvider} from '../../vehicles/infrastructure/history-registry';
import {createReportDelivery} from '../../notifications/application/report-delivery';
import {resolveEmailProvider} from '../../notifications/infrastructure/provider-registry';
export async function runOnce(){
 if(process.env.REPORT_WORKER_ENABLED!=='true'||process.env.HISTORY_LOOKUP_ENABLED!=='true'||process.env.EMAIL_ENABLED!=='true')return 'disabled';
 if(process.env.HISTORY_PROVIDER==='mock')throw Error('SIMULATED_HISTORY_NOT_ALLOWED');
 await recoverExpiredJobs();
 if(process.env.DATA_RETENTION_ENABLED==='true')await purgeExpiredData();
 const deliver=createReportDelivery(resolveEmailProvider(),process.env.APP_BASE_URL||'');
 const delivery=await runDeliveryJob(deliver);
 if(delivery!=='idle')return delivery;
 return runReportJob(resolveHistoryProvider());
}
