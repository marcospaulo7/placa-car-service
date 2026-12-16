import { readSmallJson } from '../../../../../modules/shared/request-body';
import {recoverReport} from '../../../../../modules/reports/application/recover';
import {subjectDigest,allowRequest} from '../../../../../modules/shared/request-guards';
import {z} from 'zod';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 if(process.env.EMAIL_ENABLED!=='true')return Response.json({code:'UNAVAILABLE'},{status:503,headers});
 try{
 const body=z.object({orderId:z.string().uuid(),email:z.string().trim().email().max(254)}).safeParse(await readSmallJson(request));
 if(!body.success)return Response.json({code:'INVALID_REQUEST'},{status:400,headers});
 const secret=process.env.REQUEST_GUARD_SECRET||'';
 const order=subjectDigest(body.data.orderId.toLowerCase(),secret);
 const email=subjectDigest(body.data.email.toLowerCase(),secret);
 if(!await allowRequest('recovery-global',subjectDigest('global',secret),30)||!await allowRequest('recovery-order',order,2)||!await allowRequest('recovery-email',email,2))return Response.json({accepted:true},{status:202,headers});
 try {
   await recoverReport(body.data.orderId, body.data.email);
 } catch {
   // Enqueue failures must not expose whether the lookup matched a purchase.
   console.error('REPORT_RECOVERY_ENQUEUE_FAILED');
 }
 return Response.json({accepted:true},{status:202,headers});
 }catch{return Response.json({code:'UNAVAILABLE'},{status:503,headers});}
}
