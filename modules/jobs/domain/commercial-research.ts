import { z } from 'zod';

export const technicalResult = z.object({
  vehicleIdentity: z.object({
    plate: z.string().regex(/^[A-Z]{3}\d[A-Z0-9]\d{2}$/),
    make: z.string().min(1).max(200), model: z.string().min(1).max(200),
    year: z.number().int().min(1900).max(2100), manufactureYear: z.number().int().min(1900).max(2100).optional(),
    source: z.literal('placadata'),
  }),
  color: z.string().max(40).optional(),
  fuel: z.string().max(40).optional(),
  technical: z.partialRecord(
    z.enum(['potencia', 'cilindrada', 'combustivel', 'cambio', 'transmissao', 'consumo',
      'torque', 'potenciaMaxima', 'torqueMaximo']),
    z.string().min(1).max(200),
  ),
  fipe: z.array(z.object({
    month: z.string().regex(/^(0[1-9]|1[0-2])\/\d{4}$/),
    priceCents: z.number().int().positive().safe(),
  })).max(120),
});

// Keep only the states of approved report categories. Do not persist provider documents or raw evidence.
const evidence = z.enum(['found', 'not_found', 'unavailable']);
export const liveProvenanceResult = z.object({
  environment: z.literal('production'),
  plate: z.string().regex(/^[A-Z]{3}\d[A-Z0-9]\d{2}$/),
  auction: evidence.optional(), accident: evidence.optional(), theft: evidence.optional(),
  recall: evidence.optional(), lien: evidence.optional(),
  judicialRestriction: evidence.optional(), administrativeRestriction: evidence.optional(),
});

export function commercialResearchPollDelay(attempts: number) {
  if (!Number.isInteger(attempts) || attempts < 1 || attempts >= 9) return undefined;
  return Math.min(120, 2 ** attempts);
}
