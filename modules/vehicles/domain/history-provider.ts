export type Evidence={status:'found'|'not_found'|'unavailable';source?:string;observedAt?:string;details?:unknown};
export type HistoryReport={auction:Evidence;accident:Evidence;theft:Evidence;restrictions:Evidence};
export interface HistoryProvider {
 quoteCents(product:'provenance'|'complete'):number;
 lookup(plate:string,product:'provenance'|'complete',requestId:string):Promise<HistoryReport>;
}
