import { vehiclePreviewEnabled } from '../../../../modules/consultations/application/vehicle-preview';

const unavailable = { available: false, reason: 'temporarily_unavailable' } as const;

export function GET() {
  return Response.json({
    freePreview: vehiclePreviewEnabled() ? { available: true } : unavailable,
    technicalReport: unavailable,
    fullReport: unavailable,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
