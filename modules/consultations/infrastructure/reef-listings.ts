import type {ListingProvider,ListingQuery} from '../domain/listing-provider';
import type {Listing} from '../domain/market-comparison';
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
export class ReefListings implements ListingProvider{
 constructor(private key:string,private transport:typeof fetch=fetch){}
 async findComparable(query:ListingQuery):Promise<Listing[]>{
 if(!this.key||this.key.startsWith('PLACEHOLDER'))throw Error('LISTING_PROVIDER_DISABLED');
 // Canonical key uses explicit make, model, version; never guess a model from a free-text title.
 const [make,model,trim,...extra]=query.modelKey.split('|');
 if(!make||!model||!trim||extra.length||!Number.isInteger(query.year))return [];
 const response=await this.transport('https://api.reefapi.com/webmotors/v1/search',{method:'POST',headers:{'x-api-key':this.key,'Content-Type':'application/json'},body:JSON.stringify({make,model,trim,year_min:query.year,year_max:query.year,condition:'used',page_size:24}),signal:AbortSignal.timeout(15000),redirect:'error',cache:'no-store'});
 if(!response.ok)throw Error('LISTING_PROVIDER_ERROR');
 const raw=await response.json();
 if(raw.ok!==true||!Array.isArray(raw.data?.listings))throw Error('INVALID_LISTING_SCHEMA');
 return raw.data.listings.filter((x:any)=>x?.currency==='BRL'&&x.year_model===query.year&&typeof x.make==='string'&&typeof x.model==='string'&&typeof x.trim==='string'&&norm(x.make)===norm(make)&&norm(x.model)===norm(model)&&norm(x.trim)===norm(trim)&&Number.isSafeInteger(x.listing_id)&&x.listing_id>0&&typeof x.price==='number'&&Number.isSafeInteger(Math.round(x.price*100))&&x.price>0).map((x:any)=>({id:String(x.listing_id),modelKey:query.modelKey,year:x.year_model,priceCents:Math.round(x.price*100)}));
 }
}
