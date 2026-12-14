import {commercialReportConfiguration} from '../application/commercial-report-config.ts';
import type {CommercialReportProvider} from '../domain/commercial-report.ts';
import type {HistoryProvider} from '../domain/history-provider';
import {historyConfiguration} from '../application/history-config';
import {PlacadataHistory} from './placadata-history';
import {CredProHistory} from './credpro-history';

export function resolveHistoryProvider():HistoryProvider{
  if(process.env.HISTORY_LOOKUP_ENABLED!=='true')throw Error('HISTORY_DISABLED');

  const config=historyConfiguration(process.env);
  if(config?.provider==='placadata')return new PlacadataHistory(config.key,config.provenance,undefined,config.complete);
  if(config?.provider==='credpro'){
    return new CredProHistory(config.key,{provenance:config.provenance,complete:config.complete,includesRecall:config.includesRecall,baseComplete:config.baseComplete});
  }
  throw Error('HISTORY_PROVIDER_NOT_CONFIGURED');
}

export function resolveCommercialReportProvider(
  config: NonNullable<ReturnType<typeof commercialReportConfiguration>>,
): CommercialReportProvider {
  const provider = new PlacadataHistory(config.key, config.costCents);
  return { lookupCommercial: plate => provider.lookupCommercial(plate, config.chassisApproved) };
}
