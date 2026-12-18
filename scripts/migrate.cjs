const { Client } = require('pg');
const fs = require('node:fs');
const path = require('node:path');
async function recordPlacadataReconciliation(db) {
  const reference = process.env.PLACADATA_RECONCILIATION_REFERENCE;
  if (!reference) return;
  const amount = process.env.PLACADATA_OPERATIONAL_BALANCE_CENTS;
  const cents = amount && /^\d+$/.test(amount) ? Number(amount) : NaN;
  const cutoff = new Date(process.env.PLACADATA_BALANCE_AS_OF || '');
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(reference) ||
      !Number.isInteger(cents) || cents < 0 || cents > 2147483647 ||
      !Number.isFinite(cutoff.getTime()) || cutoff.getTime() > Date.now()) {
    throw new Error('Invalid Placadata reconciliation');
  }
  await db.query('BEGIN');
  try {
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended('guest-provider-budget',0))");
    const entry = await db.query(`
      INSERT INTO provider_balance_movements(provider,kind,reference,amount_cents,effective_at)
      VALUES ('placadata','reconciliation',$1,$2,$3)
      ON CONFLICT (provider,reference) DO NOTHING`, [reference,cents,cutoff]);
    await db.query('COMMIT');
    console.log(entry.rowCount ? 'Recorded Placadata reconciliation' : 'Placadata reconciliation already recorded');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}
async function main() {
  const migrationUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!migrationUrl) throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL required');
  const db = new Client({connectionString:migrationUrl,connectionTimeoutMillis:10000});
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
    await recordPlacadataReconciliation(db);
  } finally { await db.end(); }
}
main().catch(e=>{console.error('Migration failed:',e.code || e.name);process.exitCode=1;});
