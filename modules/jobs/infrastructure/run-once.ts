import { runFullReportJob } from '../application/full-report-worker';
import { runTechnicalReportJob } from '../application/technical-report-worker';
import {purgeExpiredData} from '../../shared/retention';
import {runDeliveryJob} from '../application/delivery-worker';
import {recoverExpiredJobs} from './recovery';
import {runReportJob} from '../application/report-worker';
import {resolveHistoryProvider} from '../../vehicles/infrastructure/history-registry';
import {createReportDelivery} from '../../notifications/application/report-delivery';
import {resolveEmailProvider} from '../../notifications/infrastructure/provider-registry';
export async function runOnce(){
 if(process.env.REPORT_WORKER_ENABLED!=='true')return 'disabled';
 const retentionEnabled=process.env.DATA_RETENTION_ENABLED==='true';
 if(retentionEnabled)await purgeExpiredData();
 await recoverExpiredJobs();
 const guest=await runReportJob();
 if(guest!=='idle' && guest!=='deferred')return guest;
 const technical=await runTechnicalReportJob();
 if(technical!=='idle' && technical!=='disabled')return technical;
 const full=await runFullReportJob();
 if(full!=='idle')return full;
 if(process.env.EMAIL_ENABLED==='true'){
   const deliver=createReportDelivery(resolveEmailProvider(),process.env.APP_BASE_URL||'');
   const delivery=await runDeliveryJob(deliver);
   if(delivery!=='idle')return delivery;
   if(process.env.HISTORY_LOOKUP_ENABLED==='true' && process.env.HISTORY_PROVIDER!=='mock'){
     return runReportJob(resolveHistoryProvider());
   }
 }
 return retentionEnabled?'maintained':'idle';
}
