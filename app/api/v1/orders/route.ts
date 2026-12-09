import {createOrder} from '../../../../modules/orders/infrastructure/repository';
import {mercadoPago} from '../../../../modules/payments/infrastructure/mercado-pago';
export async function POST(request:Request){
 // Keep disabled until session ownership, idempotency and reconciliation are wired.
 if(process.env.PAYMENTS_ENABLED!=='true'||process.env.CHECKOUT_RELEASE_READY!=='true')return Response.json({code:'CHECKOUT_DISABLED'},{status:503});
 // Explicit hard gate: this endpoint must not create live preferences before security review.
 return Response.json({code:'CHECKOUT_REVIEW_REQUIRED'},{status:503});
}
