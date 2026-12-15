import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placadataOperationalBalance } from '../modules/shared/placadata-balance.ts';

const approved = {
  PLACADATA_OPERATIONAL_BALANCE_CENTS: '400',
  PLACADATA_BALANCE_AS_OF: '2020-01-01T00:00:00.000Z',
  PLACADATA_PAID_RESERVE_CENTS: '100',
  PLACADATA_TECHNICAL_REPORT_COST_CENTS: '60',
};

test('free preview preserves the greater of the approved minimum and two technical requests', () => {
  assert.equal(placadataOperationalBalance(approved)?.paidReserveCents, 120);
  assert.equal(placadataOperationalBalance({
    ...approved, PLACADATA_PAID_RESERVE_CENTS: '150',
  })?.paidReserveCents, 150);
  assert.equal(placadataOperationalBalance({
    ...approved, PLACADATA_TECHNICAL_REPORT_COST_CENTS: '201',
  }), undefined);
});

test('invalid reserve and technical cost values cannot silently relax financial gates', () => {
  for (const value of ['-1', 'abc', '10.50']) {
    assert.equal(placadataOperationalBalance({...approved,PLACADATA_PAID_RESERVE_CENTS:value}),undefined);
    assert.equal(placadataOperationalBalance({...approved,PLACADATA_TECHNICAL_REPORT_COST_CENTS:value}),undefined);
  }
});
