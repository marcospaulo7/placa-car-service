import {createHmac,createHash,randomBytes} from 'node:crypto';
export function deliveryNonce(){return randomBytes(32).toString('base64url');}
export function deliveryToken(orderId:string,nonce:string){
 const secret=process.env.REPORT_DELIVERY_SECRET||'';
 if(Buffer.byteLength(secret)<32||secret.startsWith('PLACEHOLDER'))throw Error('DELIVERY_SECRET_NOT_CONFIGURED');
 return createHmac('sha256',secret).update(orderId+':'+nonce).digest('base64url');
}
export function tokenHash(token:string){return createHash('sha256').update(token).digest('hex');}
