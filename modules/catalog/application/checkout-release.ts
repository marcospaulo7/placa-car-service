const requiredFlags=[
 'PAYMENTS_ENABLED',
 'CHECKOUT_RELEASE_READY',
 'HISTORY_LOOKUP_ENABLED',
 'REPORT_WORKER_ENABLED',
 'EMAIL_ENABLED',
] as const;

const requiredSettings=['MP_ACCESS_TOKEN','MP_WEBHOOK_SECRET','MP_COLLECTOR_ID'] as const;

export function checkoutReleaseEnabled(env:Readonly<Record<string,string|undefined>>=process.env){
 if(!requiredFlags.every(name=>env[name]==='true'))return false;
 if(!requiredSettings.every(name=>{
  const value=env[name]?.trim();
  return value&&!value.startsWith('PLACEHOLDER');
 }))return false;
 try{
  const url=new URL(env.APP_BASE_URL||'');
  return url.protocol==='https:'&&!url.username&&!url.password;
 }catch{return false;}
}
