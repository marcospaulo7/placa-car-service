import { readSmallJson } from '../../../../modules/shared/request-body';
import { z } from 'zod';
import { vehiclePreviewConfiguration } from '../../../../modules/consultations/application/preview-release';
import { previewVehicle } from '../../../../modules/consultations/application/vehicle-preview';
import { validPreviewRequest } from '../../../../modules/consultations/infrastructure/preview-verification';
import { issuePreviewReceipt } from '../../../../modules/observability/preview-attribution';
import { recordPreviewOutcome } from '../../../../modules/observability/preview-events';
import { normalizePlate } from '../../../../modules/vehicles/domain/plate';

const headers = { 'Cache-Control':'no-store' };
const schema = z.object({plate:z.string().max(12),turnstileToken:z.string().min(1).max(2048).optional()}).strict();

export function GET() {
  const config = vehiclePreviewConfiguration();
  return Response.json(config
    ? {enabled:true,turnstileRequired:true,turnstileSiteKey:config.turnstileSiteKey}
    : {enabled:false,turnstileRequired:false}, {headers});
}

export async function POST(request:Request) {
  const config = vehiclePreviewConfiguration();
  if (!config) return Response.json({status:'unavailable'},{status:503,headers});
  const session = request.headers.get('x-placa-session') ?? '';
  const timestamp = request.headers.get('x-placa-preview-timestamp') ?? '';
  const signature = request.headers.get('x-placa-preview-signature') ?? '';
  const ip = request.headers.get('x-placa-preview-ip') ?? '';
  const body = schema.safeParse(await readSmallJson(request));
  if (!body.success) return Response.json({status:'unavailable'},{status:400,headers});
  const { plate: rawPlate, turnstileToken } = body.data;
  if (!validPreviewRequest(config.bffSecret, signature, timestamp, session, ip, rawPlate, turnstileToken ?? '')) {
    return Response.json({status:'unavailable'},{status:401,headers});
  }
  let plate: string;
  try {
    plate = normalizePlate(rawPlate);
  } catch {
    await recordPreviewOutcome('invalid_request');
    return Response.json({status:'unavailable'},{status:400,headers});
  }
  if (!turnstileToken) {
    await recordPreviewOutcome('turnstile_blocked');
    return Response.json({status:'turnstile_required'},{status:422,headers});
  }

  try {
    const result = await previewVehicle(plate,session,ip,turnstileToken,config);
    const status = result.status === 'identified' ? 200 : result.status === 'not_found' ? 404
      : result.status === 'limited' ? 429 : result.status === 'turnstile_invalid' ? 422 : 503;
    const payload = result.status === 'identified' ? { ...result, previewReceipt: issuePreviewReceipt(plate, session) } : result;
    return Response.json(payload,{status,headers:status === 429 ? {...headers,'Retry-After':'3600'} : headers});
  } catch {
    return Response.json({status:'unavailable'},{status:503,headers});
  }
}
