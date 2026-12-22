import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';

export const ocupacionEsquema = z.object({ dias: z.coerce.number().int().min(1).max(60).default(14) }).strict();
export type OcupacionEntrada = z.infer<typeof ocupacionEsquema>;

export const PERIODOS = ['30d', '90d', '12m', 'todo'] as const;
export const ventasEsquema = z.object({ periodo: z.enum(PERIODOS).default('30d') }).strict();
export type VentasEntrada = z.infer<typeof ventasEsquema>;

export class OcupacionSalidaDto {
  @ApiProperty({ format: 'uuid' }) salida_id!: string;
  @ApiProperty() fecha!: string;
  @ApiProperty({ nullable: true, type: String }) hora!: string | null;
  @ApiProperty() tour_id!: string;
  @ApiProperty() tour!: string;
  @ApiProperty({ enum: ['personas', 'vehiculos'] }) unidad_cupo!: string;
  @ApiProperty() cupo!: number;
  @ApiProperty() ocupados!: number;
  @ApiProperty({ description: 'Porcentaje 0 a 100 (un decimal); puede pasar de 100 si hay sobreventa' }) porcentaje!: number;
}

export class VentasDto {
  @ApiProperty({ enum: PERIODOS }) periodo!: string;
  @ApiProperty() ventas_n!: number;
  @ApiProperty() ventas_q!: number;
  @ApiProperty({ description: 'Pagos menos anulaciones y reembolsos, sin método desconocido' }) cobrado_neto_q!: number;
  @ApiProperty({ description: 'Saldo de reservas confirmadas en salidas futuras' }) por_cobrar_q!: number;
  @ApiProperty({ description: 'Anticipo aún no cubierto en reservas confirmadas de salidas futuras' }) anticipos_por_cobrar_q!: number;
  @ApiProperty() cortesias_n!: number;
  @ApiProperty({ nullable: true, type: Number, description: 'Canceladas / (confirmadas + pagadas + canceladas), en %' })
  tasa_cancelacion_pct!: number | null;
}
