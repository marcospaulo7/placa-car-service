export type EvidenceStatus = 'found' | 'not_found' | 'unavailable';
export type VehicleIdentity = { plate: string; make: string; model: string; year: number };
export interface VehicleProvider {
  identify(plate: string): Promise<VehicleIdentity | null>;
}
