import {timingSafeEqual,createHash} from 'node:crypto';
import {runOnce} from '../../../../../modules/jobs/infrastructure/run-once';
export const runtime='nodejs';
export const maxDuration=300;
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 const secret=process.env.WORKER_TRIGGER_SECRET||'';
 if(process.env.REPORT_WORKER_ENABLED!=='true'||Buffer.byteLength(secret)<32||secret.startsWith('PLACEHOLDER'))return Response.json({code:'DISABLED'},{status:503,headers});
 const expected=createHash('sha256').update('Bearer '+secret).digest();
 const actual=createHash('sha256').update(request.headers.get('authorization')||'').digest();
 if(!timingSafeEqual(expected,actual))return Response.json({code:'UNAUTHORIZED'},{status:401,headers});
 try{return Response.json({status:await runOnce()},{headers});}
 catch{return Response.json({code:'WORKER_UNAVAILABLE'},{status:503,headers});}
}
