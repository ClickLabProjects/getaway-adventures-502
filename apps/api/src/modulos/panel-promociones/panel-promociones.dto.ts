import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';
import { urlImagen } from '../../plataforma/config/hosts-imagenes';

/** Solo https: (nada de http:, javascript:, data:) y, si hay IMAGENES_HOSTS_PERMITIDOS, solo esos hosts. */
const urlHttps = urlImagen;

const fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => new Date(`${s}T00:00:00Z`).toISOString().startsWith(s), 'fecha inválida');
const codigo = z
  .string()
  .transform((s) => s.replace(/\s+/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9_-]{3,30}$/));

const campos = {
  titulo: z.string().trim().min(2).max(120),
  titulo_en: z.string().trim().max(120).nullable(),
  descripcion: z.string().trim().max(2000),
  descripcion_en: z.string().trim().max(2000).nullable(),
  imagen_url: urlHttps.nullable(),
  codigo: codigo.nullable(),
  descuento_pct: z.number().min(0).max(100),
  tour_id: z.string().uuid().nullable(),
  aplica_todos: z.boolean(),
  desde: fecha.nullable(),
  hasta: fecha.nullable(),
  activo: z.boolean(),
};

export const crearPromoEsquema = z.object(campos).partial().required({ titulo: true, descuento_pct: true }).strict();
export type CrearPromo = z.infer<typeof crearPromoEsquema>;

export const editarPromoEsquema = z
  .object(campos)
  .partial()
  .strict()
  .refine((o) => Object.keys(o).length > 0, 'Sin cambios');
export type EditarPromo = z.infer<typeof editarPromoEsquema>;

export const idPromoEsquema = z.string().uuid();

export class EditarPromoEntradaDto {
  @ApiProperty({ required: false, minLength: 2, maxLength: 120 }) titulo?: string;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 120 }) titulo_en?: string | null;
  @ApiProperty({ required: false, maxLength: 2000 }) descripcion?: string;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 2000 }) descripcion_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 500, format: 'uri', description: 'Solo https' }) imagen_url?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, pattern: '^[A-Z0-9_-]{3,30}$', description: 'Se normaliza a mayúsculas sin espacios' }) codigo?: string | null;
  @ApiProperty({ required: false, minimum: 0, maximum: 100 }) descuento_pct?: number;
  @ApiProperty({ required: false, nullable: true, type: String, format: 'uuid' }) tour_id?: string | null;
  @ApiProperty({ required: false }) aplica_todos?: boolean;
  @ApiProperty({ required: false, nullable: true, type: String, format: 'date' }) desde?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, format: 'date' }) hasta?: string | null;
  @ApiProperty({ required: false }) activo?: boolean;
}

/** Alta: obligatorios titulo y descuento_pct. */
export class CrearPromoEntradaDto {
  @ApiProperty({ minLength: 2, maxLength: 120 }) titulo!: string;
  @ApiProperty({ minimum: 0, maximum: 100 }) descuento_pct!: number;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 120 }) titulo_en?: string | null;
  @ApiProperty({ required: false, maxLength: 2000 }) descripcion?: string;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 2000 }) descripcion_en?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 500, format: 'uri', description: 'Solo https' }) imagen_url?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, pattern: '^[A-Z0-9_-]{3,30}$', description: 'Se normaliza a mayúsculas sin espacios' }) codigo?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, format: 'uuid' }) tour_id?: string | null;
  @ApiProperty({ required: false }) aplica_todos?: boolean;
  @ApiProperty({ required: false, nullable: true, type: String, format: 'date' }) desde?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, format: 'date' }) hasta?: string | null;
  @ApiProperty({ required: false }) activo?: boolean;
}

export class PromoPanelDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() titulo!: string;
  @ApiProperty({ nullable: true, type: String }) titulo_en!: string | null;
  @ApiProperty() descripcion!: string;
  @ApiProperty({ nullable: true, type: String }) descripcion_en!: string | null;
  @ApiProperty({ nullable: true, type: String }) imagen_url!: string | null;
  @ApiProperty({ nullable: true, type: String }) codigo!: string | null;
  @ApiProperty() descuento_pct!: number;
  @ApiProperty({ nullable: true, type: String, format: 'uuid' }) tour_id!: string | null;
  @ApiProperty() aplica_todos!: boolean;
  @ApiProperty({ nullable: true, type: String, format: 'date' }) desde!: string | null;
  @ApiProperty({ nullable: true, type: String, format: 'date' }) hasta!: string | null;
  @ApiProperty() activo!: boolean;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}
