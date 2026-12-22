// Formato de dinero, fechas y WhatsApp. Las fechas/horas de salidas son texto de Guatemala:
// no se pasan por la zona horaria local del navegador.
export type Idioma = 'en' | 'es';

const LOCALE: Record<Idioma, string> = { en: 'en-US', es: 'es-GT' };
const ZONA_GT = 'America/Guatemala';

const money = new Intl.NumberFormat('es-GT', { style: 'currency', currency: 'GTQ' });
export const formatQ = (n: number) => money.format(n);

/** Fecha GT 'YYYY-MM-DD' (se ancla a mediodía UTC para no cambiar de día por zona horaria). */
export const formatFecha = (
  fecha: string,
  opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
  locale = 'es-GT',
) => new Date(`${fecha.slice(0, 10)}T12:00:00Z`).toLocaleDateString(locale, { ...opts, timeZone: 'UTC' });

/** 'HH:MM' o 'HH:MM:SS' → '7:00 am' (ES) / '7:00 AM' (EN). */
export function formatHora(hora: string, idioma: Idioma = 'es'): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hora);
  if (!m) return hora;
  const h = Number(m[1]);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const sufijo = h < 12 ? 'am' : 'pm';
  return `${h12}:${m[2]} ${idioma === 'en' ? sufijo.toUpperCase() : sufijo}`;
}

/** Instante ISO UTC → fecha y hora en Guatemala. */
export function formatInstanteGT(iso: string, idioma: Idioma = 'es'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(LOCALE[idioma], {
    timeZone: ZONA_GT, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(d);
}

export const WHATSAPP = '50256333618';
export const whatsappLink = (texto: string) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`;
