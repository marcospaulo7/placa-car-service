export type CommerceSnapshot = {
  today: string;
  since: string;
  monthStart: string;
  events: { day: string; event: string; hits: number; latency_samples: number; latency_total_ms: number }[];
  previewCost: { day: string; calls: number; cents: number }[];
  sales: { day: string; product: string; orders: number; confirmed: number; delivered: number; revenue: number; provider_cost: number }[];
  conversions: { day: string; confirmed: number }[];
};

function ratio(numerator: number, denominator: number) {
  return denominator > 0 ? numerator / denominator : null;
}

export function summarizeCommerceMetrics(snapshot: CommerceSnapshot) {
  const { today, since, monthStart, previewCost } = snapshot;
  const events = new Map<string, number>();
  let providerLatencySamples = 0;
  let providerLatencyMs = 0;
  for (const entry of snapshot.events) {
    events.set(entry.event, (events.get(entry.event) ?? 0) + entry.hits);
    if (entry.event.startsWith('preview_')) {
      providerLatencySamples += entry.latency_samples;
      providerLatencyMs += entry.latency_total_ms;
    }
  }
  const total = (key: string) => events.get(key) ?? 0;
  const cached = total('preview_cache_identified') + total('preview_cache_not_found');
  const identified = total('preview_identified') + total('preview_cache_identified');
  const conversionCount = snapshot.conversions.reduce((sum, entry) => sum + entry.confirmed, 0);
  const costSince = (start: string) => previewCost.reduce((sum, row) => {
    if (row.day >= start && row.day <= today) {
      sum.reservedCalls += row.calls;
      sum.reservedCents += row.cents;
    }
    return sum;
  }, { reservedCalls: 0, reservedCents: 0 });
  const periodCost = costSince(since);

  const products = new Map<string, { product: string; orders: number; confirmed: number; delivered: number;
    revenueCents: number; providerReservedCents: number; contributionBeforeFeesCents: number }>();
  for (const row of snapshot.sales) {
    const product = products.get(row.product) ?? {
      product: row.product, orders: 0, confirmed: 0, delivered: 0,
      revenueCents: 0, providerReservedCents: 0, contributionBeforeFeesCents: 0,
    };
    product.orders += row.orders;
    product.confirmed += row.confirmed;
    product.delivered += row.delivered;
    product.revenueCents += row.revenue;
    product.providerReservedCents += row.provider_cost;
    product.contributionBeforeFeesCents += row.revenue - row.provider_cost;
    products.set(row.product, product);
  }
  const recognizedRevenue = Array.from(products.values()).reduce((sum, product) => sum + product.revenueCents, 0);
  const reportProviderCost = Array.from(products.values()).reduce((sum, product) => sum + product.providerReservedCents, 0);

  return {
    period: { from: since, through: today, timeZone: 'UTC' },
    preview: {
      requests: snapshot.events.filter(row => row.event.startsWith('preview_')).reduce((sum, row) => sum + row.hits, 0),
      identified,
      cacheHits: cached,
      cacheHitRate: ratio(cached, cached + periodCost.reservedCalls),
      turnstileBlocked: total('preview_turnstile_blocked'),
      rateLimited: total('preview_rate_limited'),
      budgetLimited: total('preview_budget_limited'),
      providerErrors: total('preview_provider_failed'),
      providerLatencySamples,
      averageProviderLatencyMs: ratio(providerLatencyMs, providerLatencySamples),
      cost: { today: costSince(today), monthToDate: costSince(monthStart), period: periodCost },
      confirmedConversions: conversionCount,
      conversionOfIdentifiedPreviews: ratio(conversionCount, identified),
      reservedCentsPerConversion: ratio(periodCost.reservedCents, conversionCount),
    },
    checkout: {
      capacityLimited: total('checkout_capacity_limited'),
      rateLimited: total('checkout_rate_limited'),
      providerErrors: total('checkout_provider_failed'),
      products: Array.from(products.values()).map(product => ({
        ...product,
        averageContributionBeforeFeesCents: ratio(product.contributionBeforeFeesCents, product.delivered),
      })).sort((left, right) => left.product.localeCompare(right.product)),
      contributionBeforeFeesAndAfterPreviewCents: recognizedRevenue - reportProviderCost - periodCost.reservedCents,
    },
  };
}
