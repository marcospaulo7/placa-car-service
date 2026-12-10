import { positiveCents } from '../../vehicles/application/history-config.ts';
import { vehicleLookupConfiguration } from './lookup-release.ts';

export function vehiclePreviewConfiguration(env:Readonly<Record<string,string|undefined>> = process.env) {
  if (env.VEHICLE_PREVIEW_ENABLED !== 'true') return;
  const previewLimit = positiveCents(env.VEHICLE_PREVIEW_DAILY_LIMIT_CENTS);
  const combinedLimit = positiveCents(env.GUEST_DAILY_PROVIDER_LIMIT_CENTS);
  const provider = vehicleLookupConfiguration(env);
  if (provider?.code !== 'placadata' || provider.costCents !== 10 ||
      !previewLimit || !combinedLimit || provider.costCents > Math.min(previewLimit, combinedLimit)) return;
  return { costCents:provider.costCents, previewLimit, combinedLimit };
}
