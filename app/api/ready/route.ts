import {readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {database} from '../../../modules/shared/db';
import {restrictedRuntimeRole} from '../../../modules/shared/database-role';

export const dynamic = 'force-dynamic';

export async function GET(){
  const headers={'Cache-Control':'no-store'};
  try {
    const migrations=(await readdir(join(process.cwd(),'db/migrations'),{withFileTypes:true}))
      .filter(entry=>entry.isFile()&&entry.name.endsWith('.sql'))
      .map(entry=>entry.name);
    if(migrations.length===0)throw new Error('Missing migration files');

    const result=await database().query<{name:string}>(
      'SELECT name FROM schema_migrations WHERE name = ANY($1::text[])',
      [migrations],
    );
    if(result.rowCount!==migrations.length)throw new Error('Pending migrations');
    if(process.env.REQUIRE_RESTRICTED_DATABASE_ROLE==='true' && !await restrictedRuntimeRole(database())) {
      throw new Error('Unsafe runtime database role');
    }

    return Response.json({status:'ready'},{headers});
  } catch {
    return Response.json({status:'not_ready'},{status:503,headers});
  }
}
