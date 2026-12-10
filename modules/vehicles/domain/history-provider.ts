export type Evidence={status:'found'|'not_found'|'unavailable';source?:string;observedAt?:string;details?:unknown};
export type HistoryReport = {
  auction: Evidence;
  accident: Evidence;
  theft: Evidence;
  restrictions: Evidence;
  recall?: Evidence;
  vehicleIdentity?: { plate: string; make: string; model: string; year: number; source?: 'placadata' };
  vehicleDetails?: {
    plate: string;
    make: string;
    model: string;
    year: number;
    technical: Record<string, string>;
    fipe: { month: string; priceCents: number }[];
  };
};
export interface HistoryProvider {
 quoteCents(product:'provenance'|'complete', options?: { includesRecall: boolean }):number;
 lookup(plate:string,product:'provenance'|'complete',requestId:string, options?: { includesRecall: boolean }):Promise<HistoryReport>;
}
