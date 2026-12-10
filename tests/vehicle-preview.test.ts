import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vehiclePreviewConfiguration } from '../modules/consultations/application/preview-release.ts';

test('vehicle preview requires independent opt-in and both budgets at the plate-only quote',()=>{
  const env = {
    OWNER_LOOKUP_ENABLED:'true',
    VEHICLE_PREVIEW_ENABLED:'true',
    VEHICLE_PROVIDER:'placadata',
    PLACADATA_API_KEY:'test-only',
    PLACADATA_PLATE_LOOKUP_COST_CENTS:'10',
    REQUEST_GUARD_SECRET:'x'.repeat(32),
    VEHICLE_PREVIEW_DAILY_LIMIT_CENTS:'50',
    GUEST_DAILY_PROVIDER_LIMIT_CENTS:'300'
  };
  assert.deepEqual(vehiclePreviewConfiguration(env),{costCents:10,previewLimit:50,combinedLimit:300});
  for (const override of [
    {VEHICLE_PREVIEW_ENABLED:'false'},
    {VEHICLE_PROVIDER:'credpro'},
    {PLACADATA_PLATE_LOOKUP_COST_CENTS:'20'},
    {VEHICLE_PREVIEW_DAILY_LIMIT_CENTS:''},
    {VEHICLE_PREVIEW_DAILY_LIMIT_CENTS:'9'},
    {GUEST_DAILY_PROVIDER_LIMIT_CENTS:''},
    {GUEST_DAILY_PROVIDER_LIMIT_CENTS:'9'}
  ]) assert.equal(vehiclePreviewConfiguration({...env,...override}),undefined);
});
