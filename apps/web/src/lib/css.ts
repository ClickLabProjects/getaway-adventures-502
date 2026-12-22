/** Valor seguro para `background-image`: comillas y paréntesis escapados para que una URL no pueda cerrar `url(...)`. */
export function cssUrl(u: string): string {
  const seguro = encodeURI(u).replace(/["'\\()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
  return `url("${seguro}")`;
}
