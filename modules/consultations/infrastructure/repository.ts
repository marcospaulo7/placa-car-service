import { database } from '../../shared/db';
import type { VehicleIdentity } from '../domain/provider';
export async function createConsultation(plate:string):Promise<string>{
  const result=await database().query('INSERT INTO consultations(plate,status) VALUES($1,\'pending\') RETURNING id',[plate]);
  return result.rows[0].id;
}
export async function finishConsultation(id:string,vehicle:VehicleIdentity|null){
  await database().query("UPDATE consultations SET status='ready',result=$2 WHERE id=$1 AND status='pending'",[id,JSON.stringify({vehicle,simulated:true})]);
}
export async function failConsultation(id:string){
  await database().query("UPDATE consultations SET status='failed' WHERE id=$1 AND status='pending'",[id]);
}
