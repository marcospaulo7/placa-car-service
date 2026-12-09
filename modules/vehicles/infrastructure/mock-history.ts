import type {HistoryProvider,HistoryReport} from '../domain/history-provider';
export class MockHistoryProvider implements HistoryProvider{
 quoteCents(){return 0;}
 async lookup():Promise<HistoryReport>{
 if(process.env.NODE_ENV==='production')throw Error('MOCK_DISABLED');
 return {auction:{status:'unavailable'},accident:{status:'unavailable'},theft:{status:'unavailable'},restrictions:{status:'unavailable'}};
 }
}
