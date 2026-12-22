import { z } from 'zod';

/** Solo https: (nada de http:, javascript:, data:). */
const urlHttps = z.string().max(500).url().refine((u) => u.toLowerCase().startsWith('https://'), 'Debe ser https');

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

export interface PromoPanelDto {
  id: string; titulo: string; titulo_en: string | null; descripcion: string; descripcion_en: string | null;
  imagen_url: string | null; codigo: string | null; descuento_pct: number; tour_id: string | null;
  aplica_todos: boolean; desde: string | null; hasta: string | null; activo: boolean; created_at: string;
}
