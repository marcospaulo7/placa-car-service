import type {ListingProvider,ListingQuery} from '../domain/listing-provider';
import {compareListings} from '../domain/market-comparison';
export async function marketComparison(provider:ListingProvider,query:ListingQuery,fipeCents:number){
 const listings=await provider.findComparable(query);
 return compareListings(listings,query.modelKey,query.year,fipeCents);
}
