import { availableTechnicalOffer } from '../../../../modules/orders/application/technical-checkout';
import { vehiclePreviewEnabled } from '../../../../modules/consultations/application/vehicle-preview';
import { commercialV2Capabilities } from '../../../../modules/catalog/application/commercial-plans';

export async function GET() {
  const technical = await availableTechnicalOffer().catch(() => undefined);
  return Response.json(commercialV2Capabilities(vehiclePreviewEnabled(), undefined, Boolean(technical)),
    { headers: { 'Cache-Control': 'no-store' } });
}
