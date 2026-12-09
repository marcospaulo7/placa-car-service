import {sendReportEmail} from '../infrastructure/resend';
export async function deliverReport(email:string,token:string){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('INVALID_TOKEN');
 const url=new URL('/report',process.env.APP_BASE_URL||'');
 url.hash=new URLSearchParams({token}).toString();
 const result=await sendReportEmail(email,url.href);
 if(!result.sent)throw Error('DELIVERY_DISABLED');
}
