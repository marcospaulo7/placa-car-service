import { database } from '../modules/shared/db.ts';
import {
  lockProviderBalance, providerAvailableBalance, reconcileProviderCharge, recordProviderBalanceMovement,
} from '../modules/shared/provider-balance.ts';

const providers = ['placadata', 'api_placas', 'credpro'] as const;
const movements = ['opening_balance', 'reconciliation', 'credit', 'adjustment', 'refund'] as const;

function choice<T extends string>(value: string | undefined, allowed: readonly T[]): T {
  const selected = allowed.find(entry => entry === value);
  if (!selected) throw Error('INVALID_CHOICE');
  return selected;
}

function integer(value: string | undefined, minimum: number) {
  const number = value && /^-?\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(number) || number < minimum || number > 2147483647) throw Error('INVALID_CENTS');
  return number;
}

function timestamp(value: string | undefined, allowFuture = false) {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)) throw Error('INVALID_DATE');
  const date = new Date(value);
  const canonical = value.includes('.') ? value : value.replace(/Z$/, '.000Z');
  if (Number.isNaN(date.getTime()) || date.toISOString() !== canonical ||
      (!allowFuture && date.getTime() > Date.now())) throw Error('INVALID_DATE');
  return date;
}

async function main() {
  const [command, rawProvider, ...args] = process.argv.slice(2);
  const provider = choice(rawProvider, providers);
  const pool = database();
  const db = await pool.connect();
  try {
    if (command === 'balance' && args.length === 0) {
      console.log(JSON.stringify(await providerAvailableBalance(db, provider) ?? { status: 'unreconciled' }));
      return;
    }
    await db.query('BEGIN');
    let applied: boolean;
    if (command === 'price' && args.length === 4) {
      const [group, amount, effective, mode] = args;
      if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(group)) throw Error('INVALID_GROUP');
      await lockProviderBalance(db, provider);
      const result = await db.query(
        `INSERT INTO provider_pricing(provider,group_code,effective_from,unit_cost_cents,active)
         VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [provider, group, timestamp(effective, true), integer(amount, 0), choice(mode, ['active', 'inactive']) === 'active'],
      );
      applied = result.rowCount === 1;
    } else if (command === 'movement' && args.length === 4) {
      const [rawKind, reference, amount, effective] = args;
      const kind = choice(rawKind, movements);
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(reference)) throw Error('INVALID_REFERENCE');
      applied = await recordProviderBalanceMovement(db, {
        provider, kind, reference, amountCents: integer(amount, kind === 'adjustment' ? -2147483648 : 0),
        effectiveAt: timestamp(effective),
      });
    } else if (command === 'charge' && args.length === 3) {
      const [operationId, amount, effective] = args;
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(operationId)) throw Error('INVALID_ID');
      applied = await reconcileProviderCharge(db, {
        provider, operationId, chargedCents: integer(amount, 0), chargedAt: timestamp(effective),
      });
    } else {
      throw Error('INVALID_COMMAND');
    }
    await db.query('COMMIT');
    console.log(JSON.stringify({ applied }));
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
    await pool.end();
  }
}

main().catch(() => {
  console.error('Operação não aplicada. Verifique a conexão autorizada, o comando, os valores em centavos e as datas UTC.');
  process.exitCode = 1;
});
