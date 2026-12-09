import {hasOwnerLookupAccess} from '../../../../modules/consultations/application/owner-access';
import {checkoutHistoryQuotes} from '../../../../modules/catalog/application/checkout-release';
import {checkout} from '../../../../modules/orders/application/checkout';
import {subjectDigest,allowRequest} from '../../../../modules/shared/request-guards';
import {z} from 'zod';
const schema=z.object({consultationId:z.string().uuid(),product:z.enum(['provenance','complete']),email:z.string().email().max(254),key:z.string().regex(/^[A-Za-z0-9_-]{16,128}$/)});
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 if(!hasOwnerLookupAccess(request.headers.get('authorization')))return Response.json({code:'OWNER_ACCESS_REQUIRED'},{status:403,headers});
 const quotes=checkoutHistoryQuotes();
 if(Object.keys(quotes).length===0)return Response.json({code:'CHECKOUT_DISABLED'},{status:503,headers});
 try{
 const session=request.headers.get('x-placa-session')||'';
 if(!/^[A-Za-z0-9_-]{43}$/.test(session))return Response.json({code:'UNAUTHORIZED'},{status:401,headers});
 const ownerHash=subjectDigest(session,process.env.REQUEST_GUARD_SECRET||'');
 if(!await allowRequest('checkout',ownerHash,5))return Response.json({code:'LIMITED'},{status:429,headers});
 const input=schema.safeParse(await request.json().catch(()=>null));
 if(!input.success)return Response.json({code:'INVALID_ORDER'},{status:400,headers});
 const historyQuote=quotes[input.data.product];
 if(historyQuote===undefined)return Response.json({code:'CHECKOUT_DISABLED'},{status:503,headers});
 return Response.json(await checkout({...input.data,ownerHash,historyQuote}),{headers});
 }catch{return Response.json({code:'CHECKOUT_UNAVAILABLE'},{status:503,headers});}
}
