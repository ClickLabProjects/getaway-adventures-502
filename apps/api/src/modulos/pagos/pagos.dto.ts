import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';

const dosDecimales = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const cuatroDecimales = (n: number) => Math.abs(n * 10000 - Math.round(n * 10000)) < 1e-6;
const montoEsquema = z.number().positive().max(9_999_999.99).refine(dosDecimales, 'Máximo 2 decimales');
const sinControl = (s: string) => !/[\p{Cc}\p{Cf}]/u.test(s);

/** `desconocido` solo lo escribe la migración de respaldo: la API no lo acepta. */
const METODOS_PAGO = ['efectivo_q', 'efectivo_usd', 'transferencia', 'deposito', 'tarjeta_oficina', 'enlace_pago'] as const;
/** Un reembolso se entrega en quetzales: sin efectivo_usd. */
const METODOS_REEMBOLSO = ['efectivo_q', 'transferencia', 'deposito', 'tarjeta_oficina', 'enlace_pago'] as const;

const texto = (max: number) => z.string().trim().min(1).max(max).refine(sinControl, 'Caracteres no permitidos');

/** Cuerpo de POST /panel/reservas/:id/pagos. `monto_q` no se acepta: lo calcula la base. */
export const registrarPagoEsquema = z
  .object({
    metodo: z.enum(METODOS_PAGO),
    moneda: z.enum(['GTQ', 'USD']),
    monto: montoEsquema,
    tipo_cambio: z.number().positive().max(999_999).refine(cuatroDecimales, 'Máximo 4 decimales').optional(),
    referencia: texto(100).optional(),
    recibido_el: z.iso.date(),
    confirmar_excedente: z.boolean().optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.metodo === 'efectivo_usd' && d.moneda !== 'USD') ctx.addIssue({ code: 'custom', path: ['moneda'], message: 'efectivo_usd va en USD' });
    if (d.metodo === 'efectivo_q' && d.moneda !== 'GTQ') ctx.addIssue({ code: 'custom', path: ['moneda'], message: 'efectivo_q va en GTQ' });
    if (d.moneda === 'USD' && d.tipo_cambio === undefined) ctx.addIssue({ code: 'custom', path: ['tipo_cambio'], message: 'Requerido en USD' });
    if (d.moneda === 'GTQ' && d.tipo_cambio !== undefined) ctx.addIssue({ code: 'custom', path: ['tipo_cambio'], message: 'No aplica en GTQ' });
  });
export type RegistrarPagoEntrada = z.infer<typeof registrarPagoEsquema>;

export const anularPagoEsquema = z.object({ motivo: texto(500) }).strict();
export type AnularPagoEntrada = z.infer<typeof anularPagoEsquema>;

export const reembolsoEsquema = z
  .object({ monto_q: montoEsquema, metodo: z.enum(METODOS_REEMBOLSO), motivo: texto(500) })
  .strict();
export type ReembolsoEntrada = z.infer<typeof reembolsoEsquema>;

export const idEsquema = z.uuid();

export class RegistrarPagoEntradaDto {
  @ApiProperty({ enum: METODOS_PAGO }) metodo!: string;
  @ApiProperty({ enum: ['GTQ', 'USD'] }) moneda!: string;
  @ApiProperty() monto!: number;
  @ApiProperty({ required: false, description: 'Obligatorio en USD' }) tipo_cambio?: number;
  @ApiProperty({ required: false }) referencia?: string;
  @ApiProperty({ format: 'date', description: 'Entre hoy y 30 días atrás (hora de Guatemala)' }) recibido_el!: string;
  @ApiProperty({ required: false }) confirmar_excedente?: boolean;
}
export class AnularPagoEntradaDto {
  @ApiProperty() motivo!: string;
}
export class ReembolsoEntradaDto {
  @ApiProperty() monto_q!: number;
  @ApiProperty({ enum: METODOS_REEMBOLSO }) metodo!: string;
  @ApiProperty() motivo!: string;
}

export class PagoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) reservacion_id!: string;
  @ApiProperty({ enum: ['pago', 'reembolso', 'anulacion'] }) tipo!: string;
  @ApiProperty({ format: 'uuid', nullable: true, type: String }) anula_pago_id!: string | null;
  @ApiProperty() metodo!: string;
  @ApiProperty() moneda!: string;
  @ApiProperty() monto!: number;
  @ApiProperty({ nullable: true, type: Number }) tipo_cambio!: number | null;
  @ApiProperty() monto_q!: number;
  @ApiProperty({ nullable: true, type: String }) referencia!: string | null;
  @ApiProperty({ format: 'date' }) recibido_el!: string;
  @ApiProperty({ nullable: true, type: String }) motivo!: string | null;
  @ApiProperty() registrado_por!: string;
  @ApiProperty({ format: 'date-time' }) creado_en!: string;
}

export class SaldoDto {
  @ApiProperty() estado_reserva!: string;
  @ApiProperty() total_q!: number;
  @ApiProperty() pagado_neto_q!: number;
  @ApiProperty() reembolsado_q!: number;
  @ApiProperty() saldo_q!: number;
  @ApiProperty() excedente_q!: number;
  @ApiProperty({ enum: ['sin_pago', 'parcial', 'pagado'] }) estado_pago!: string;
  @ApiProperty() anticipo_cubierto!: boolean;
}

export class PagoConSaldoDto {
  @ApiProperty({ type: PagoDto }) pago!: PagoDto;
  @ApiProperty({ type: SaldoDto }) saldo!: SaldoDto;
}

export class PagosReservaDto {
  @ApiProperty({ type: [PagoDto] }) pagos!: PagoDto[];
  @ApiProperty({ type: SaldoDto }) saldo!: SaldoDto;
}
