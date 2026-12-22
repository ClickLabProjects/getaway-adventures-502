import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';

export const SEGMENTOS = ['recurrentes', 'nuevos', 'activos', 'inactivos'] as const;

const emailEsquema = z.string().trim().max(254).pipe(z.email()).transform((s) => s.toLowerCase());

export const listarClientesEsquema = z
  .object({
    segmento: z.enum(SEGMENTOS).optional(),
    acepta: z.enum(['true', 'false']).transform((s) => s === 'true').optional(),
    q: z.string().trim().min(1).max(100).optional(),
    cursor: z.string().min(1).max(300).optional(),
    limite: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListarClientesEntrada = z.infer<typeof listarClientesEsquema>;

export const consentimientoEsquema = z.object({ email: emailEsquema, acepta: z.boolean() }).strict();
export type ConsentimientoEntrada = z.infer<typeof consentimientoEsquema>;

export const anonimizarEsquema = z.object({ email: emailEsquema }).strict();
export type AnonimizarEntrada = z.infer<typeof anonimizarEsquema>;

export class ClienteDto {
  @ApiProperty() email!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty() telefono!: string;
  @ApiProperty() reservas!: number;
  @ApiProperty() reservas_activas!: number;
  @ApiProperty() viajeros!: number;
  @ApiProperty() total_q!: number;
  @ApiProperty() pagado_q!: number;
  @ApiProperty() acepta_promos!: boolean;
  @ApiProperty() primera_reserva!: string;
  @ApiProperty() ultima_reserva!: string;
  @ApiProperty() ultimo_viaje!: string;
  @ApiProperty({ type: [String] }) tours!: string[];
}

export class ClientesPaginaDto {
  @ApiProperty({ type: [ClienteDto] }) items!: ClienteDto[];
  @ApiProperty({ nullable: true, type: String }) siguiente_cursor!: string | null;
}

export class ConsentimientoEntradaDto {
  @ApiProperty() email!: string;
  @ApiProperty() acepta!: boolean;
}
export class ConsentimientoDto {
  @ApiProperty() acepta!: boolean;
}

export class AnonimizarEntradaDto {
  @ApiProperty() email!: string;
}
export class AnonimizarDto {
  @ApiProperty() reservaciones_anonimizadas!: number;
}
