import {createHmac,timingSafeEqual} from 'node:crypto';
type Config={accessToken:string;webhookSecret:string;baseUrl:string;enabled:boolean};
export class MercadoPago {
 constructor(private config:Config,private transport:typeof fetch=fetch){}
 private async request(path:string,method='GET',body?:unknown){
  if(!this.config.enabled||!this.config.accessToken)throw Error('PAYMENTS_DISABLED');
  const response=await this.transport('https://api.mercadopago.com'+path,{method,headers:{Authorization:'Bearer '+this.config.accessToken,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(!response.ok)throw Error('PAYMENT_PROVIDER_ERROR');
  return response.json();
 }
 async checkout(order:{id:string;priceCents:number;title:string}){
  if(!Number.isSafeInteger(order.priceCents)||order.priceCents<=0)throw Error('INVALID_PRICE');
  const base=new URL(this.config.baseUrl);
  if(base.protocol!=='https:')throw Error('INVALID_RETURN_URL');
  return this.request('/checkout/preferences','POST',{external_reference:order.id,items:[{id:order.id,title:order.title,quantity:1,currency_id:'BRL',unit_price:order.priceCents/100}],notification_url:new URL('/api/webhooks/mercado-pago',base).href,back_urls:{success:new URL('/checkout/result',base).href,pending:new URL('/checkout/result',base).href,failure:new URL('/checkout/result',base).href}});
 }
 payment(id:string){if(!/^\d+$/.test(id))throw Error('INVALID_PAYMENT_ID');return this.request('/v1/payments/'+id);}
 verify(signature:string,requestId:string,dataId:string,now=Date.now()){
  if(!this.config.webhookSecret||!requestId||!dataId)return false;
  const fields=Object.fromEntries(signature.split(',').map(s=>s.trim().split('=')));
  if(!/^\d+$/.test(fields.ts||'')||!(/^[a-f0-9]{64}$/i.test(fields.v1||'')))return false;
  if(Math.abs(now-Number(fields.ts)*1000)>300000)return false;
  const expected=createHmac('sha256',this.config.webhookSecret).update('id:'+dataId.toLowerCase()+';request-id:'+requestId+';ts:'+fields.ts+';').digest();
  return timingSafeEqual(expected,Buffer.from(fields.v1,'hex'));
 }
}
export function mercadoPago(){return new MercadoPago({accessToken:process.env.MP_ACCESS_TOKEN||'',webhookSecret:process.env.MP_WEBHOOK_SECRET||'',baseUrl:process.env.APP_BASE_URL||'',enabled:process.env.PAYMENTS_ENABLED==='true'});}
