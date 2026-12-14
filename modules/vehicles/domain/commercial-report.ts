import { z } from 'zod';

const evidence = z.object({
  status: z.enum(['found', 'not_found', 'unavailable']),
  source: z.literal('placadata'),
  details: z.object({ occurrenceCount: z.number().int().positive() }).optional(),
});

const commercialReport = z.object({
  vehicleIdentity: z.object({
    plate: z.string().regex(/^[A-Z]{3}\d[A-Z0-9]\d{2}$/),
    make: z.string().min(1).max(200),
    model: z.string().min(1).max(200),
    year: z.number().int().min(1900).max(2100),
    source: z.literal('placadata'),
  }),
  color: z.string().min(1).max(40).optional(),
  fuel: z.string().min(1).max(40).optional(),
  chassis: z.string().regex(/^[A-HJ-NPR-Z0-9]{17}$/).optional(),
  fipe: z.array(z.object({
    month: z.string().regex(/^(0[1-9]|1[0-2])\/\d{4}$/),
    priceCents: z.number().int().positive().safe(),
  })).max(120),
  auction: evidence,
  accident: evidence,
  theft: evidence,
});

export type CommercialVehicleReport = z.infer<typeof commercialReport>;

export interface CommercialReportProvider {
  lookupCommercial(plate: string): Promise<CommercialVehicleReport>;
}

export function visibleCommercialReport(payload: unknown, chassisApproved: boolean): CommercialVehicleReport | null {
  const result = commercialReport.safeParse(payload);
  if (!result.success) return null;
  if (!chassisApproved) delete result.data.chassis;
  return result.data;
}
