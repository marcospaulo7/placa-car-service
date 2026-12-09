import {recoverReport} from '../../../../../modules/reports/application/recover';
import {deliverReport} from '../../../../../modules/notifications/application/report-delivery';
import {subjectDigest,allowRequest} from '../../../../../modules/shared/request-guards';
import {z} from 'zod';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 if(process.env.EMAIL_ENABLED!=='true')return Response.json({code:'UNAVAILABLE'},{status:503,headers});
 try{
 const session=request.headers.get('x-placa-session')||'';
 if(!/^[A-Za-z0-9_-]{43}$/.test(session))return Response.json({code:'UNAUTHORIZED'},{status:401,headers});
 const owner=subjectDigest(session,process.env.REQUEST_GUARD_SECRET||'');
 if(!await allowRequest('report-recovery',owner,2))return Response.json({code:'LIMITED'},{status:429,headers});
 const body=z.object({orderId:z.string().uuid()}).safeParse(await request.json());
 if(!body.success)return Response.json({code:'INVALID_REQUEST'},{status:400,headers});
 await recoverReport(body.data.orderId,owner,deliverReport);
 return Response.json({accepted:true},{status:202,headers});
 }catch{return Response.json({code:'UNAVAILABLE'},{status:503,headers});}
}
