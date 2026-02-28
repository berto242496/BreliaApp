const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

export function isValidDniNie(value: string): boolean {
  const clean = value.toUpperCase().replace(/\s|-/g, '');
  if (/^[0-9]{8}[A-Z]$/.test(clean)) {
    const num = Number(clean.slice(0, 8));
    return DNI_LETTERS[num % 23] === clean[8];
  }
  if (/^[XYZ][0-9]{7}[A-Z]$/.test(clean)) {
    const map: Record<string, string> = { X: '0', Y: '1', Z: '2' };
    const num = Number(map[clean[0]] + clean.slice(1, 8));
    return DNI_LETTERS[num % 23] === clean[8];
  }
  return false;
}
