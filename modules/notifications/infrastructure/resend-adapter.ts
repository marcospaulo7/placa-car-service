import { brandedEmail } from '../domain/branded-email.ts';
import type {EmailProvider,EmailMessage} from '../domain/email-provider';
export class ResendEmailProvider implements EmailProvider{
 constructor(private key:string,private from:string,private transport:typeof fetch=fetch){}
 async send(message:EmailMessage){
 if(!this.key||this.key.startsWith('PLACEHOLDER')||!this.from)throw Error('EMAIL_NOT_CONFIGURED');
 const headers:Record<string,string>={Authorization:'Bearer '+this.key,'Content-Type':'application/json'};
 if(message.idempotencyKey)headers['Idempotency-Key']=message.idempotencyKey;
 const response=await this.transport('https://api.resend.com/emails',{method:'POST',headers,body:JSON.stringify({from:this.from,to:[message.to],subject:message.subject,text:message.text,html:brandedEmail(message.subject,message.text)}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!response.ok)throw Error('EMAIL_PROVIDER_ERROR');
 }
}
