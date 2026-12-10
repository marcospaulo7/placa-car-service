export type Listing = {id:string;priceCents:number;modelKey:string;year:number};
type FipePrice = {month:string;priceCents:number};

export function latestFipePrice(fipe:readonly FipePrice[]):number|undefined {
  let latestPeriod = '';
  let latestPrice:number|undefined;
  for (const {month,priceCents} of fipe) {
    if (!/^(0[1-9]|1[0-2])\/\d{4}$/.test(month)) continue;
    const period = month.slice(3)+month.slice(0,2);
    const validPrice = Number.isSafeInteger(priceCents) && priceCents > 0 ? priceCents : undefined;
    if (period > latestPeriod) {
      latestPeriod = period;
      latestPrice = validPrice;
    } else if (period === latestPeriod && latestPrice !== validPrice) {
      latestPrice = undefined;
    }
  }
  return latestPrice;
}

export function compareListings(listings:Listing[],modelKey:string,year:number,fipeCents:number) {
  const unique = new Map<string,number|undefined>();
  for (const listing of listings) {
    const {priceCents} = listing;
    const id = listing.id.trim();
    if (!id || listing.modelKey !== modelKey || listing.year !== year ||
        !Number.isSafeInteger(priceCents) || priceCents <= 0) continue;
    if (!unique.has(id)) {
      unique.set(id,priceCents);
    } else if (unique.get(id) !== priceCents) {
      unique.set(id,undefined);
    }
  }
  const prices = [...unique.values()].filter(price=>price!==undefined).sort((a,b)=>a-b);
  if (prices.length < 5 || !Number.isSafeInteger(fipeCents) || fipeCents <= 0) {
    return {status:'unavailable' as const};
  }

  const middle = Math.floor(prices.length / 2);
  const median = prices.length % 2
    ? prices[middle]
    : prices[middle - 1] + Math.round((prices[middle] - prices[middle - 1]) / 2);
  return {
    status:'available' as const,
    kind:'advertised_prices',
    sampleSize:prices.length,
    medianCents:median,
    minCents:prices[0],
    maxCents:prices[prices.length-1],
    differencePercent:(median/fipeCents-1)*100
  };
}
