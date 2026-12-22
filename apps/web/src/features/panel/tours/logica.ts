import type { components } from '@ga/contratos';

export type TourPanel = components['schemas']['TourPanelDto'];
export type EditarTour = components['schemas']['EditarTourEntradaDto'];
export type CrearTour = components['schemas']['CrearTourEntradaDto'];
export type SalidaPanel = components['schemas']['SalidaPanelDto'];

export const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;
export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TipoImagen = (typeof TIPOS_IMAGEN)[number];

/** Días ISO: lunes = 1 … domingo = 7. */
export const DIAS_ISO: { n: number; corto: string; largo: string }[] = [
  { n: 1, corto: 'Lun', largo: 'Lunes' }, { n: 2, corto: 'Mar', largo: 'Martes' }, { n: 3, corto: 'Mié', largo: 'Miércoles' },
  { n: 4, corto: 'Jue', largo: 'Jueves' }, { n: 5, corto: 'Vie', largo: 'Viernes' }, { n: 6, corto: 'Sáb', largo: 'Sábado' },
  { n: 7, corto: 'Dom', largo: 'Domingo' },
];

/** Día ISO (lunes=1 … domingo=7) de una fecha 'YYYY-MM-DD'. Sin zona horaria: la fecha es de negocio. */
export function diaIso(fecha: string): number {
  const d = new Date(`${fecha.slice(0, 10)}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

export function alternarDia(dias: number[], n: number): number[] {
  return (dias.includes(n) ? dias.filter((d) => d !== n) : [...dias, n]).sort((a, b) => a - b);
}

export type ModoCierre = 'ninguno' | 'dia_anterior' | 'horas';

/** Estado del formulario: todo texto salvo listas y booleanos. */
export interface FormTour {
  slug: string;
  nombre: string; nombre_en: string;
  destino: string; destino_en: string;
  descripcion: string; descripcion_en: string;
  duracion: string; duracion_en: string;
  punto_salida: string; punto_salida_en: string;
  horario: string; horario_en: string;
  incluye: string; incluye_en: string; // una línea por elemento
  precio_q: string;
  hora_salida: string;
  modoCierre: ModoCierre;
  cierre_hora_dia_anterior: string;
  horas_corte: string;
  max_personas_web: string;
  pct_anticipo: string;
  unidad_cupo: 'personas' | 'vehiculos';
  precio_acompanante_q: string;
  dias_semana: number[];
  horas_salida: string; // "07:00, 13:00"
  cupo_defecto: string;
  activo: boolean;
  orden: string;
  lat: string; lng: string;
  imagen_url: string;
  galeria: string[];
}

const s = (v: string | null | undefined) => v ?? '';
const n = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));

export function aFormulario(t: TourPanel): FormTour {
  return {
    slug: t.slug,
    nombre: t.nombre, nombre_en: s(t.nombre_en),
    destino: t.destino, destino_en: s(t.destino_en),
    descripcion: t.descripcion, descripcion_en: s(t.descripcion_en),
    duracion: t.duracion, duracion_en: s(t.duracion_en),
    punto_salida: t.punto_salida, punto_salida_en: s(t.punto_salida_en),
    horario: s(t.horario), horario_en: s(t.horario_en),
    incluye: t.incluye.join('\n'), incluye_en: t.incluye_en.join('\n'),
    precio_q: String(t.precio_q),
    hora_salida: s(t.hora_salida),
    modoCierre: t.cierre_hora_dia_anterior ? 'dia_anterior' : t.horas_corte !== null ? 'horas' : 'ninguno',
    cierre_hora_dia_anterior: s(t.cierre_hora_dia_anterior),
    horas_corte: n(t.horas_corte),
    max_personas_web: n(t.max_personas_web),
    pct_anticipo: n(t.pct_anticipo),
    unidad_cupo: t.unidad_cupo,
    precio_acompanante_q: n(t.precio_acompanante_q),
    dias_semana: [...(t.dias_semana ?? [])].sort((a, b) => a - b),
    horas_salida: (t.horas_salida ?? []).join(', '),
    cupo_defecto: n(t.cupo_defecto),
    activo: t.activo,
    orden: String(t.orden),
    lat: n(t.lat), lng: n(t.lng),
    imagen_url: s(t.imagen_url),
    galeria: [...t.galeria],
  };
}

export function formularioVacio(): FormTour {
  return {
    slug: '', nombre: '', nombre_en: '', destino: '', destino_en: '', descripcion: '', descripcion_en: '',
    duracion: '', duracion_en: '', punto_salida: '', punto_salida_en: '', horario: '', horario_en: '',
    incluye: '', incluye_en: '', precio_q: '', hora_salida: '', modoCierre: 'ninguno', cierre_hora_dia_anterior: '',
    horas_corte: '', max_personas_web: '', pct_anticipo: '', unidad_cupo: 'personas', precio_acompanante_q: '',
    dias_semana: [], horas_salida: '', cupo_defecto: '', activo: true, orden: '0', lat: '', lng: '', imagen_url: '', galeria: [],
  };
}

export const lineas = (txt: string): string[] => txt.split('\n').map((x) => x.trim()).filter(Boolean);
export const listaHoras = (txt: string): string[] => txt.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
const numONull = (v: string): number | null => (v.trim() === '' ? null : Number(v.replace(',', '.')));
const textoONull = (v: string): string | null => (v.trim() === '' ? null : v.trim());
const mismos = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Convierte el formulario en el cuerpo de la API (todos los campos, ya tipados). */
export function formularioACampos(f: FormTour): Omit<CrearTour, 'slug'> {
  const unidadVeh = f.unidad_cupo === 'vehiculos';
  return {
    nombre: f.nombre.trim(), nombre_en: textoONull(f.nombre_en),
    destino: f.destino.trim(), destino_en: textoONull(f.destino_en),
    descripcion: f.descripcion.trim(), descripcion_en: textoONull(f.descripcion_en),
    duracion: f.duracion.trim(), duracion_en: textoONull(f.duracion_en),
    punto_salida: f.punto_salida.trim(), punto_salida_en: textoONull(f.punto_salida_en),
    horario: textoONull(f.horario), horario_en: textoONull(f.horario_en),
    incluye: lineas(f.incluye), incluye_en: lineas(f.incluye_en),
    precio_q: Number(f.precio_q.replace(',', '.')),
    hora_salida: textoONull(f.hora_salida),
    cierre_hora_dia_anterior: f.modoCierre === 'dia_anterior' ? textoONull(f.cierre_hora_dia_anterior) : null,
    horas_corte: f.modoCierre === 'horas' ? numONull(f.horas_corte) : null,
    max_personas_web: numONull(f.max_personas_web),
    pct_anticipo: numONull(f.pct_anticipo),
    unidad_cupo: f.unidad_cupo,
    precio_acompanante_q: unidadVeh ? numONull(f.precio_acompanante_q) : null,
    dias_semana: f.dias_semana.length ? [...f.dias_semana].sort((a, b) => a - b) : null,
    horas_salida: listaHoras(f.horas_salida).length ? listaHoras(f.horas_salida) : null,
    cupo_defecto: numONull(f.cupo_defecto),
    activo: f.activo,
    orden: Number(f.orden || 0),
    lat: numONull(f.lat), lng: numONull(f.lng),
    imagen_url: textoONull(f.imagen_url),
    galeria: f.galeria,
  };
}

/** PATCH con solo los campos que cambiaron respecto al tour original. Vacío = no hay cambios. */
export function armarPatch(original: TourPanel, f: FormTour): EditarTour {
  const nuevo = formularioACampos(f) as Record<string, unknown>;
  const viejo = original as unknown as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(nuevo)) {
    const o = viejo[k] ?? null;
    const igual = Array.isArray(v) || Array.isArray(o)
      ? mismos((v as unknown[] | null) ?? [], (o as unknown[] | null) ?? []) && (v === null) === (o === null)
      : v === o;
    if (!igual) patch[k] = v;
  }
  return patch as EditarTour;
}

export type ErrorArchivo = 'tipo' | 'tamano' | 'vacio';

/** Validación en el navegador (el servidor vuelve a validar). null = válido. */
export function validarArchivo(a: { type: string; size: number }): ErrorArchivo | null {
  if (!(TIPOS_IMAGEN as readonly string[]).includes(a.type)) return 'tipo';
  if (a.size <= 0) return 'vacio';
  if (a.size > MAX_BYTES_IMAGEN) return 'tamano';
  return null;
}

export const esUrlHttps = (v: string): boolean => {
  try { return new URL(v).protocol === 'https:'; } catch { return false; }
};

/** Errores de campo del formulario antes de enviar (reglas simples; el resto lo valida la API). */
export function validarFormulario(f: FormTour, nuevo: boolean, original?: TourPanel | null): string | null {
  if (nuevo && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.slug)) return 'El identificador (slug) solo admite minúsculas, números y guiones.';
  if (!f.nombre.trim() || !f.destino.trim()) return 'Nombre y destino son obligatorios.';
  if (nuevo && (!f.duracion.trim() || !f.punto_salida.trim())) return 'Duración y punto de salida son obligatorios.';
  const precio = Number(f.precio_q.replace(',', '.'));
  if (f.precio_q.trim() === '' || !Number.isFinite(precio) || precio < 0) return 'Indica un precio válido.';
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (f.hora_salida && !hhmm.test(f.hora_salida)) return 'La hora de salida debe ser HH:MM.';
  if (f.modoCierre === 'dia_anterior' && !hhmm.test(f.cierre_hora_dia_anterior)) return 'Indica la hora de cierre del día anterior (HH:MM).';
  if (f.modoCierre === 'horas' && f.horas_corte.trim() === '') return 'Indica las horas de corte.';
  if (listaHoras(f.horas_salida).some((h) => !hhmm.test(h))) return 'Las horas de salida deben ser HH:MM separadas por coma.';
  // Un tour antiguo puede traer una ruta local: solo se exige https si la portada cambió.
  if (f.imagen_url && f.imagen_url !== (original?.imagen_url ?? '') && !esUrlHttps(f.imagen_url)) return 'La imagen de portada debe ser una URL https.';
  return null;
}

/** Cuerpo para generar salidas. */
export function validarGeneracion(
  g: { desde: string; hasta: string; dias: number[]; horas: string; cupo: string }, hoy: string,
): string | null {
  if (!g.desde || !g.hasta) return 'Indica las fechas desde y hasta.';
  if (g.desde < hoy) return 'La fecha de inicio no puede ser anterior a hoy.';
  if (g.hasta < g.desde) return 'La fecha final no puede ser anterior a la inicial.';
  if (diasEntre(g.desde, g.hasta) > 366) return 'El rango no puede pasar de 366 días.';
  if (!g.dias.length) return 'Elige al menos un día de la semana.';
  const horas = listaHoras(g.horas);
  if (!horas.length) return 'Indica al menos una hora (HH:MM).';
  if (horas.some((h) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(h))) return 'Las horas deben ser HH:MM.';
  const c = Number(g.cupo);
  if (!Number.isInteger(c) || c < 1 || c > 1000) return 'El cupo debe estar entre 1 y 1000.';
  return null;
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);
}

export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
}

/** Hoy en Guatemala (UTC-6 sin horario de verano). */
export function hoyGT(ahora = new Date()): string {
  return new Date(ahora.getTime() - 6 * 3_600_000).toISOString().slice(0, 10);
}

export function armarPatchSalida(
  o: { cupo: number; hora: string; activo: boolean; precio_q: number | null },
  n: { cupo: string; hora: string; activo: boolean; precio: string },
  puedePrecio: boolean,
): { cupo?: number; hora?: string; activo?: boolean; precio_q?: number | null } {
  const p: { cupo?: number; hora?: string; activo?: boolean; precio_q?: number | null } = {};
  const cupo = Number(n.cupo);
  if (cupo !== o.cupo) p.cupo = cupo;
  if (n.hora.slice(0, 5) !== o.hora.slice(0, 5)) p.hora = n.hora.slice(0, 5);
  if (n.activo !== o.activo) p.activo = n.activo;
  if (puedePrecio) {
    const pr = n.precio.trim() === '' ? null : Number(n.precio.replace(',', '.'));
    if (pr !== o.precio_q) p.precio_q = pr;
  }
  return p;
}

type ClaveTexto = 'nombre' | 'nombre_en' | 'destino' | 'destino_en' | 'descripcion' | 'descripcion_en' | 'duracion' | 'duracion_en' | 'punto_salida' | 'punto_salida_en' | 'horario' | 'horario_en' | 'incluye' | 'incluye_en';
const PARES_EN: [ClaveTexto, ClaveTexto, string][] = [
  ['nombre', 'nombre_en', 'Nombre'], ['destino', 'destino_en', 'Destino'], ['descripcion', 'descripcion_en', 'Descripción'],
  ['duracion', 'duracion_en', 'Duración'], ['punto_salida', 'punto_salida_en', 'Punto de salida'],
  ['horario', 'horario_en', 'Horario'], ['incluye', 'incluye_en', 'Incluye'],
];

/** Etiquetas de los campos con texto en español pero sin su versión en inglés. */
export function camposEnVacios(f: Pick<FormTour, ClaveTexto>): string[] {
  return PARES_EN.filter(([es, en]) => String(f[es]).trim() && !String(f[en]).trim()).map(([, , etiqueta]) => etiqueta);
}
