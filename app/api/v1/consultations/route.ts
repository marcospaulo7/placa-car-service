import { normalizePlate } from '../../../../modules/vehicles/domain/plate';
import { MockVehicleProvider } from '../../../../modules/consultations/infrastructure/mock-provider';
import { createConsultation,finishConsultation,failConsultation } from '../../../../modules/consultations/infrastructure/repository';
export async function POST(request: Request) {
  let plate: string;
  try { const body=await request.json(); plate=normalizePlate(body.plate); }
  catch { return Response.json({code:'INVALID_PLATE'},{status:400}); }
  if(process.env.NODE_ENV==='production'||process.env.ENABLE_MOCK_PROVIDER!=='true') return Response.json({code:'PROVIDER_DISABLED'},{status:503});
  let id:string|undefined;
  try {
    id=await createConsultation(plate);
    const vehicle=await new MockVehicleProvider().identify(plate);
    await finishConsultation(id,vehicle);
    return Response.json({id,vehicle,simulated:true});
  } catch {
    if(id) await failConsultation(id).catch(()=>{});
    return Response.json({code:'CONSULTATION_FAILED'},{status:503});
  }
}
