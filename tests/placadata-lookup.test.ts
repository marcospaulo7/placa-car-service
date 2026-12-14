import assert from 'node:assert/strict';
import test from 'node:test';
import { Placadata, parsePlacadataVehicle } from '../modules/consultations/infrastructure/placadata.ts';

function provider(payload: unknown) {
  const transport: typeof fetch = async () => Response.json(payload);
  return new Placadata('test-only', true, transport);
}

test('returns the plate identity and omits evidence for a conflicting trim', async () => {
  const result = await provider({
    placa: 'ABC1D23',
    dadosPlaca: { placa: 'ABC1D23', marca: 'Marca', modelo: 'Modelo LX', anoModelo: '2010', chassi: 'omit' },
    dadosBasicos: { marca: 'Marca', modelo: 'Modelo LX', anoModelo: '2010' },
    fipe: { marca: 'Marca', modelo: 'Modelo EX', anoModelo: '2010' },
    fichaCompleta: {
      titulo: 'Marca Modelo EX 2010',
      especificacoes: { cambio: 'Automático', fipe1126: 'R$ 25.000,00' },
      historicoFipe: [{ mesAno: '11/2026', valor: 'R$ 25.000,00' }],
    },
  }).identify('ABC1D23');
  assert.deepEqual(result, {
    plate: 'ABC1D23', make: 'Marca', model: 'Modelo LX', year: 2010,
    technical: {}, fipe: [], modelKey: undefined,
  });
});

test('accepts matching sheet and explicit price history without exposing raw fields', async () => {
  const row = { marca: 'Marca', modelo: 'Modelo LX', anoModelo: '2010' };
  const result = await provider({
    placa: 'ABC1D23',
    dadosBasicos: row,
    fipe: row,
    fichaCompleta: {
      titulo: 'Marca Modelo LX 2010',
      especificacoes: { potenciaMaxima: '100 cv', codigoDoMotor: 'omit' },
      historicoFipe: [{ mesAno: '11/2026', valor: 'R$ 25.000,00' }],
    },
  }).identify('ABC1D23');
  assert.deepEqual(result?.technical, { potenciaMaxima: '100 cv' });
  assert.deepEqual(result?.fipe, [{ month: '11/2026', priceCents: 2500000 }]);
});

test('rejects a response whose nested plate conflicts with the request', async () => {
  await assert.rejects(provider({
    placa: 'ABC1D23', dadosPlaca: { placa: 'ABC1D24' },
    fipeBrasil: { marca: 'Marca', modelo: 'Modelo', ano: 2010 },
  }).identify('ABC1D23'), /PLATE_MISMATCH/);
});

test('retains compatibility with the legacy identity format', async () => {
  const result = await provider({ fipeBrasil: { marca: 'Marca', modelo: 'Modelo', ano: 2010, versao: 'LX' } }).identify('ABC1D23');
  assert.equal(result?.modelKey, 'Marca|Modelo|LX');
});

test('requests only the plate identification field during the private pilot', async () => {
  const transport: typeof fetch = async input => {
    const request = new URL(String(input));
    assert.equal(request.searchParams.get('campos'), 'placa');
    return Response.json({
      placa: 'ABC1D23',
      dadosPlaca: { placa: 'ABC1D23', marca: 'Marca', modelo: 'Modelo LX', anoModelo: '2010' },
    });
  };
  const result = await new Placadata('test-only', true, transport).identify('ABC1D23');
  assert.equal(result?.model, 'Modelo LX');
});

test('requires an explicit matching plate and registered identity for the commercial preview', async () => {
  for (const payload of [
    { dadosPlaca: { marca: 'Marca', modelo: 'Modelo', anoModelo: '2010' } },
    { placa: 'ABC1D23', fipeBrasil: { marca: 'Marca', modelo: 'Modelo', ano: 2010 } },
  ]) {
    const strict = new Placadata('test-only', true, async () => Response.json(payload), true);
    await assert.rejects(strict.identify('ABC1D23'));
  }
});

test('reports an explicit manufacture year without inferring it from the model year', () => {
  const placa = 'ABC1D23';
  const dadosPlaca = { placa, marca: 'Marca', modelo: 'Modelo LX', anoModelo: '2011' };
  assert.equal(parsePlacadataVehicle({ placa, dadosPlaca }, placa, true).manufactureYear, undefined);
  assert.equal(parsePlacadataVehicle({
    placa, dadosPlaca: { ...dadosPlaca, anoFabricacao: '2010' },
  }, placa, true).manufactureYear, 2010);
  assert.equal(parsePlacadataVehicle({
    placa, dadosPlaca: { ...dadosPlaca, anoFabricacao: '2012' },
  }, placa, true).manufactureYear, undefined);
});
