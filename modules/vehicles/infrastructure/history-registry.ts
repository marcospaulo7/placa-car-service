import type {HistoryProvider} from '../domain/history-provider';
import {MockHistoryProvider} from './mock-history';
export function resolveHistoryProvider():HistoryProvider{
 if(process.env.HISTORY_LOOKUP_ENABLED!=='true')throw Error('HISTORY_DISABLED');
 switch(process.env.HISTORY_PROVIDER){
 case 'mock':if(process.env.NODE_ENV!=='production')return new MockHistoryProvider();break;
 }
 throw Error('HISTORY_PROVIDER_NOT_CONFIGURED');
}
