export function normalizePlate(value: string): string {
  const plate = value.trim().toUpperCase().replace(/-/g, '');
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate)) throw new Error('INVALID_PLATE');
  return plate;
}
