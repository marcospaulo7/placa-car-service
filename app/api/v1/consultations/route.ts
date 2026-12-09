import {z} from 'zod';
import {lookup} from '../../../../modules/consultations/application/lookup';
import {Placadata} from '../../../../modules/consultations/infrastructure/placadata';
import {subjectDigest} from '../../../../modules/shared/request-guards';
import {normalizePlate} from '../../../../modules/vehicles/domain/plate';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 if(process.env.VEHICLE_LOOKUP_ENABLED!=='true'||!process.env.PLACADATA_API_KEY||process.env.PLACADATA_API_KEY.startsWith('PLACEHOLDER'))return Response.json({code:'PROVIDER_DISABLED'},{status:503,headers});
 try{
 const session=request.headers.get('x-placa-session')||'';
 if(!/^[A-Za-z0-9_-]{43}$/.test(session))return Response.json({code:'UNAUTHORIZED'},{status:401,headers});
 const body=z.object({plate:z.string().max(12),key:z.string().regex(/^[A-Za-z0-9_-]{16,128}$/)}).safeParse(await request.json());
 if(!body.success)return Response.json({code:'INVALID_REQUEST'},{status:400,headers});
 let plate;try{plate=normalizePlate(body.data.plate);}catch{return Response.json({code:'INVALID_PLATE'},{status:400,headers});}
 const cost=Number(process.env.PLACADATA_LOOKUP_COST_CENTS);
 if(!Number.isSafeInteger(cost)||cost<=0)return Response.json({code:'PROVIDER_DISABLED'},{status:503,headers});
 const result=await lookup({plate,key:body.data.key,subjectHash:subjectDigest(session,process.env.REQUEST_GUARD_SECRET||'')},new Placadata(process.env.PLACADATA_API_KEY,true),cost);
 return Response.json(result,{status:result.status==='ready'?200:result.status==='pending'?202:result.status==='not_found'?404:result.status==='conflict'?409:result.status==='limited'?429:503,headers});
 }catch{return Response.json({code:'UNAVAILABLE'},{status:503,headers});}
}
