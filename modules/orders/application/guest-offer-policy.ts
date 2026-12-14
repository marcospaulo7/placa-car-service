export const guestProducts = ['basic', 'provenance', 'complete'] as const;
export const commercialReportPriceCents = 1290;

export type GuestProduct = typeof guestProducts[number];

type Environment = Readonly<Record<string, string | undefined>>;
type Readiness = {
  emailAuth: boolean;
  providerCost: (product: GuestProduct) => number | undefined;
};

export function guestOfferPolicy(env: Environment, readiness: Readiness) {
  const commercialV1 = env.GUEST_COMMERCIAL_V1_ENABLED === 'true';
  const emailAccess = commercialV1 || env.GUEST_EMAIL_CHECKOUT_ENABLED === 'true';
  const historyEnabled = env.GUEST_HISTORY_CHECKOUT_ENABLED === 'true';
  const candidates: readonly GuestProduct[] = commercialV1
    ? commercialOffers()
    : historyEnabled ? guestProducts : ['basic'];

  function commercialOffers(): readonly GuestProduct[] {
    return env.GUEST_COMMERCIAL_V1_HISTORY_APPROVED === 'true' && historyEnabled &&
      env.GUEST_EMAIL_CHECKOUT_ENABLED === 'true' && readiness.emailAuth
      ? ['provenance'] : [];
  }

  const costs: Partial<Record<GuestProduct, number>> = {};
  if ((!emailAccess || readiness.emailAuth) &&
      (commercialV1 || readiness.providerCost('basic') !== undefined)) {
    for (const product of candidates) {
      const cost = readiness.providerCost(product);
      if (cost !== undefined) costs[product] = cost;
    }
  }
  return { commercialV1, emailAccess, costs };
}
