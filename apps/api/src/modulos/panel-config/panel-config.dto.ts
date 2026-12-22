import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';

export const sinParametrosEsquema = z.object({}).strict();

export const desactivarParamsEsquema = z.object({ sub: z.string().min(1).max(128).regex(/^[^\s]+$/) }).strict();

export class ConfiguracionDto {
  @ApiProperty() clave!: string;
  @ApiProperty({ description: 'Valor JSON' }) valor!: unknown;
  @ApiProperty() descripcion!: string;
  @ApiProperty() pendiente_confirmar!: boolean;
  @ApiProperty() actualizado_en!: string;
}

export class ConfiguracionCambioDto {
  @ApiProperty() clave!: string;
  @ApiProperty() valor_anterior!: unknown;
  @ApiProperty() valor_nuevo!: unknown;
  @ApiProperty() cambiado_en!: string;
  @ApiProperty({ nullable: true, type: String }) cambiado_por!: string | null;
}

export class UsuarioPanelDto {
  @ApiProperty() sub!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: ['dueno', 'admin', 'personal', 'guia'] }) rol!: string;
  @ApiProperty() activo!: boolean;
  @ApiProperty() creado_en!: string;
}
