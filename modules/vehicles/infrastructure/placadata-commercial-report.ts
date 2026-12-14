import { parsePlacadataVehicle } from '../../consultations/infrastructure/placadata.ts';
import { visibleCommercialReport, type CommercialVehicleReport } from '../domain/commercial-report.ts';
import { normalizePlate } from '../domain/plate.ts';

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function safeLabel(value: unknown): string | undefined {
  const normalized = typeof value === 'string' ? value.trim() : '';
  return /^[\p{L}][\p{L}\p{M} /.()+-]{0,39}$/u.test(normalized) ? normalized : undefined;
}

function normalizedLabel(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFD').replace(/\p{Mark}/gu, '').trim().toLowerCase() : '';
}

const categories = new Map([
  ['leilao', 'auction'], ['sinistro', 'accident'], ['roubo', 'theft'], ['furto', 'theft'],
  ['roubo/furto', 'theft'], ['roubo ou furto', 'theft'],
] as const);

function events(value: unknown) {
  const counts = { auction: 0, accident: 0, theft: 0 };
  if (Array.isArray(value)) {
    for (const entry of value.slice(0, 100)) {
      const row = record(entry);
      const category = categories.get(normalizedLabel(row.tipo) as Parameters<typeof categories.get>[0]);
      const status = normalizedLabel(row.status);
      if (category && (row.status == null || status === 'ativa' || status === 'ativo')) counts[category]++;
    }
  }
  function evidence(count: number) {
    return count
      ? { status: 'found', source: 'placadata', details: { occurrenceCount: count } }
      : { status: 'unavailable', source: 'placadata' };
  }
  return { auction: evidence(counts.auction), accident: evidence(counts.accident), theft: evidence(counts.theft) };
}

export function parsePlacadataCommercialReport(payload: unknown, plate: string, chassisApproved: boolean): CommercialVehicleReport {
  const raw = record(payload);
  if (typeof raw.placa !== 'string' || normalizePlate(raw.placa) !== plate) throw Error('PLATE_MISMATCH');
  const plateData = record(raw.dadosPlaca);
  const basics = record(raw.dadosBasicos);
  const normalized = record(raw.fipe);
  const identity = parsePlacadataVehicle({
    placa: raw.placa,
    dadosPlaca: {
      placa: plateData.placa,
      marca: plateData.marca ?? plateData.MARCA,
      modelo: plateData.modelo ?? plateData.MODELO,
      anoModelo: plateData.anoModelo ?? plateData.ano_modelo,
    },
    dadosBasicos: basics,
    fipe: normalized,
    fichaCompleta: raw.fichaCompleta,
  }, plate, true);

  const color = safeLabel(plateData.cor ?? basics.cor ?? normalized.cor);
  const fuel = safeLabel(plateData.combustivel ?? basics.combustivel ?? normalized.combustivel);
  const vin = chassisApproved && typeof raw.chassi === 'string' ? raw.chassi.trim().toUpperCase() : undefined;
  const chassis = vin && /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : undefined;

  const report = visibleCommercialReport({
    vehicleIdentity: { plate, make: identity.make, model: identity.model, year: identity.year, source: 'placadata' },
    color, fuel, chassis, fipe: identity.fipe,
    ...events(record(raw.restricoes).itens),
  }, chassisApproved);
  if (!report ||
      (report.fipe.length === 0 && [report.auction, report.accident, report.theft]
        .every(category => category.status === 'unavailable'))) {
    throw Error('COMMERCIAL_REPORT_COVERAGE_UNAVAILABLE');
  }
  return report;
}
