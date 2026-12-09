import type {HistoryProvider} from '../domain/history-provider';
import {historyConfiguration} from '../application/history-config';
import {MockHistoryProvider} from './mock-history';
import {PlacadataHistory} from './placadata-history';
import {CredProHistory} from './credpro-history';

export function resolveHistoryProvider():HistoryProvider{
  if(process.env.HISTORY_LOOKUP_ENABLED!=='true')throw Error('HISTORY_DISABLED');
  if(process.env.HISTORY_PROVIDER==='mock'&&process.env.NODE_ENV!=='production')return new MockHistoryProvider();

  const config=historyConfiguration(process.env);
  if(config?.provider==='placadata')return new PlacadataHistory(config.key,config.provenance,undefined,config.complete);
  if(config?.provider==='credpro'){
    return new CredProHistory(config.key,{provenance:config.provenance,complete:config.complete,includesRecall:config.includesRecall,baseComplete:config.baseComplete});
  }
  throw Error('HISTORY_PROVIDER_NOT_CONFIGURED');
}
