import { z } from 'zod';
import { vehiclePreviewConfiguration } from '../../../../modules/consultations/application/preview-release';
import { previewVehicle } from '../../../../modules/consultations/application/vehicle-preview';
import { resolveVehicleProvider } from '../../../../modules/consultations/infrastructure/provider-registry';
import { subjectDigest } from '../../../../modules/shared/request-guards';
import { normalizePlate } from '../../../../modules/vehicles/domain/plate';

const headers = { 'Cache-Control':'no-store' };
const schema = z.object({plate:z.string().max(12)}).strict();

export async function POST(request:Request) {
  const budget = vehiclePreviewConfiguration();
  if (!budget) return Response.json({status:'unavailable'},{status:503,headers});
  const session = request.headers.get('x-placa-session') ?? '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(session)) {
    return Response.json({status:'unavailable'},{status:401,headers});
  }
  const body = schema.safeParse(await request.json().catch(()=>null));
  if (!body.success) return Response.json({status:'unavailable'},{status:400,headers});
  let plate:string;
  try {
    plate = normalizePlate(body.data.plate);
  } catch {
    return Response.json({status:'unavailable'},{status:400,headers});
  }

  try {
    const binding = resolveVehicleProvider();
    if (binding.code !== 'placadata' || binding.costCents !== budget.costCents) {
      return Response.json({status:'unavailable'},{status:503,headers});
    }
    const sessionHash = subjectDigest(session,process.env.REQUEST_GUARD_SECRET ?? '');
    const result = await previewVehicle(plate,sessionHash,binding.provider,budget);
    const status = result.status === 'identified' ? 200 : result.status === 'not_found' ? 404
      : result.status === 'limited' ? 429 : 503;
    return Response.json(result,{status,headers});
  } catch {
    return Response.json({status:'unavailable'},{status:503,headers});
  }
}
