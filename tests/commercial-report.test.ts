import assert from 'node:assert/strict';
import test from 'node:test';
import { commercialReportConfiguration } from '../modules/vehicles/application/commercial-report-config.ts';
import { visibleCommercialReport } from '../modules/vehicles/domain/commercial-report.ts';
import { parsePlacadataCommercialReport } from '../modules/vehicles/infrastructure/placadata-commercial-report.ts';

const identity = { placa: 'ABC1D23', marca: 'Marca', modelo: 'Modelo LX', anoModelo: '2010' };
const payload = {
  placa: identity.placa,
  chassi: '1HGCM82633A123456',
  renavam: 'omitir',
  dadosPlaca: { ...identity, cor: 'Azul', combustivel: 'Gasolina', proprietario: 'omitir' },
  fipe: identity,
  fichaCompleta: {
    titulo: 'Marca Modelo LX 2010',
    historicoFipe: [{ mesAno: '11/2026', valor: 'R$ 25.000,00' }],
  },
  restricoes: { itens: [
    { tipo: 'Leilão', status: 'Ativa', documento: 'omitir' },
    { tipo: 'Sinistro', status: 'Inativa' },
    { tipo: 'Roubo/Furto' },
    { tipo: 'Multa' },
  ] },
};

test('sanitizes a paid commercial report and applies a separate VIN gate', () => {
  const report = parsePlacadataCommercialReport(payload, identity.placa, true);
  assert.deepEqual(report, {
    vehicleIdentity: { plate: 'ABC1D23', make: 'Marca', model: 'Modelo LX', year: 2010, source: 'placadata' },
    color: 'Azul', fuel: 'Gasolina', chassis: payload.chassi,
    fipe: [{ month: '11/2026', priceCents: 2500000 }],
    auction: { status: 'found', source: 'placadata', details: { occurrenceCount: 1 } },
    accident: { status: 'unavailable', source: 'placadata' },
    theft: { status: 'found', source: 'placadata', details: { occurrenceCount: 1 } },
  });
  assert.deepEqual(visibleCommercialReport({ ...report, renavam: payload.renavam }, false),
    parsePlacadataCommercialReport(payload, identity.placa, false));
});

test('requires a matching registration and leaves unsupported history unavailable', () => {
  assert.throws(() => parsePlacadataCommercialReport(payload, 'ABC1D24', false), /PLATE_MISMATCH/);
  const mismatched = { ...payload, fichaCompleta: { ...payload.fichaCompleta, titulo: 'Marca Modelo EX 2010' } };
  assert.deepEqual(parsePlacadataCommercialReport(mismatched, identity.placa, false).fipe, []);
  assert.throws(() => parsePlacadataCommercialReport({ ...mismatched, restricoes: undefined }, identity.placa, false),
    /COMMERCIAL_REPORT_COVERAGE_UNAVAILABLE/);
});

test('requires approval and a confirmed cost within the ceiling', () => {
  const env = {
    GUEST_COMMERCIAL_V1_HISTORY_APPROVED: 'true', HISTORY_LOOKUP_ENABLED: 'true',
    HISTORY_PROVIDER: 'placadata', PLACADATA_API_KEY: 'offline-test-key',
    HISTORY_MAX_COST_CENTS: '190', PLACADATA_COMMERCIAL_REPORT_COST_CENTS: '191',
  };
  assert.equal(commercialReportConfiguration(env), undefined);
  const active = { ...env, PLACADATA_COMMERCIAL_REPORT_COST_CENTS: '190' };
  assert.equal(commercialReportConfiguration(active)?.coverage.some(field => field === 'chassis'), false);
  assert.equal(commercialReportConfiguration({ ...active, PLACADATA_COMMERCIAL_CHASSIS_APPROVED: 'true' })
    ?.coverage.some(field => field === 'chassis'), true);
  assert.equal(commercialReportConfiguration({ ...active, GUEST_COMMERCIAL_V1_HISTORY_APPROVED: 'false' }), undefined);
});
