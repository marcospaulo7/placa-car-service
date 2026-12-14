import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPlacadataBalance, PlacadataInsufficientBalance } from '../modules/vehicles/infrastructure/placadata-billing.ts';

test('reads only numeric financial fields from a Placadata 402', async () => {
  const response = Response.json({ saldoCentavos: 0, custoEstimadoCentavos: 190, detalhe: 'private' }, { status: 402 });
  await assert.rejects(checkPlacadataBalance(response), error =>
    error instanceof PlacadataInsufficientBalance && error.balanceCents === 0 &&
    error.estimatedCostCents === 190 && !error.message.includes('private'));
});

test('recognizes a 402 even when the response has no financial data', async () => {
  await assert.rejects(checkPlacadataBalance(new Response('', { status: 402 })), PlacadataInsufficientBalance);
  await checkPlacadataBalance(new Response('', { status: 429 }));
});
