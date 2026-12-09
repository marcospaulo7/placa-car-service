import type {ListingProvider} from '../domain/listing-provider';
import {ReefListings} from './reef-listings';
export function resolveListingProvider():ListingProvider{
 if(process.env.LISTING_LOOKUP_ENABLED!=='true'||process.env.LISTING_COMMERCIAL_APPROVED!=='true')throw Error('LISTING_DISABLED');
 if(process.env.LISTING_PROVIDER==='reef')return new ReefListings(process.env.REEF_API_KEY||'');
 throw Error('UNKNOWN_LISTING_PROVIDER');
}

export function optionalMarketBinding(){
 if(process.env.LISTING_LOOKUP_ENABLED!=='true'||process.env.LISTING_COMMERCIAL_APPROVED!=='true')return undefined;
 const costCents=Number(process.env.LISTING_LOOKUP_COST_CENTS);
 if(!Number.isSafeInteger(costCents)||costCents<=0||!process.env.REEF_API_KEY||process.env.REEF_API_KEY.startsWith('PLACEHOLDER'))return undefined;
 try{return {provider:resolveListingProvider(),costCents};}catch{return undefined;}
}
