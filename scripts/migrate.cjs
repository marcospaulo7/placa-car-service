const { Client } = require('pg');
const fs = require('node:fs');
const path = require('node:path');
async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required');
  const db = new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:10000});
  await db.connect();
  try {
    await db.query('SELECT pg_advisory_lock(720231)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const dir=path.join(__dirname,'../db/migrations');
    for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')).sort()){
      if((await db.query('SELECT 1 FROM schema_migrations WHERE name=$1',[name])).rowCount) continue;
      const sql=fs.readFileSync(path.join(dir,name),'utf8').trim().replace(/^BEGIN;\s*/i,'').replace(/\s*COMMIT;$/i,'');
      await db.query('BEGIN');
      try { await db.query(sql); await db.query('INSERT INTO schema_migrations(name) VALUES($1)',[name]); await db.query('COMMIT'); console.log('Applied '+name); }
      catch(e){await db.query('ROLLBACK');throw e;}
    }
  } finally { await db.end(); }
}
main().catch(e=>{console.error('Migration failed:',e.code || e.name);process.exitCode=1;});
