import type { components } from '@ga/contratos';

export type PromoPanel = components['schemas']['PromoPanelDto'];
export type EntradaPromo = components['schemas']['CrearPromoEntradaDto'];

export interface FormPromo {
  titulo: string; titulo_en: string; descripcion: string; descripcion_en: string; codigo: string;
  descuento_pct: string; aplica_todos: boolean; tour_id: string; desde: string; hasta: string; imagen_url: string; activo: boolean;
}
export type ErroresPromo = Partial<Record<'titulo' | 'codigo' | 'descuento_pct' | 'tour_id' | 'hasta' | 'imagen_url', true>>;

export const FORM_VACIO: FormPromo = {
  titulo: '', titulo_en: '', descripcion: '', descripcion_en: '', codigo: '', descuento_pct: '10',
  aplica_todos: true, tour_id: '', desde: '', hasta: '', imagen_url: '', activo: true,
};

/** Mayúsculas y sin espacios, igual que la API. */
export const normalizarCodigo = (s: string): string => s.toUpperCase().replace(/\s+/g, '');

export function aForm(p: PromoPanel): FormPromo {
  return {
    titulo: p.titulo, titulo_en: p.titulo_en ?? '', descripcion: p.descripcion, descripcion_en: p.descripcion_en ?? '',
    codigo: p.codigo ?? '', descuento_pct: String(p.descuento_pct), aplica_todos: p.aplica_todos, tour_id: p.tour_id ?? '',
    desde: p.desde ?? '', hasta: p.hasta ?? '', imagen_url: p.imagen_url ?? '', activo: p.activo,
  };
}

/** Solo forma (la API repite estas reglas y es quien decide el tope de descuento). */
export function validar(f: FormPromo): ErroresPromo {
  const e: ErroresPromo = {};
  const t = f.titulo.trim().length;
  if (t < 2 || t > 120) e.titulo = true;
  const cod = normalizarCodigo(f.codigo);
  if (cod && !/^[A-Z0-9_-]{3,30}$/.test(cod)) e.codigo = true;
  const d = Number(f.descuento_pct);
  if (f.descuento_pct.trim() === '' || !Number.isFinite(d) || d < 0 || d > 100) e.descuento_pct = true;
  if (!f.aplica_todos && !f.tour_id) e.tour_id = true;
  if (f.desde && f.hasta && f.hasta < f.desde) e.hasta = true;
  if (f.imagen_url.trim() && !/^https:\/\/\S+$/i.test(f.imagen_url.trim())) e.imagen_url = true;
  return e;
}

const nulo = (s: string) => (s.trim() === '' ? null : s.trim());

/** Cuerpo para crear o editar (en edición se mandan todos los campos: vaciar un campo lo deja en null). */
export function aEntrada(f: FormPromo): EntradaPromo {
  return {
    titulo: f.titulo.trim(), titulo_en: nulo(f.titulo_en), descripcion: f.descripcion.trim(), descripcion_en: nulo(f.descripcion_en),
    imagen_url: nulo(f.imagen_url), codigo: nulo(normalizarCodigo(f.codigo)), descuento_pct: Number(f.descuento_pct),
    aplica_todos: f.aplica_todos, tour_id: f.aplica_todos ? null : f.tour_id || null,
    desde: nulo(f.desde), hasta: nulo(f.hasta), activo: f.activo,
  };
}

export type EstadoVigencia = 'activa' | 'programada' | 'vencida' | 'inactiva';

/** `hoy` es 'YYYY-MM-DD' de Guatemala. Solo etiqueta; la validez real la decide la API al reservar. */
export function vigencia(p: Pick<PromoPanel, 'activo' | 'desde' | 'hasta'>, hoy: string): EstadoVigencia {
  if (!p.activo) return 'inactiva';
  if (p.desde && p.desde > hoy) return 'programada';
  if (p.hasta && p.hasta < hoy) return 'vencida';
  return 'activa';
}

export const hoyGT = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guatemala' }).format(new Date());
