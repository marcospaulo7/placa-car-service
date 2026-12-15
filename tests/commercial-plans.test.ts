import assert from 'node:assert/strict';
import test from 'node:test';
import { approvedCommercialPlan, commercialV2Capabilities } from '../modules/catalog/application/commercial-plans.ts';
import { PlacadataTechnicalReport } from '../modules/vehicles/infrastructure/placadata-technical-report.ts';

const configured = {
  COMMERCIAL_V2_ENABLED: 'true',
  FEATURE_CHECKOUT_ENABLED: 'true',
  FEATURE_TECHNICAL_REPORT_ENABLED: 'true',
  FEATURE_FULL_REPORT_ENABLED: 'true',
  COMMERCIAL_V2_PLACADATA_TERMS_APPROVED: 'true',
  COMMERCIAL_V2_CREDPRO_TERMS_APPROVED: 'true',
  COMMERCIAL_V2_TECHNICAL_APPROVED_PRICE_CENTS: '1290',
  COMMERCIAL_V2_FULL_APPROVED_PRICE_CENTS: '3990',
  PLACADATA_TECHNICAL_GROUPS: 'dados-basicos,ficha,historico-fipe',
  PLACADATA_EXTENDED_TECHNICAL_SELECTORS_APPROVED: 'true',
  PLACADATA_TECHNICAL_REPORT_COST_CENTS: '190',
  CREDPRO_FULL_REPORT_COST_CENTS: '700',
  CREDPRO_FULL_REPORT_ITEMS: 'leilao,recall',
  VEHICLE_PROVENANCE_PROVIDER: 'credpro',
  CREDPRO_MODE: 'sandbox',
  FEATURE_CREDPRO_LIVE_ENABLED: 'true',
};

test('requires explicit price and limits the groups before staging a technical plan', () => {
  assert.deepEqual(approvedCommercialPlan('technical', 1290, configured), {
    costCents: 190,
    components: [{ provider: 'placadata', costCents: 190, groups: ['dados-basicos', 'ficha', 'historico-fipe'] }],
  });
  assert.equal(approvedCommercialPlan('technical', 1390, configured), undefined);
  assert.equal(approvedCommercialPlan('technical', 1290, { ...configured, PLACADATA_TECHNICAL_GROUPS: 'placa,dados-basicos,ficha' }), undefined);
  assert.equal(approvedCommercialPlan('technical', 1290, { ...configured, PLACADATA_TECHNICAL_REPORT_COST_CENTS: '1500' }), undefined);
});

test('separates sandbox from the full plan and does not expose paid capability before fulfillment', () => {
  assert.equal(approvedCommercialPlan('full', 3990, configured), undefined);
  assert.equal(approvedCommercialPlan('full', 3990, { ...configured, CREDPRO_MODE: 'live' })?.costCents, 890);
  for (const items of ['proprietario_atual', 'leilao,veiculos_cpf', 'leilao,leilao_completo']) {
    assert.equal(approvedCommercialPlan('full', 3990, {
      ...configured, CREDPRO_MODE: 'live', CREDPRO_FULL_REPORT_ITEMS: items,
    }), undefined);
  }
  assert.deepEqual(commercialV2Capabilities(true, true), {
    commercialV2: true,
    freePreview: { available: true },
    technicalReport: { available: false, reason: 'temporarily_unavailable' },
    fullReport: { available: false, reason: 'temporarily_unavailable' },
  });
});

const identity = { placa: 'ABC1D23', marca: 'Marca', modelo: 'Modelo LX', anoModelo: '2010' };
const details = {
  placa: identity.placa,
  dadosBasicos: { ...identity, anoFabricacao: '2009', cor: 'Verde', combustivel: 'Flex', renavam: 'remover' },
  fipe: identity,
  fichaCompleta: {
    titulo: 'Marca Modelo LX 2010',
    especificacoes: { potencia: '101 cv', proprietario: 'remover' },
    historicoFipe: [{ mesAno: '10/2026', valor: 'R$ 25.000,00' }],
  },
};

test('uses only approved explicit groups and normalizes matching technical observations', async () => {
  const groups = ['dados-basicos', 'ficha', 'historico-fipe'];
  let calls = 0;
  const provider = new PlacadataTechnicalReport('offline-fixture-secret', async request => {
    calls++;
    const url = new URL(String(request));
    assert.equal(url.pathname, '/veiculo/ABC1D23');
    assert.equal(url.searchParams.get('campos'), groups.join(','));
    return Response.json(details);
  });
  await assert.rejects(provider.lookup('ABC1D23', ['ficha']), /TECHNICAL_CONFIGURATION_INVALID/);
  assert.deepEqual(await provider.lookup('ABC1D23', groups), {
    vehicleIdentity: {
      plate: 'ABC1D23', make: 'Marca', model: 'Modelo LX', year: 2010, manufactureYear: 2009, source: 'placadata',
    },
    color: 'Verde', fuel: 'Flex', technical: { potencia: '101 cv' }, fipe: [{ month: '10/2026', priceCents: 2500000 }],
  });
  assert.equal(calls, 1);
});

test('does not deliver an ambiguous family or an unavailable group as a paid match', async () => {
  const groups = ['dados-basicos', 'ficha'];
  for (const extra of [{ versaoFipe: 'familia' }, { situacaoGrupos: { ficha: 'indisponivel' } }]) {
    const provider = new PlacadataTechnicalReport('offline-fixture-secret', async () => Response.json({ ...details, ...extra }));
    await assert.rejects(provider.lookup('ABC1D23', groups), /TECHNICAL_COVERAGE_UNAVAILABLE/);
  }
});

test('uses only documented selectors absent alternate provider approval', () => {
  const standard = {
    ...configured,
    PLACADATA_TECHNICAL_GROUPS: 'placa,ficha',
    PLACADATA_EXTENDED_TECHNICAL_SELECTORS_APPROVED: 'false',
  };
  assert.deepEqual(approvedCommercialPlan('technical', 1290, standard)?.components[0].groups, ['placa', 'ficha']);
  assert.equal(approvedCommercialPlan('technical', 1290, {
    ...standard, PLACADATA_TECHNICAL_GROUPS: 'placa,ficha,historico-fipe',
  }), undefined);
  assert.equal(commercialV2Capabilities(true, true, true).technicalReport.available, true);
  assert.equal(commercialV2Capabilities(true, false, true).technicalReport.available, false);
  assert.equal(commercialV2Capabilities(true, true, true).fullReport.available, false);
});
