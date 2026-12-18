import { availableFullOffer } from '../../../../modules/orders/application/full-checkout';
import { availableTechnicalOffer } from '../../../../modules/orders/application/technical-checkout';
import { vehiclePreviewEnabled } from '../../../../modules/consultations/application/vehicle-preview';
import { commercialV2Capabilities } from '../../../../modules/catalog/application/commercial-plans';

export async function GET() {
  const [technical,full] = await Promise.all([availableTechnicalOffer().catch(() => undefined),availableFullOffer().catch(() => undefined)]);
  return Response.json(commercialV2Capabilities(vehiclePreviewEnabled(), undefined, Boolean(technical), Boolean(full)),
    { headers: { 'Cache-Control': 'no-store' } });
}
