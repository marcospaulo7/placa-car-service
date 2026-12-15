type Payment = {
 id:string;
 external_reference:string;
 currency_id:'BRL';
 transaction_amount:number;
};

export type PaymentEvent =
 | {kind:'ignored'}
 | {kind:'invalid'}
 | {kind:'approval'; payment:Payment & {status:'approved'}}
 | {kind:'reversal'; payment:Payment & {status:'refunded'|'charged_back'}}
 | {kind:'partial'; payment:Payment & {transaction_amount_refunded:number}};

function cents(value:unknown){
 if(typeof value!=='number')return null;
 const scaled=value*100;
 const rounded=Math.round(scaled);
 return Number.isSafeInteger(rounded)&&rounded>=0&&Math.abs(scaled-rounded)<=0.000001?rounded:null;
}

export function classifyPaymentEvent(data:unknown,id:string,collectorId:string):PaymentEvent{
 if(!data||typeof data!=='object')return {kind:'invalid'};
 const input=data as Record<string,unknown>;
 if(!collectorId||String(input.collector_id)!==collectorId||String(input.id)!==id)return {kind:'invalid'};
 const status=input.status;
 if(status!=='approved'&&status!=='refunded'&&status!=='charged_back'){
  return typeof status==='string'&&status?{kind:'ignored'}:{kind:'invalid'};
 }
 const total=cents(input.transaction_amount);
 if(typeof input.external_reference!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input.external_reference)||
    input.currency_id!=='BRL'||total===null||total<=0)return {kind:'invalid'};
 const payment:Payment={id,external_reference:input.external_reference,currency_id:'BRL',transaction_amount:total/100};
 if(status!=='approved')return {kind:'reversal',payment:{...payment,status}};

 // Use the cumulative amount when present, even if the detail code is absent.
 const refund=input.transaction_amount_refunded===undefined?0:cents(input.transaction_amount_refunded);
 if(refund===null||refund>total||(refund===0&&input.status_detail==='partially_refunded'))return {kind:'invalid'};
 if(refund===total)return {kind:'reversal',payment:{...payment,status:'refunded'}};
 if(refund>0)return {kind:'partial',payment:{...payment,transaction_amount_refunded:refund/100}};
 return {kind:'approval',payment:{...payment,status:'approved'}};
}

export function classifyPaymentFailure(data: unknown, id: string, collectorId: string) {
 if (!data || typeof data !== 'object') return;
 const input = data as Record<string, unknown>;
 if (!collectorId || String(input.collector_id) !== collectorId || String(input.id) !== id) return;
 if (input.status !== 'rejected' && input.status !== 'cancelled') return;
 const total = cents(input.transaction_amount);
 const reference = input.external_reference;
 if (input.currency_id !== 'BRL' || !total || typeof reference !== 'string' ||
     !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(reference)) return;
 return { orderId: reference, total, reason: input.status };
}
