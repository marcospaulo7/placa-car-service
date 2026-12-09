import { Pool } from 'pg';
export const dynamic = 'force-dynamic';
let pool: Pool | undefined;
export async function GET(){
  try {
    if (!process.env.DATABASE_URL) throw new Error('Missing database configuration');
    pool ??= new Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:3000,query_timeout:3000});
    await pool.query('SELECT 1 FROM schema_migrations LIMIT 1');
    return Response.json({status:'ready'});
  } catch { return Response.json({status:'not_ready'},{status:503}); }
}
