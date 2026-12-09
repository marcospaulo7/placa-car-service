import {randomUUID,randomBytes,createHash} from 'node:crypto';
const prices={provenance:1290,complete:2490};
const digest=x=>createHash('sha256').update(x).digest('hex');
export function createDemoFlow(now=()=>Date.now()){
 const orders=new Map(),reports=new Map(),requests=new Map(),windows=new Map();
 return {
  consult(plate,key,subject='local'){
   if(!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate)||!key)throw Error('INVALID_REQUEST');
   const bucket=subject+':'+Math.floor(now()/60000);
   const hits=(windows.get(bucket)||0)+1;windows.set(bucket,hits);if(hits>10)throw Error('RATE_LIMIT');
   const k=subject+':'+key,old=requests.get(k);if(old){if(old.plate!==plate)throw Error('CONFLICT');return old;}
   const result={id:randomUUID(),plate,simulated:true,make:'Exemplo',year:2020};requests.set(k,result);return result;
  },
  order(consultationId,product,email){
   if(!Object.hasOwn(prices,product)||!email.includes('@')||![...requests.values()].some(x=>x.id===consultationId))throw Error('INVALID_ORDER');
   const order={id:randomUUID(),consultationId,product,email,amount:prices[product],status:'pending'};orders.set(order.id,order);return {...order};
  },
  confirm(id,amount){
   const order=orders.get(id);if(!order||amount!==order.amount)throw Error('INVALID_PAYMENT');
   if(order.status!=='pending')return {status:'ready',duplicate:true};
   const token=randomBytes(32).toString('base64url');
   reports.set(digest(token),{expires:now()+30*86400000,payload:{simulated:true,product:order.product,evidence:'unavailable'}});
   order.status='ready';return {status:'ready',token,notification:{simulated:true,sent:false}};
  },
  report(token){const r=reports.get(digest(token));return r&&r.expires>now()?r.payload:null;}
 };
}
