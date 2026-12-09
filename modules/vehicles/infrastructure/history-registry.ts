import type {HistoryProvider} from '../domain/history-provider';
import {MockHistoryProvider} from './mock-history';
import {PlacadataHistory} from './placadata-history';
import {CredProHistory} from './credpro-history';
export function resolveHistoryProvider():HistoryProvider{
 if(process.env.HISTORY_LOOKUP_ENABLED!=='true')throw Error('HISTORY_DISABLED');
 switch(process.env.HISTORY_PROVIDER){
 case 'credpro':return new CredProHistory(process.env.CREDPRO_API_KEY||'',{provenance:Number(process.env.CREDPRO_PROVENANCE_MAX_CENTS),complete:Number(process.env.CREDPRO_COMPLETE_MAX_CENTS)});
 case 'placadata':return new PlacadataHistory(process.env.PLACADATA_API_KEY||'',Number(process.env.PLACADATA_HISTORY_COST_CENTS));
 case 'mock':if(process.env.NODE_ENV!=='production')return new MockHistoryProvider();break;
 }
 throw Error('HISTORY_PROVIDER_NOT_CONFIGURED');
}
