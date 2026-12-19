import type { PoolClient } from 'pg';

// Only boolean results: no credentials, records, or role names in health responses.
export async function restrictedRuntimeRole(db: Pick<PoolClient, 'query'>): Promise<boolean> {
  const { rows: [row] } = await db.query<{ safe: boolean }>(`
    SELECT (
      current_user = 'placa_car_runtime' AND session_user = current_user
      AND NOT (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls)
      AND NOT EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid)
      AND NOT has_database_privilege(current_user,current_database(),'CREATE')
      AND NOT has_schema_privilege(current_user,'public','CREATE')
      AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relowner=r.oid)
      AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind IN ('r','p') AND has_table_privilege(current_user,c.oid,'TRUNCATE'))
      AND NOT EXISTS(SELECT 1 FROM unnest(ARRAY['products','provider_pricing','provider_balance_movements','schema_migrations']) AS t(name)
        WHERE has_table_privilege(current_user,'public.'||t.name,'INSERT,UPDATE,DELETE,TRUNCATE'))
    ) AS safe FROM pg_roles r WHERE r.rolname=current_user
  `);
  return row?.safe === true;
}
