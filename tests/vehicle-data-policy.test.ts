import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vehicleDataTtl } from '../modules/vehicles/application/vehicle-data-policy.ts';

const approved = {
  FEATURE_VEHICLE_PERSISTENCE_ENABLED:'true',
  FEATURE_VEHICLE_CACHE_ENABLED:'true',
  FEATURE_PLACADATA_CACHE_ENABLED:'true',
  VEHICLE_PLACADATA_IDENTITY_PERSISTENCE_APPROVED:'true',
  VEHICLE_PLACADATA_IDENTITY_REUSE_APPROVED:'true',
};

test('retention is off by default and provider, category and reuse require independent approvals', () => {
  assert.equal(vehicleDataTtl('placadata','identity','persist',{}), undefined);
  assert.equal(vehicleDataTtl('placadata','identity','reuse',approved), 30 * 86_400);
  assert.equal(vehicleDataTtl('credpro','identity','reuse',approved), undefined);
  assert.equal(vehicleDataTtl('placadata','auction','reuse',approved), undefined);
  assert.equal(vehicleDataTtl('placadata','identity','persist',{
    ...approved, VEHICLE_PLACADATA_IDENTITY_REUSE_APPROVED:'false',
  }), 30 * 86_400);
  assert.equal(vehicleDataTtl('placadata','identity','reuse',{
    ...approved, VEHICLE_PLACADATA_IDENTITY_REUSE_APPROVED:'false',
  }), undefined);
});

test('contract retention can shorten the TTL but cannot exceed the application ceiling', () => {
  for (const value of ['0','-1','invalid']) {
    assert.equal(vehicleDataTtl('placadata','identity','reuse',{...approved,VEHICLE_IDENTITY_TTL_SECONDS:value}), undefined);
  }
  assert.equal(vehicleDataTtl('placadata','identity','reuse',{...approved,VEHICLE_IDENTITY_TTL_SECONDS:'60'}), 60);
  assert.equal(vehicleDataTtl('placadata','identity','reuse',{...approved,VEHICLE_IDENTITY_TTL_SECONDS:'99999999'}),30 * 86_400);
});
