import { readSmallJson } from '../../../../modules/shared/request-body';
import {historyConfiguration} from '../../../../modules/vehicles/application/history-config';
import {hasOwnerLookupAccess} from '../../../../modules/consultations/application/owner-access';
import {checkoutHistoryQuotes,publicReportCheckoutEnabled} from '../../../../modules/catalog/application/checkout-release';
import {checkout} from '../../../../modules/orders/application/checkout';
import {subjectDigest,allowRequest} from '../../../../modules/shared/request-guards';
import {z} from 'zod';
const schema=z.object({consultationId:z.string().uuid(),product:z.enum(['provenance','complete']),email:z.string().email().max(254),includesRecall:z.boolean().default(false),key:z.string().regex(/^[A-Za-z0-9_-]{16,128}$/)});
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 if(process.env.GUEST_COMMERCIAL_V1_ENABLED==='true'){
  return Response.json({code:'CHECKOUT_DISABLED'},{status:503,headers});
 }
 const authorization=request.headers.get('authorization');
 if((authorization && !hasOwnerLookupAccess(authorization)) || (!authorization && !publicReportCheckoutEnabled())){
  return Response.json({code:'OWNER_ACCESS_REQUIRED'},{status:403,headers});
 }
 const quotes=checkoutHistoryQuotes();
 if(Object.keys(quotes).length===0)return Response.json({code:'CHECKOUT_DISABLED'},{status:503,headers});
 try{
 const session=request.headers.get('x-placa-session')||'';
 if(!/^[A-Za-z0-9_-]{43}$/.test(session))return Response.json({code:'UNAUTHORIZED'},{status:401,headers});
 const ownerHash=subjectDigest(session,process.env.REQUEST_GUARD_SECRET||'');
 if(!await allowRequest('checkout',ownerHash,5))return Response.json({code:'LIMITED'},{status:429,headers});
 const input=schema.safeParse(await readSmallJson(request));
 if(!input.success)return Response.json({code:'INVALID_ORDER'},{status:400,headers});
 const historyQuote=quotes[input.data.product];
 if(historyQuote===undefined)return Response.json({code:'CHECKOUT_DISABLED'},{status:503,headers});
 const history = historyConfiguration(process.env);
 const includesRecall = input.data.product === 'complete' && history?.provider === 'credpro' && history.includesRecall;
 if(input.data.includesRecall!==includesRecall)return Response.json({code:'OFFER_CHANGED'},{status:409,headers});
 return Response.json(await checkout({...input.data,ownerHash,historyQuote,includesRecall}),{headers});
 }catch{return Response.json({code:'CHECKOUT_UNAVAILABLE'},{status:503,headers});}
}
