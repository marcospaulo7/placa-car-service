import {mercadoPago} from '../../../../../modules/payments/infrastructure/mercado-pago';
import {reconcileApprovedPayment} from '../../../../../modules/payments/infrastructure/reconcile';
import {reconcileReversal} from '../../../../../modules/payments/infrastructure/refunds';
import {reconcilePartialRefund} from '../../../../../modules/payments/infrastructure/partial-refunds';
export async function POST(request:Request){
 if(process.env.PAYMENTS_ENABLED!=='true')return new Response(null,{status:503});
 const url=new URL(request.url),id=url.searchParams.get('data.id')||'';
 const mp=mercadoPago();
 if(!mp.verify(request.headers.get('x-signature')||'',request.headers.get('x-request-id')||'',id))return new Response(null,{status:401});
 try{
 const payment=await mp.payment(id);
 if(!process.env.MP_COLLECTOR_ID||String(payment.collector_id)!==process.env.MP_COLLECTOR_ID)return new Response(null,{status:403});
 if(String(payment.id)!==id)return new Response(null,{status:400});
 if(payment.status==='approved'&&payment.status_detail==='partially_refunded')return new Response(null,{status:await reconcilePartialRefund({...payment,id:String(payment.id)})?204:409});
 if(payment.status==='approved'&&!(await reconcileApprovedPayment({...payment,id:String(payment.id)})))return new Response(null,{status:409});
 if(['refunded','charged_back'].includes(payment.status)&&!(await reconcileReversal({...payment,id:String(payment.id)})))return new Response(null,{status:409});
 return new Response(null,{status:204});
 }catch{return new Response(null,{status:503});}
}
