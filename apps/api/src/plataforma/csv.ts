/**
 * Celda de CSV: neutraliza fórmulas de hoja de cálculo (valores que empiezan con = + - @, tab o CR; incluye
 * números negativos, que se guardan como texto con apóstrofo) y cita lo que lleve coma, comillas o saltos.
 */
export function celdaCsv(valor: string | number | boolean | null | undefined): string {
  let s = valor === null || valor === undefined ? '' : String(valor);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
