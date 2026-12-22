import { z } from 'zod';

/** Solo https: (nada de http:, javascript:, data:). */
const urlHttps = z.string().max(500).url().refine((u) => u.toLowerCase().startsWith('https://'), 'Debe ser https');

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const hora = z.string().regex(HORA, 'HH:MM');
const fecha = z.string().regex(FECHA).refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s), 'fecha inválida');
const dinero = z.number().min(0).max(99_999_999);
const texto = (max: number) => z.string().trim().max(max);
const diasSemana = z.array(z.number().int().min(1).max(7)).min(1).max(7);
const horas = z.array(hora).min(1).max(12);

const camposTour = {
  nombre: texto(200).min(1),
  destino: texto(200).min(1),
  descripcion: texto(5000),
  imagen_url: urlHttps.nullable(),
  precio_q: dinero,
  duracion: texto(100).min(1),
  incluye: z.array(texto(200).min(1)).max(50),
  punto_salida: texto(200).min(1),
  activo: z.boolean(),
  orden: z.number().int().min(-10_000).max(10_000),
  horario: texto(200).nullable(),
  galeria: z.array(urlHttps).max(30),
  lat: z.number().min(13).max(18.5).nullable(),
  lng: z.number().min(-92.5).max(-88).nullable(),
  nombre_en: texto(200).nullable(),
  destino_en: texto(200).nullable(),
  descripcion_en: texto(5000).nullable(),
  duracion_en: texto(100).nullable(),
  punto_salida_en: texto(200).nullable(),
  horario_en: texto(200).nullable(),
  incluye_en: z.array(texto(200).min(1)).max(50),
  hora_salida: hora.nullable(),
  horas_corte: z.number().int().min(0).max(168).nullable(),
  max_personas_web: z.number().int().min(1).max(30).nullable(),
  pct_anticipo: z.number().min(0).max(100).nullable(),
  cierre_hora_dia_anterior: hora.nullable(),
  precio_acompanante_q: dinero.nullable(),
  unidad_cupo: z.enum(['personas', 'vehiculos']),
  dias_semana: diasSemana.nullable(),
  horas_salida: horas.nullable(),
  cupo_defecto: z.number().int().min(1).max(1000).nullable(),
};

export const slugEsquema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(2).max(120);

/** Alta: obligatorios nombre, destino y precio; el resto es opcional (la base pone los valores por omisión). */
export const crearTourEsquema = z
  .object({ slug: slugEsquema, ...camposTour })
  .partial()
  .required({ slug: true, nombre: true, destino: true, precio_q: true })
  .strict();
export type CrearTour = z.infer<typeof crearTourEsquema>;

/** Edición parcial; el slug no cambia (lo usan los enlaces públicos). */
export const editarTourEsquema = z
  .object(camposTour)
  .partial()
  .strict()
  .refine((o) => Object.keys(o).length > 0, 'Sin cambios');
export type EditarTour = z.infer<typeof editarTourEsquema>;

export const idEsquema = z.string().uuid();

export const rangoEsquema = z
  .object({ desde: fecha.optional(), hasta: fecha.optional() })
  .strict();
export type Rango = z.infer<typeof rangoEsquema>;

export const generarSalidasEsquema = z
  .object({ desde: fecha, hasta: fecha, dias_semana: diasSemana.optional(), horas: horas.optional(), cupo: z.number().int().min(1).max(1000).optional() })
  .strict();
export type GenerarSalidas = z.infer<typeof generarSalidasEsquema>;

export const editarSalidaEsquema = z
  .object({
    cupo: z.number().int().min(1).max(1000).optional(),
    hora: hora.optional(),
    activo: z.boolean().optional(),
    precio_q: dinero.nullable().optional(),
  })
  .strict()
  .refine((o) => Object.keys(o).length > 0, 'Sin cambios');
export type EditarSalida = z.infer<typeof editarSalidaEsquema>;

export interface TourPanelDto {
  id: string; slug: string; nombre: string; destino: string; descripcion: string; imagen_url: string | null;
  precio_q: number; duracion: string; incluye: string[]; punto_salida: string; activo: boolean; orden: number;
  horario: string | null; galeria: string[]; lat: number | null; lng: number | null;
  nombre_en: string | null; destino_en: string | null; descripcion_en: string | null; duracion_en: string | null;
  punto_salida_en: string | null; horario_en: string | null; incluye_en: string[];
  hora_salida: string | null; horas_corte: number | null; max_personas_web: number | null; pct_anticipo: number | null;
  cierre_hora_dia_anterior: string | null; precio_acompanante_q: number | null; unidad_cupo: 'personas' | 'vehiculos';
  dias_semana: number[] | null; horas_salida: string[] | null; cupo_defecto: number | null;
  /** Valor para el header If-Match (con precisión de microsegundos). */
  actualizado_en: string;
}

export interface SalidaPanelDto {
  id: string; tour_id: string; fecha: string; hora: string; cupo: number; ocupados: number;
  precio_q: number | null; activo: boolean; reservas_activas: number;
}

export interface GeneracionDto { creadas: number; omitidas: number }
