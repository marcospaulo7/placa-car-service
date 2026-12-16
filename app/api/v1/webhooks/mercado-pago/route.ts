import {database} from '../../../../../modules/shared/db';
import {paymentMatchesCheckout} from '../../../../../modules/payments/domain/checkout-url';
import {mercadoPago} from '../../../../../modules/payments/infrastructure/mercado-pago';
import {reconcileApprovedPayment} from '../../../../../modules/payments/infrastructure/reconcile';
import {reconcileReversal} from '../../../../../modules/payments/infrastructure/refunds';
import {reconcilePartialRefund} from '../../../../../modules/payments/infrastructure/partial-refunds';
import {posthogConfiguration,trackServerCommerceEvent} from '../../../../../modules/observability/posthog';
import {classifyPaymentEvent,classifyPaymentFailure} from '../../../../../modules/payments/domain/payment-event';

import { claimPaymentNotification, finishPaymentNotification } from '../../../../../modules/payments/infrastructure/webhook-receipts';
import {requestDigest} from '../../../../../modules/shared/request-guards';

export async function POST(request:Request){
 const collectorId=process.env.MP_COLLECTOR_ID;
 if(process.env.PAYMENTS_ENABLED!=='true'||!collectorId)return new Response(null,{status:503});
 const ids=new URL(request.url).searchParams.getAll('data.id');
 if(ids.length!==1)return new Response(null,{status:400});
 const [id]=ids;
 const mp=mercadoPago();
 const signature=request.headers.get('x-signature')||'';
 const requestId=request.headers.get('x-request-id')||'';
 if(!mp.verify(signature,requestId,id))return new Response(null,{status:401});
 const timestamp=signature.split(',').map(field=>field.trim()).find(field=>field.startsWith('ts='));
 const hash=requestDigest(JSON.stringify([id,requestId,timestamp]));
 try{
  const claim=await claimPaymentNotification(hash);
  if(!claim.token)return new Response(null,{status:claim.responseStatus ?? 503});
  const response=await handleVerifiedPayment(mp,id,collectorId);
  await finishPaymentNotification(hash,claim.token,response.status);
  return response;
 }catch{return new Response(null,{status:503});}
}

async function handleVerifiedPayment(mp:ReturnType<typeof mercadoPago>, id:string, collectorId:string){
 try{
  const rawPayment=await mp.payment(id);
  const event=classifyPaymentEvent(rawPayment,id,collectorId);
  if('payment' in event){
   const order=await database().query<{checkout_mode:string|null}>('SELECT checkout_mode FROM orders WHERE id=$1',[event.payment.external_reference]);
   if(!paymentMatchesCheckout(rawPayment,order.rows[0]?.checkout_mode,process.env.MP_CHECKOUT_MODE))return new Response(null,{status:409});
  }
  switch(event.kind){
   case 'invalid': return new Response(null,{status:409});
   case 'ignored': {
    if (posthogConfiguration()) {
     const failure = classifyPaymentFailure(rawPayment, id, collectorId);
     if (failure) {
      void (async () => {
       try {
        const {rows:[order]} = await database().query<{
         checkout_mode:string; price_cents:number; guest_analytics_id:string|null;
         guest_commercial_report:boolean; product_code:string;
        }>('SELECT checkout_mode,price_cents,guest_analytics_id,guest_commercial_report,product_code FROM orders WHERE id=$1',[failure.orderId]);
        if (order?.guest_analytics_id && order.price_cents === failure.total &&
            paymentMatchesCheckout(rawPayment,order.checkout_mode,process.env.MP_CHECKOUT_MODE)) {
         trackServerCommerceEvent('payment_failed', {
          provider:'mercado_pago', reason:failure.reason, plan:order.guest_commercial_report ? 'full' : order.product_code,
         },id,order.guest_analytics_id);
        }
       } catch {
        // Analytics must not affect webhook acknowledgement.
       }
      })();
     }
    }
    return new Response(null,{status:204});
   }
   case 'approval': return new Response(null,{status:await reconcileApprovedPayment(event.payment)?204:409});
   case 'reversal': return new Response(null,{status:await reconcileReversal(event.payment)?204:409});
   case 'partial': return new Response(null,{status:await reconcilePartialRefund(event.payment)?204:409});
  }
 }catch{return new Response(null,{status:503});}
}
