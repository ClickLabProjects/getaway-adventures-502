import { ApiProperty } from '@nestjs/swagger';
import { z } from 'zod';
import { normalizarCodigo, sinControlNiFormato, sinControlSalvoSalto } from '../reservas/reservas.dto';

export const ESTADOS_LISTA = ['pendiente', 'confirmada', 'pagada', 'cancelada', 'vencida'] as const;
export const ORIGENES_PANEL = ['whatsapp', 'instagram', 'oficina', 'telefono'] as const;
/** Lista D-56 de motivos de cancelación. */
export const MOTIVOS_CANCELACION = ['cliente_pidio', 'no_pago', 'clima_volcan', 'agencia_cancelo', 'duplicada', 'falsa', 'otro'] as const;
/** Motivos con reembolso sugerido del 100 %. */
export const MOTIVOS_REEMBOLSO_TOTAL: readonly string[] = ['clima_volcan', 'agencia_cancelo'];

const filtros = {
  estado: z.enum(ESTADOS_LISTA).optional(),
  tour_id: z.uuid().optional(),
  salida_id: z.uuid().optional(),
  desde: z.iso.date().optional(),
  hasta: z.iso.date().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  vista: z.enum(['por_confirmar', 'esperando_anticipo']).optional(),
};

export const listarEsquema = z
  .object({
    ...filtros,
    cursor: z.string().max(300).optional(),
    limite: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListarEntrada = z.infer<typeof listarEsquema>;

export const exportarEsquema = z.object(filtros).strict();
export type ExportarEntrada = z.infer<typeof exportarEsquema>;

export const idEsquema = z.uuid();

export const crearPanelEsquema = z
  .object({
    salida_id: z.uuid(),
    nombre: z.string().trim().min(2).max(120).refine(sinControlNiFormato, 'Caracteres no permitidos'),
    email: z.string().trim().max(254).pipe(z.email()).transform((s) => s.toLowerCase()),
    telefono: z.string().trim().min(8).max(20).regex(/^[0-9+().\-\s]+$/, 'Teléfono inválido'),
    personas: z.number().int().min(1).max(30),
    acompanantes: z.number().int().min(0).max(30).default(0),
    notas: z.string().max(1000).refine(sinControlSalvoSalto, 'Caracteres no permitidos').nullish().transform((s) => (s?.trim() ? s.trim() : null)),
    codigo_promo: z.string().max(60).nullish().transform((s) => (s && normalizarCodigo(s) ? normalizarCodigo(s) : null)),
    acepta_promos: z.boolean().default(false),
    necesita_factura: z.boolean().default(false),
    idioma: z.enum(['es', 'en']),
    origen: z.enum(ORIGENES_PANEL),
    estado: z.enum(['confirmada', 'pendiente']).default('confirmada'),
  })
  .strict()
  .refine((d) => d.acompanantes <= d.personas, { path: ['acompanantes'], message: 'No puede haber más acompañantes que conductores' });
export type CrearPanelEntrada = z.infer<typeof crearPanelEsquema>;

export const cancelarEsquema = z
  .object({
    motivo: z.enum(MOTIVOS_CANCELACION),
    nota: z.string().trim().max(500).refine(sinControlSalvoSalto, 'Caracteres no permitidos').nullish().transform((s) => (s ? s : null)),
  })
  .strict()
  .refine((d) => d.motivo !== 'otro' || d.nota !== null, { path: ['nota'], message: 'La nota es obligatoria con el motivo "otro"' });
export type CancelarEntrada = z.infer<typeof cancelarEsquema>;

export const reactivarEsquema = z.object({ estado: z.enum(['pendiente', 'confirmada']) }).strict();
export const cambiarSalidaEsquema = z.object({ salida_id: z.uuid() }).strict();
export const personasEsquema = z
  .object({
    personas: z.number().int().min(1).max(30),
    acompanantes: z.number().int().min(0).max(30).optional(),
  })
  .strict();
export type PersonasEntrada = z.infer<typeof personasEsquema>;

export const cortesiaEsquema = z
  .object({
    motivo: z.string().trim().min(3).max(500).refine(sinControlSalvoSalto, 'Caracteres no permitidos'),
    confirmar: z.literal(true),
  })
  .strict();
export type CortesiaEntrada = z.infer<typeof cortesiaEsquema>;

// ---- Cuerpos de entrada (reflejan los esquemas zod de arriba) -----------------------------------------------

export class CrearPanelEntradaDto {
  @ApiProperty({ format: 'uuid' }) salida_id!: string;
  @ApiProperty({ minLength: 2, maxLength: 120 }) nombre!: string;
  @ApiProperty({ format: 'email', maxLength: 254 }) email!: string;
  @ApiProperty({ minLength: 8, maxLength: 20, pattern: '^[0-9+().\\-\\s]+$' }) telefono!: string;
  @ApiProperty({ minimum: 1, maximum: 30 }) personas!: number;
  @ApiProperty({ required: false, default: 0, minimum: 0, maximum: 30, description: 'No puede superar a personas' }) acompanantes?: number;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 1000 }) notas?: string | null;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 60 }) codigo_promo?: string | null;
  @ApiProperty({ required: false, default: false }) acepta_promos?: boolean;
  @ApiProperty({ required: false, default: false }) necesita_factura?: boolean;
  @ApiProperty({ enum: ['es', 'en'] }) idioma!: 'es' | 'en';
  @ApiProperty({ enum: ORIGENES_PANEL }) origen!: string;
  @ApiProperty({ required: false, enum: ['confirmada', 'pendiente'], default: 'confirmada' }) estado?: 'confirmada' | 'pendiente';
}

export class CancelarEntradaDto {
  @ApiProperty({ enum: MOTIVOS_CANCELACION }) motivo!: string;
  @ApiProperty({ required: false, nullable: true, type: String, maxLength: 500, description: 'Obligatoria con el motivo "otro"' }) nota?: string | null;
}

export class ReactivarEntradaDto {
  @ApiProperty({ enum: ['pendiente', 'confirmada'] }) estado!: 'pendiente' | 'confirmada';
}

export class CambiarSalidaEntradaDto {
  @ApiProperty({ format: 'uuid' }) salida_id!: string;
}

export class PersonasEntradaDto {
  @ApiProperty({ minimum: 1, maximum: 30 }) personas!: number;
  @ApiProperty({ required: false, minimum: 0, maximum: 30 }) acompanantes?: number;
}

export class CortesiaEntradaDto {
  @ApiProperty({ minLength: 3, maxLength: 500 }) motivo!: string;
  @ApiProperty({ enum: [true], description: 'Debe ser true' }) confirmar!: true;
}

// ---- Respuestas ----------------------------------------------------------------------------------------------

export class SalidaRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: '2030-06-15' }) fecha!: string;
  @ApiProperty({ example: '06:00' }) hora!: string;
}

export class TourRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() nombre!: string;
}

export class CortesiaDto {
  @ApiProperty() motivo!: string;
  @ApiProperty({ nullable: true, type: String }) por!: string | null;
  @ApiProperty({ description: 'ISO 8601 (UTC)' }) en!: string;
}

export class SalidaViajerosDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: '2030-06-15' }) fecha!: string;
  @ApiProperty({ example: '06:00' }) hora!: string;
  @ApiProperty() cupo!: number;
  @ApiProperty() activo!: boolean;
}

export class TourViajerosDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty({ enum: ['personas', 'vehiculos'] }) unidad_cupo!: string;
}

export class ReservaListaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() codigo!: string;
  @ApiProperty({ enum: ESTADOS_LISTA, description: 'Una pendiente cuyo plazo ya pasó se muestra como vencida' }) estado!: string;
  @ApiProperty() origen!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty() email!: string;
  @ApiProperty() telefono!: string;
  @ApiProperty() personas!: number;
  @ApiProperty() acompanantes!: number;
  @ApiProperty() total_q!: number;
  @ApiProperty({ nullable: true, type: Number }) anticipo_q!: number | null;
  @ApiProperty() pagado_neto_q!: number;
  @ApiProperty() saldo_q!: number;
  @ApiProperty({ enum: ['sin_pago', 'parcial', 'pagado'] }) estado_pago!: string;
  @ApiProperty() anticipo_cubierto!: boolean;
  @ApiProperty({ description: 'ISO 8601 (UTC)' }) creado_en!: string;
  @ApiProperty({ nullable: true, type: String }) confirmada_en!: string | null;
  @ApiProperty({ nullable: true, type: String }) expira_at!: string | null;
  @ApiProperty({ type: SalidaRefDto }) salida!: SalidaRefDto;
  @ApiProperty({ type: TourRefDto }) tour!: TourRefDto;
}

export class PaginaReservasDto {
  @ApiProperty({ type: [ReservaListaDto] }) items!: ReservaListaDto[];
  @ApiProperty({ nullable: true, type: String }) siguiente_cursor!: string | null;
}

export class PagoPanelDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['pago', 'reembolso', 'anulacion'] }) tipo!: string;
  @ApiProperty({ nullable: true, type: String }) anula_pago_id!: string | null;
  @ApiProperty() metodo!: string;
  @ApiProperty() moneda!: string;
  @ApiProperty() monto!: number;
  @ApiProperty({ nullable: true, type: Number }) tipo_cambio!: number | null;
  @ApiProperty() monto_q!: number;
  @ApiProperty({ nullable: true, type: String }) referencia!: string | null;
  @ApiProperty({ example: '2030-06-15' }) recibido_el!: string;
  @ApiProperty({ nullable: true, type: String }) motivo!: string | null;
  @ApiProperty() registrado_por!: string;
  @ApiProperty() creado_en!: string;
}

export class HistorialPanelDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() actor!: string;
  @ApiProperty() accion!: string;
  @ApiProperty({ type: 'object', additionalProperties: true }) cambios!: Record<string, unknown>;
  @ApiProperty({ nullable: true, type: String }) motivo!: string | null;
  @ApiProperty() creado_en!: string;
}

export class ReservaDetalleDto extends ReservaListaDto {
  @ApiProperty({ enum: ['es', 'en'], nullable: true, type: String }) idioma!: string | null;
  @ApiProperty({ nullable: true, type: String }) notas!: string | null;
  @ApiProperty() necesita_factura!: boolean;
  @ApiProperty() subtotal_q!: number;
  @ApiProperty() descuento_q!: number;
  @ApiProperty() descuento_pct!: number;
  @ApiProperty() precio_unitario_q!: number;
  @ApiProperty({ nullable: true, type: Number }) precio_acompanante_q!: number | null;
  @ApiProperty({ nullable: true, type: Number }) pct_anticipo!: number | null;
  @ApiProperty() reembolsado_q!: number;
  @ApiProperty() excedente_q!: number;
  @ApiProperty({ nullable: true, type: String }) motivo_cancelacion!: string | null;
  @ApiProperty({ nullable: true, type: String }) nota_cancelacion!: string | null;
  @ApiProperty() cambios_fecha!: number;
  @ApiProperty({ nullable: true, type: CortesiaDto }) cortesia!: CortesiaDto | null;
  @ApiProperty({ type: [PagoPanelDto] }) pagos!: PagoPanelDto[];
  @ApiProperty({ type: [HistorialPanelDto] }) historial!: HistorialPanelDto[];
}

export class CancelacionDto extends ReservaDetalleDto {
  @ApiProperty({ nullable: true, type: Number, enum: [100], description: '100 solo con motivo clima_volcan o agencia_cancelo; si no, null' })
  reembolso_sugerido_pct!: number | null;
}

export class CambioSalidaDto extends ReservaDetalleDto {
  @ApiProperty({ description: 'Faltaban menos de 48 h para la salida original (el recargo se cobra fuera del sistema)' }) cambio_tardio!: boolean;
  @ApiProperty({ description: 'Cambios de fecha que ya tenía antes de este' }) cambios_previos!: number;
  @ApiProperty({ required: false, description: 'Precio propio de la salida destino, solo si difiere del precio de la reservación (que se mantiene)' }) precio_salida_destino_q?: number;
}

export class ViajeroDto {
  @ApiProperty({ format: 'uuid' }) reserva_id!: string;
  @ApiProperty() codigo!: string;
  @ApiProperty() estado!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty() telefono!: string;
  @ApiProperty() personas!: number;
  @ApiProperty() acompanantes!: number;
  @ApiProperty({ nullable: true, type: String }) notas!: string | null;
  @ApiProperty() saldo_q!: number;
  @ApiProperty({ enum: ['sin_pago', 'parcial', 'pagado'] }) estado_pago!: string;
}

export class ViajerosSalidaDto {
  @ApiProperty({ type: SalidaViajerosDto }) salida!: SalidaViajerosDto;
  @ApiProperty({ type: TourViajerosDto }) tour!: TourViajerosDto;
  @ApiProperty() ocupados!: number;
  @ApiProperty() disponibles!: number;
  @ApiProperty({ type: [ViajeroDto] }) viajeros!: ViajeroDto[];
}
