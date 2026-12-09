export type Listing={id:string;priceCents:number;modelKey:string;year:number};
export function compareListings(listings:Listing[],modelKey:string,year:number,fipeCents:number){
 const unique=new Map(listings.filter(x=>x.modelKey===modelKey&&x.year===year&&Number.isSafeInteger(x.priceCents)&&x.priceCents>0).map(x=>[x.id,x.priceCents]));
 const prices=[...unique.values()].sort((a,b)=>a-b);
 if(prices.length<5||!Number.isSafeInteger(fipeCents)||fipeCents<=0)return {status:'unavailable' as const};
 const middle=Math.floor(prices.length/2),median=prices.length%2?prices[middle]:Math.round((prices[middle-1]+prices[middle])/2);
 return {status:'available' as const,kind:'advertised_prices',sampleSize:prices.length,medianCents:median,minCents:prices[0],maxCents:prices[prices.length-1],differencePercent:(median/fipeCents-1)*100};
}
