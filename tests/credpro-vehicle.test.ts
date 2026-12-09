import assert from 'node:assert/strict';
import test from 'node:test';
import { CredProVehicle } from '../modules/consultations/infrastructure/credpro-vehicle.ts';
import { freeLookupEnabled } from '../modules/consultations/application/lookup-release.ts';

const body = {
  placa: 'ABC1D23', encontrado: true,
  veiculo: { marca: 'Marca', modelo: 'Modelo', ano_modelo: 2018, fipe_value: 43230 },
};

test('CredPro returns identity and a FIPE reference without inventing a history month', async () => {
  const transport: typeof fetch = async (url, options) => {
    assert.equal(String(url), 'https://cred-pro.com/v1/veiculos/ABC1D23');
    assert.equal(options?.redirect, 'error');
    return Response.json({ ...body, saldo_reais: 10 });
  };
  const result = await new CredProVehicle('fixture', transport).identify('ABC1D23');
  assert.deepEqual(result, {
    plate: 'ABC1D23', make: 'Marca', model: 'Modelo', year: 2018,
    fipeReference: { priceCents: 4323000, source: 'credpro' },
  });
});

test('rejects mismatched plates, simulated keys and insufficient cost reservations', async () => {
  const transport: typeof fetch = async () => Response.json({ ...body, placa: 'ABC1D24' });
  await assert.rejects(new CredProVehicle('fixture', transport).identify('ABC1D23'), /PLATE_MISMATCH/);
  await assert.rejects(new CredProVehicle('cpk_test_fixture', transport).identify('ABC1D23'), /PROVIDER_DISABLED/);
  const env = {
    VEHICLE_PROVIDER: 'credpro', OWNER_LOOKUP_ENABLED: 'true', CREDPRO_API_KEY: 'fixture',
    CREDPRO_VEHICLE_LOOKUP_COST_CENTS: '12', REQUEST_GUARD_SECRET: 'a'.repeat(32),
  };
  assert.equal(freeLookupEnabled(env), true);
  assert.equal(freeLookupEnabled({ ...env, CREDPRO_VEHICLE_LOOKUP_COST_CENTS: '11' }), false);
});
