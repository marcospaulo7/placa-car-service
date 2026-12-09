export function createDemoFlow(now?:()=>number):{
 consult(plate:string,key:string,subject?:string):{id:string;plate:string;simulated:boolean;make:string;year:number};
 order(consultationId:string,product:string,email:string):{id:string;amount:number;status:string};
 confirm(id:string,amount:number):{status:string;token?:string;duplicate?:boolean};
 report(token:string):{simulated:boolean;product:string;evidence:string}|null;
};
