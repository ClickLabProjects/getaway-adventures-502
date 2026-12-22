import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';

export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const EXTENSION: Record<(typeof TIPOS_IMAGEN)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
export const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;

export const subidaEsquema = z
  .object({
    tipo_contenido: z.enum(TIPOS_IMAGEN),
    tamano_bytes: z.number().int().min(1).max(MAX_BYTES_IMAGEN),
    proposito: z.enum(['tour']),
  })
  .strict();
export type Subida = z.infer<typeof subidaEsquema>;

export class SubidaEntradaDto {
  @ApiProperty({ enum: TIPOS_IMAGEN }) tipo_contenido!: string;
  @ApiProperty({ minimum: 1, maximum: MAX_BYTES_IMAGEN, description: 'Tamaño exacto del archivo en bytes' }) tamano_bytes!: number;
  @ApiProperty({ enum: ['tour'] }) proposito!: string;
}

export class SubidaDto {
  @ApiProperty({ description: 'URL a la que se envía el formulario multipart (POST) con `campos` y el archivo al final' }) url_subida!: string;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' }, description: 'Campos del formulario, tal cual y antes del campo `file`' }) campos!: Record<string, string>;
  @ApiProperty({ description: 'URL pública definitiva de la imagen (usar en imagen_url/galeria)' }) url_publica!: string;
  @ApiProperty({ description: 'Clave del objeto en S3' }) clave!: string;
  @ApiProperty({ format: 'date-time', description: 'Instante en que caduca la subida' }) expira_en!: string;
}
