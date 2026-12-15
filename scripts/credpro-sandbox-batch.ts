import {setTimeout as delay} from 'node:timers/promises';
import {database} from '../modules/shared/db.ts';
import {createCredProSandbox,type SandboxItem} from '../modules/vehicles/infrastructure/credpro-sandbox.ts';

const fixtures = ['positive','negative'] as const;
type Case = {item:SandboxItem|'vehicle';fixture:typeof fixtures[number];state:string;research_id:string|null;poll_attempts:number;result:unknown};
const lockSql = "hashtextextended('credpro-sandbox-discovery',0)";

async function main() {
  const runKey = process.argv[2];
  if (!runKey || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(runKey)) throw Error('INVALID_RUN_KEY');
  const client = createCredProSandbox();
  const pool = database();
  const db = await pool.connect();
  let locked = false;
  try {
    const lock = await db.query<{acquired:boolean}>(`SELECT pg_try_advisory_lock(${lockSql}) AS acquired`);
    locked = lock.rows[0]?.acquired === true;
    if (!locked) throw Error('SANDBOX_ALREADY_RUNNING');

    const existing = await db.query<{catalog:Awaited<ReturnType<typeof client.catalog>>}>(
      'SELECT catalog FROM credpro_sandbox_runs WHERE run_key=$1',[runKey]
    );
    const catalog = existing.rows[0]?.catalog ?? await client.catalog();
    if (!existing.rows.length) {
      await db.query('INSERT INTO credpro_sandbox_runs(run_key,catalog) VALUES($1,$2)',[runKey,JSON.stringify(catalog)]);
    }
    const deadline = Date.now() + 180_000;
    const codes = ['vehicle', ...catalog.filter(entry=>entry.plateOnly).map(entry=>entry.code)] as const;
    for (const fixture of fixtures) {
      for (const item of codes) {
        if (Date.now() >= deadline) break;
        const args = [runKey,item,fixture];
        const previous = await db.query<Case>(
          'SELECT state,research_id,poll_attempts FROM credpro_sandbox_cases WHERE run_key=$1 AND item=$2 AND fixture=$3',args
        );
        const current = previous.rows[0];
        if (current && current.state !== 'polling') continue;
        if (item === 'vehicle') {
          const result = await client.vehicle(fixture).catch((error:unknown)=>{
            if (!(error instanceof Error) || error.message !== 'CREDPRO_SANDBOX_HTTP_404') throw error;
            return {sandbox:true,status:'unavailable',httpStatus:404};
          });
          await db.query(`INSERT INTO credpro_sandbox_cases(run_key,item,fixture,state,result)
            VALUES($1,$2,$3,'done',$4)`,[...args,JSON.stringify(result)]);
          continue;
        }

        let id = Number(current?.research_id);
        if (!current) {
          // Commit before calling the provider. If the response or subsequent write is lost,
          // this case stays ambiguous and a later run with the same key never repeats the POST.
          await db.query(`INSERT INTO credpro_sandbox_cases(run_key,item,fixture,state)
            VALUES($1,$2,$3,'starting')`,args);
          try {
            id = await client.start(item,fixture);
          } catch (error) {
            const code = error instanceof Error && /^CREDPRO_SANDBOX_HTTP_[1-5][0-9]{2}$/.test(error.message)
              ? error.message : 'START_UNCONFIRMED';
            await db.query(`UPDATE credpro_sandbox_cases SET result=$4,updated_at=now()
              WHERE run_key=$1 AND item=$2 AND fixture=$3`,[...args,JSON.stringify({sandbox:true,error:code})]);
            continue;
          }
          await db.query(`UPDATE credpro_sandbox_cases SET state='polling',research_id=$4,updated_at=now()
            WHERE run_key=$1 AND item=$2 AND fixture=$3`,[...args,id]);
        }

        for (let attempt = 0;attempt < 4 && Date.now() < deadline;attempt++) {
          await delay(Math.min(3000 * 2 ** attempt,5000));
          const poll = await db.query<{poll_attempts:number}>(
            `UPDATE credpro_sandbox_cases SET poll_attempts=poll_attempts+1,updated_at=now()
              WHERE run_key=$1 AND item=$2 AND fixture=$3 AND poll_attempts<24 RETURNING poll_attempts`,args
          );
          if (!poll.rows.length) {
            await db.query(`UPDATE credpro_sandbox_cases SET state='review',updated_at=now()
              WHERE run_key=$1 AND item=$2 AND fixture=$3`,args);
            break;
          }
          const result = await client.status(id,item,fixture).catch(() => undefined);
          if (!result) break;
          await db.query(`UPDATE credpro_sandbox_cases SET state=$4,result=$5,updated_at=now()
            WHERE run_key=$1 AND item=$2 AND fixture=$3`,[
            ...args,result.status === 'processando' ? (poll.rows[0].poll_attempts === 24 ? 'review' : 'polling') : 'done',JSON.stringify(result)
          ]);
          if (result.status !== 'processando' || poll.rows[0].poll_attempts === 24) break;
        }
      }
    }
    const cases = await db.query<Case>(`SELECT item,fixture,state,poll_attempts,result
      FROM credpro_sandbox_cases WHERE run_key=$1 ORDER BY fixture,item`,[runKey]);
    for (const row of cases.rows) console.log('CREDPRO_SANDBOX_CASE ' + JSON.stringify(row));
    console.log('CREDPRO_SANDBOX_SUMMARY ' + JSON.stringify({sandbox:true,runKey,catalog,
      pending:codes.length * fixtures.length - cases.rows.filter(row=>row.state === 'done').length}));
  } finally {
    try {
      if (locked) await db.query(`SELECT pg_advisory_unlock(${lockSql})`);
    } finally {
      db.release(true);
      await pool.end();
    }
  }
}

main().catch(()=>{
  console.error('Discovery interrompido. Confira configuração, migração e disponibilidade. Retome com a mesma chave de execução.');
  process.exitCode = 1;
});
