export class PlacadataInsufficientBalance extends Error {
  readonly balanceCents?: number;
  readonly estimatedCostCents?: number;
  readonly coveredByPackage?: boolean;

  constructor(balanceCents?: number, estimatedCostCents?: number, coveredByPackage?: boolean) {
    super('PLACADATA_INSUFFICIENT_BALANCE');
    this.balanceCents = balanceCents;
    this.estimatedCostCents = estimatedCostCents;
    this.coveredByPackage = coveredByPackage;
  }
}

function cents(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= 0 && value <= 2_147_483_647 ? value : undefined;
}

export async function checkPlacadataBalance(response: Response) {
  if (response.status !== 402) return;
  const body: unknown = await response.json().catch(() => null);
  const details = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  throw new PlacadataInsufficientBalance(
    cents(details.saldoCentavos), cents(details.custoEstimadoCentavos),
    typeof details.cobertoPorPacote === 'boolean' ? details.cobertoPorPacote : undefined,
  );
}
