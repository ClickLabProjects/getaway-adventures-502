import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';
import { urlImagen } from '../../plataforma/config/hosts-imagenes';

/** Solo https: (nada de http:, javascript:, data:) y, si hay IMAGENES_HOSTS_PERMITIDOS, solo esos hosts. */
const urlHttps = urlImagen;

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


// ---- Cuerpos de entrada (reflejan los esquemas zod de arriba) -----------------------------------------------

/** Edición parcial (PATCH): todos los campos son opcionales, al menos uno. `slug` no se puede cambiar. */
export class EditarTourEntradaDto {
  @ApiProperty({ required: false, minLength: 1, maxLength: 200 }) nombre?: string;
  @ApiProperty({ required: false, minLength: 1, maxLength: 200 }) destino?: string;
  @ApiProperty({ required: false, maxLength: 5000 }) descripcion?: string;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 500, format: 'uri', description: 'Solo https' }) imagen_url?: string | null;
  @ApiProperty({ required: false, minimum: 0, maximum: 99999999 }) precio_q?: number;
  @ApiProperty({ required: false, minLength: 1, maxLength: 100 }) duracion?: string;
  @ApiProperty({ required: false, type: [String], maxItems: 50 }) incluye?: string[];
  @ApiProperty({ required: false, minLength: 1, maxLength: 200 }) punto_salida?: string;
  @ApiProperty({ required: false }) activo?: boolean;
  @ApiProperty({ required: false, type: Number, minimum: -10000, maximum: 10000 }) orden?: number;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) horario?: string | null;
  @ApiProperty({ required: false, type: [String], maxItems: 30, description: 'URLs https' }) galeria?: string[];
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 13, maximum: 18.5 }) lat?: number | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: -92.5, maximum: -88 }) lng?: number | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) nombre_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) destino_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 5000 }) descripcion_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 100 }) duracion_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) punto_salida_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) horario_en?: string | null;
  @ApiProperty({ required: false, type: [String], maxItems: 50 }) incluye_en?: string[];
  @ApiProperty({ required: false, nullable: true, type: String, pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '07:30' }) hora_salida?: string | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 0, maximum: 168 }) horas_corte?: number | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 1, maximum: 30 }) max_personas_web?: number | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 0, maximum: 100 }) pct_anticipo?: number | null;
  @ApiProperty({ required: false, nullable: true, type: String, pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }) cierre_hora_dia_anterior?: string | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 0, maximum: 99999999 }) precio_acompanante_q?: number | null;
  @ApiProperty({ required: false, enum: ['personas', 'vehiculos'] }) unidad_cupo?: 'personas' | 'vehiculos';
  @ApiProperty({ required: false, nullable: true, type: [Number], minItems: 1, maxItems: 7, description: '1 = lunes ... 7 = domingo' }) dias_semana?: number[] | null;
  @ApiProperty({ required: false, nullable: true, type: [String], minItems: 1, maxItems: 12, description: 'HH:MM' }) horas_salida?: string[] | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 1, maximum: 1000 }) cupo_defecto?: number | null;
}

/** Alta: obligatorios slug, nombre, destino y precio_q; el resto es opcional. */
export class CrearTourEntradaDto {
  @ApiProperty({ pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', minLength: 2, maxLength: 120 }) slug!: string;
  @ApiProperty({ minLength: 1, maxLength: 200 }) nombre!: string;
  @ApiProperty({ minLength: 1, maxLength: 200 }) destino!: string;
  @ApiProperty({ minimum: 0, maximum: 99999999 }) precio_q!: number;
  @ApiProperty({ required: false, maxLength: 5000 }) descripcion?: string;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 500, format: 'uri', description: 'Solo https' }) imagen_url?: string | null;
  @ApiProperty({ required: false, minLength: 1, maxLength: 100 }) duracion?: string;
  @ApiProperty({ required: false, type: [String], maxItems: 50 }) incluye?: string[];
  @ApiProperty({ required: false, minLength: 1, maxLength: 200 }) punto_salida?: string;
  @ApiProperty({ required: false }) activo?: boolean;
  @ApiProperty({ required: false, type: Number, minimum: -10000, maximum: 10000 }) orden?: number;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) horario?: string | null;
  @ApiProperty({ required: false, type: [String], maxItems: 30, description: 'URLs https' }) galeria?: string[];
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 13, maximum: 18.5 }) lat?: number | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: -92.5, maximum: -88 }) lng?: number | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) nombre_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) destino_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 5000 }) descripcion_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 100 }) duracion_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) punto_salida_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 200 }) horario_en?: string | null;
  @ApiProperty({ required: false, type: [String], maxItems: 50 }) incluye_en?: string[];
  @ApiProperty({ required: false, nullable: true, type: String, pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '07:30' }) hora_salida?: string | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 0, maximum: 168 }) horas_corte?: number | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 1, maximum: 30 }) max_personas_web?: number | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 0, maximum: 100 }) pct_anticipo?: number | null;
  @ApiProperty({ required: false, nullable: true, type: String, pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }) cierre_hora_dia_anterior?: string | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 0, maximum: 99999999 }) precio_acompanante_q?: number | null;
  @ApiProperty({ required: false, enum: ['personas', 'vehiculos'] }) unidad_cupo?: 'personas' | 'vehiculos';
  @ApiProperty({ required: false, nullable: true, type: [Number], minItems: 1, maxItems: 7, description: '1 = lunes ... 7 = domingo' }) dias_semana?: number[] | null;
  @ApiProperty({ required: false, nullable: true, type: [String], minItems: 1, maxItems: 12, description: 'HH:MM' }) horas_salida?: string[] | null;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 1, maximum: 1000 }) cupo_defecto?: number | null;
}

export class GenerarSalidasEntradaDto {
  @ApiProperty({ format: 'date' }) desde!: string;
  @ApiProperty({ format: 'date' }) hasta!: string;
  @ApiProperty({ required: false, type: [Number], minItems: 1, maxItems: 7, description: '1 = lunes ... 7 = domingo; si falta, usa los del tour' }) dias_semana?: number[];
  @ApiProperty({ required: false, type: [String], minItems: 1, maxItems: 12, description: 'HH:MM; si falta, usa las del tour' }) horas?: string[];
  @ApiProperty({ required: false, minimum: 1, maximum: 1000, description: 'Si falta, usa cupo_defecto del tour' }) cupo?: number;
}

export class EditarSalidaEntradaDto {
  @ApiProperty({ required: false, minimum: 1, maximum: 1000 }) cupo?: number;
  @ApiProperty({ required: false, pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '07:30' }) hora?: string;
  @ApiProperty({ required: false }) activo?: boolean;
  @ApiProperty({ required: false, nullable: true, type: Number, minimum: 0, maximum: 99999999, description: 'null = usa el precio del tour' }) precio_q?: number | null;
}

// ---- Respuestas ----------------------------------------------------------------------------------------------

export class TourPanelDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty({ minLength: 1, maxLength: 200 }) nombre!: string;
  @ApiProperty({ minLength: 1, maxLength: 200 }) destino!: string;
  @ApiProperty({ maxLength: 5000 }) descripcion!: string;
  @ApiProperty({ nullable: true, type: String, maxLength: 500, format: 'uri', description: 'Solo https' }) imagen_url!: string | null;
  @ApiProperty({ minimum: 0, maximum: 99999999 }) precio_q!: number;
  @ApiProperty({ minLength: 1, maxLength: 100 }) duracion!: string;
  @ApiProperty({ type: [String], maxItems: 50 }) incluye!: string[];
  @ApiProperty({ minLength: 1, maxLength: 200 }) punto_salida!: string;
  @ApiProperty({  }) activo!: boolean;
  @ApiProperty({ type: Number, minimum: -10000, maximum: 10000 }) orden!: number;
  @ApiProperty({ nullable: true, type: String, maxLength: 200 }) horario!: string | null;
  @ApiProperty({ type: [String], maxItems: 30, description: 'URLs https' }) galeria!: string[];
  @ApiProperty({ nullable: true, type: Number, minimum: 13, maximum: 18.5 }) lat!: number | null;
  @ApiProperty({ nullable: true, type: Number, minimum: -92.5, maximum: -88 }) lng!: number | null;
  @ApiProperty({ nullable: true, type: String, maxLength: 200 }) nombre_en!: string | null;
  @ApiProperty({ nullable: true, type: String, maxLength: 200 }) destino_en!: string | null;
  @ApiProperty({ nullable: true, type: String, maxLength: 5000 }) descripcion_en!: string | null;
  @ApiProperty({ nullable: true, type: String, maxLength: 100 }) duracion_en!: string | null;
  @ApiProperty({ nullable: true, type: String, maxLength: 200 }) punto_salida_en!: string | null;
  @ApiProperty({ nullable: true, type: String, maxLength: 200 }) horario_en!: string | null;
  @ApiProperty({ type: [String], maxItems: 50 }) incluye_en!: string[];
  @ApiProperty({ nullable: true, type: String, pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '07:30' }) hora_salida!: string | null;
  @ApiProperty({ nullable: true, type: Number, minimum: 0, maximum: 168 }) horas_corte!: number | null;
  @ApiProperty({ nullable: true, type: Number, minimum: 1, maximum: 30 }) max_personas_web!: number | null;
  @ApiProperty({ nullable: true, type: Number, minimum: 0, maximum: 100 }) pct_anticipo!: number | null;
  @ApiProperty({ nullable: true, type: String, pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }) cierre_hora_dia_anterior!: string | null;
  @ApiProperty({ nullable: true, type: Number, minimum: 0, maximum: 99999999 }) precio_acompanante_q!: number | null;
  @ApiProperty({ enum: ['personas', 'vehiculos'] }) unidad_cupo!: 'personas' | 'vehiculos';
  @ApiProperty({ nullable: true, type: [Number], minItems: 1, maxItems: 7, description: '1 = lunes ... 7 = domingo' }) dias_semana!: number[] | null;
  @ApiProperty({ nullable: true, type: [String], minItems: 1, maxItems: 12, description: 'HH:MM' }) horas_salida!: string[] | null;
  @ApiProperty({ nullable: true, type: Number, minimum: 1, maximum: 1000 }) cupo_defecto!: number | null;
  /** Valor para el header If-Match (con precisión de microsegundos). */
  @ApiProperty({ description: 'Valor para el header If-Match (con precisión de microsegundos)' }) actualizado_en!: string;
}

export class SalidaPanelDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) tour_id!: string;
  @ApiProperty({ format: 'date' }) fecha!: string;
  @ApiProperty({ example: '07:30' }) hora!: string;
  @ApiProperty() cupo!: number;
  @ApiProperty() ocupados!: number;
  @ApiProperty({ nullable: true, type: Number }) precio_q!: number | null;
  @ApiProperty() activo!: boolean;
  @ApiProperty() reservas_activas!: number;
}

export class GeneracionDto {
  @ApiProperty() creadas!: number;
  @ApiProperty() omitidas!: number;
}
