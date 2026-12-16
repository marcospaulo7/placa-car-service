import { readSmallJson } from '../../../../modules/shared/request-body';
import {readReport} from '../../../../modules/reports/infrastructure/repository';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};
 try{
 const body=await readSmallJson(request);
 if(typeof body?.token!=='string')return Response.json({code:'NOT_FOUND'},{status:404,headers});
 const report=await readReport(body.token);
 return report?Response.json(report,{headers}):Response.json({code:'NOT_FOUND'},{status:404,headers});
 }catch{return Response.json({code:'UNAVAILABLE'},{status:503,headers});}
}
