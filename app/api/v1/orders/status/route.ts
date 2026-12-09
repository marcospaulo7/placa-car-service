import {z} from 'zod';
import {database} from '../../../../../modules/shared/db';
import {subjectDigest,allowRequest} from '../../../../../modules/shared/request-guards';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 try{
 const session=request.headers.get('x-placa-session')||'';
 if(!/^[A-Za-z0-9_-]{43}$/.test(session))return Response.json({code:'UNAUTHORIZED'},{status:401,headers});
 const owner=subjectDigest(session,process.env.REQUEST_GUARD_SECRET||'');
 if(!await allowRequest('order-status',owner,12))return Response.json({code:'LIMITED'},{status:429,headers});
 const body=z.object({orderId:z.string().uuid()}).safeParse(await request.json());
 if(!body.success)return Response.json({code:'INVALID_REQUEST'},{status:400,headers});
 const result=await database().query(
 `SELECT o.id, o.product_code,
    CASE WHEN o.status = 'paid' AND EXISTS (
      SELECT 1 FROM jobs j WHERE j.order_id = o.id AND j.kind = 'generate-report' AND j.status = 'review'
    ) THEN 'failed' ELSE o.status END AS status
  FROM orders o WHERE o.id = $1 AND o.owner_hash = $2`,
 [body.data.orderId,owner]);
 const row=result.rows[0];if(!row)return Response.json({code:'NOT_FOUND'},{status:404,headers});
 return Response.json({id:row.id,status:row.status,product:row.product_code},{headers});
 }catch{return Response.json({code:'UNAVAILABLE'},{status:503,headers});}
}
