import { normalizePlate } from '../../../../modules/vehicles/domain/plate';
import { MockVehicleProvider } from '../../../../modules/consultations/infrastructure/mock-provider';
export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production' || process.env.ENABLE_MOCK_PROVIDER !== 'true') return Response.json({code:'PROVIDER_DISABLED'}, {status:503});
  let plate: string;
  try {
    const body = await request.json();
    plate = normalizePlate(body.plate);
  } catch { return Response.json({code:'INVALID_PLATE'}, {status:400}); }
  const vehicle = await new MockVehicleProvider().identify(plate);
  return Response.json({vehicle, simulated:true});
}
