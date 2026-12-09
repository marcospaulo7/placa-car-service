import {freeLookupEnabled} from '../../../../modules/consultations/application/lookup-release';
import {checkoutReleaseEnabled} from '../../../../modules/catalog/application/checkout-release';
import {database} from '../../../../modules/shared/db';
export async function GET(){
 const headers={'Cache-Control':'no-store'};
 try{
 const result=await database().query('SELECT code,price_cents,active FROM products ORDER BY price_cents');
 const enabled=checkoutReleaseEnabled();
 return Response.json({products:result.rows.map(p=>({code:p.code,priceCents:p.price_cents,active:p.code==='free'?freeLookupEnabled():p.active&&enabled}))},{headers});
 }catch{return Response.json({code:'UNAVAILABLE'},{status:503,headers});}
}
