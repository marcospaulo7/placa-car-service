export async function sendReportEmail(email:string,link:string,transport:typeof fetch=fetch){
 if(process.env.EMAIL_ENABLED!=='true'||!process.env.RESEND_API_KEY)return {sent:false};
 const url=new URL(link),base=new URL(process.env.APP_BASE_URL||'');
 if(url.protocol!=='https:'||url.origin!==base.origin)throw Error('INVALID_REPORT_LINK');
 const response=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[email],subject:'Seu relatório Placa Car',text:'Acesse seu relatório privado: '+url.href}),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('EMAIL_PROVIDER_ERROR');
 return {sent:true};
}
