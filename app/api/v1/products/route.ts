import {database} from '../../../../modules/shared/db';
export async function GET(){
 const headers={'Cache-Control':'no-store'};
 try{
 const result=await database().query('SELECT code,price_cents,active FROM products ORDER BY price_cents');
 const enabled=process.env.PAYMENTS_ENABLED==='true'&&process.env.CHECKOUT_RELEASE_READY==='true'&&process.env.HISTORY_LOOKUP_ENABLED==='true'&&process.env.REPORT_WORKER_ENABLED==='true'&&process.env.EMAIL_ENABLED==='true';
 return Response.json({products:result.rows.map(p=>({code:p.code,priceCents:p.price_cents,active:p.active&&(p.code==='free'?process.env.VEHICLE_LOOKUP_ENABLED==='true':enabled)}))},{headers});
 }catch{return Response.json({code:'UNAVAILABLE'},{status:503,headers});}
}
