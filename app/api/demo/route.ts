import {createDemoFlow} from '../../../modules/demo/flow.mjs';
export const runtime='nodejs';
const flow=createDemoFlow();
export async function POST(request:Request){
 if(process.env.NODE_ENV==='production'||process.env.ENABLE_MOCK_PROVIDER!=='true')return Response.json({code:'DEMO_DISABLED'},{status:404});
 try{
 const b=await request.json();
 switch(b.action){
 case 'consult':return Response.json(flow.consult(b.plate,b.key));
 case 'order':return Response.json(flow.order(b.consultationId,b.product,b.email));
 case 'confirm':return Response.json(flow.confirm(b.id,b.amount));
 case 'report':return Response.json(flow.report(b.token),{headers:{'Cache-Control':'no-store'}});
 default:return Response.json({code:'INVALID_ACTION'},{status:400});
 }
 }catch{return Response.json({code:'DEMO_REQUEST_FAILED'},{status:400});}
}
