import type { VehicleProvider } from '../domain/provider';
export class MockVehicleProvider implements VehicleProvider {
  async identify(plate: string) {
    return {plate, make:'Marca fictícia', model:'Modelo de demonstração', year:2020};
  }
}
