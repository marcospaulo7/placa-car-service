import type {EmailProvider} from '../domain/email-provider';
import {ResendEmailProvider} from './resend-adapter';
export function resolveEmailProvider():EmailProvider{
 if(process.env.EMAIL_ENABLED!=='true')throw Error('EMAIL_DISABLED');
 switch(process.env.EMAIL_PROVIDER){
 case 'resend':return new ResendEmailProvider(process.env.RESEND_API_KEY||'',process.env.EMAIL_FROM||'');
 default:throw Error('UNKNOWN_EMAIL_PROVIDER');
 }
}
