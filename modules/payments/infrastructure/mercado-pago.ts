import {createHmac,timingSafeEqual} from 'node:crypto';
import {appOrigin} from '../../shared/app-origin.ts';
type Config={accessToken:string;webhookSecret:string;baseUrl:string;enabled:boolean};
export class MercadoPago {
 private readonly config:Config;
 private readonly transport:typeof fetch;
 constructor(config:Config,transport:typeof fetch=fetch){
  this.config=config;
  this.transport=transport;
 }
 private async request(path:string,method='GET',body?:unknown){
  if(!this.config.enabled||!this.config.accessToken)throw Error('PAYMENTS_DISABLED');
  const response=await this.transport('https://api.mercadopago.com'+path,{method,headers:{Authorization:'Bearer '+this.config.accessToken,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000),cache:'no-store',redirect:'error'});
  if(!response.ok)throw Error('PAYMENT_PROVIDER_ERROR');
  return response.json() as Promise<unknown>;
 }
 async checkout(order:{id:string;priceCents:number;title:string;guestExpiresAt?:Date}){
  if(!Number.isSafeInteger(order.priceCents)||order.priceCents<=0)throw Error('INVALID_PRICE');
  const base=appOrigin(this.config.baseUrl);
  const result=new URL(order.guestExpiresAt ? '/minhas-consultas' : '/checkout/result',base);
  if(order.guestExpiresAt)result.searchParams.set('pedido',order.id);
  const resultUrl=result.href;
  return this.request('/checkout/preferences','POST',{external_reference:order.id,...(order.guestExpiresAt ? {expires:true,expiration_date_to:order.guestExpiresAt.toISOString(),
    payment_methods:{excluded_payment_types:[{id:'ticket'},{id:'atm'}]}} : {}),items:[{id:order.id,title:order.title,quantity:1,currency_id:'BRL',unit_price:order.priceCents/100}],notification_url:new URL('/api/webhooks/mercado-pago',base).href,back_urls:{success:resultUrl,pending:resultUrl,failure:resultUrl}});
 }
 payment(id:string){if(!/^\d+$/.test(id))throw Error('INVALID_PAYMENT_ID');return this.request('/v1/payments/'+id);}
 verify(signature:string,requestId:string,dataId:string,now=Date.now()){
  if(!this.config.webhookSecret||signature.length>512||!/^[A-Za-z0-9_-]{1,128}$/.test(requestId)||!/^[0-9]{1,32}$/.test(dataId))return false;
  const fields=new Map<string,string>();
  for(const entry of signature.split(',')){
   const [key,value,...extra]=entry.trim().split('=');
   if(!key||!value||extra.length||fields.has(key))return false;
   fields.set(key,value);
  }
  const timestamp=fields.get('ts')??'';
  const digest=fields.get('v1')??'';
  if(!/^(?:[0-9]{10}|[0-9]{13})$/.test(timestamp)||!/^[a-f0-9]{64}$/i.test(digest))return false;
  const timestampMs=Number(timestamp)*(timestamp.length===10?1000:1);
  if(Math.abs(now-timestampMs)>300000)return false;
  const expected=createHmac('sha256',this.config.webhookSecret).update('id:'+dataId+';request-id:'+requestId+';ts:'+timestamp+';').digest();
  return timingSafeEqual(expected,Buffer.from(digest,'hex'));
 }
}
export function mercadoPago(){return new MercadoPago({accessToken:process.env.MP_ACCESS_TOKEN||'',webhookSecret:process.env.MP_WEBHOOK_SECRET||'',baseUrl:process.env.APP_BASE_URL||'',enabled:process.env.PAYMENTS_ENABLED==='true'});}
