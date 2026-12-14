import { vehiclePreviewEnabled } from '../../../../modules/consultations/application/vehicle-preview';
import { commercialV2Capabilities } from '../../../../modules/catalog/application/commercial-plans';

export function GET() {
  return Response.json(commercialV2Capabilities(vehiclePreviewEnabled()),
    { headers: { 'Cache-Control': 'no-store' } });
}
