import type {Listing} from './market-comparison';
export type ListingQuery={modelKey:string;year:number;region?:string};
export interface ListingProvider{findComparable(query:ListingQuery):Promise<Listing[]>;}
