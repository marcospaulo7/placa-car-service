import {database} from '../../../../../modules/shared/db';
import {paymentMatchesCheckout} from '../../../../../modules/payments/domain/checkout-url';
import {mercadoPago} from '../../../../../modules/payments/infrastructure/mercado-pago';
import {reconcileApprovedPayment} from '../../../../../modules/payments/infrastructure/reconcile';
import {reconcileReversal} from '../../../../../modules/payments/infrastructure/refunds';
import {reconcilePartialRefund} from '../../../../../modules/payments/infrastructure/partial-refunds';
import {classifyPaymentEvent} from '../../../../../modules/payments/domain/payment-event';

export async function POST(request:Request){
 const collectorId=process.env.MP_COLLECTOR_ID;
 if(process.env.PAYMENTS_ENABLED!=='true'||!collectorId)return new Response(null,{status:503});
 const ids=new URL(request.url).searchParams.getAll('data.id');
 if(ids.length!==1)return new Response(null,{status:400});
 const [id]=ids;
 const mp=mercadoPago();
 if(!mp.verify(request.headers.get('x-signature')||'',request.headers.get('x-request-id')||'',id))return new Response(null,{status:401});
 try{
  const rawPayment=await mp.payment(id);
  const event=classifyPaymentEvent(rawPayment,id,collectorId);
  if('payment' in event){
   const order=await database().query<{checkout_mode:string|null}>('SELECT checkout_mode FROM orders WHERE id=$1',[event.payment.external_reference]);
   if(!paymentMatchesCheckout(rawPayment,order.rows[0]?.checkout_mode,process.env.MP_CHECKOUT_MODE))return new Response(null,{status:409});
  }
  switch(event.kind){
   case 'invalid': return new Response(null,{status:409});
   case 'ignored': return new Response(null,{status:204});
   case 'approval': return new Response(null,{status:await reconcileApprovedPayment(event.payment)?204:409});
   case 'reversal': return new Response(null,{status:await reconcileReversal(event.payment)?204:409});
   case 'partial': return new Response(null,{status:await reconcilePartialRefund(event.payment)?204:409});
  }
 }catch{return new Response(null,{status:503});}
}
