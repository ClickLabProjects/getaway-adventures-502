import { UseGuards } from '@nestjs/common';
import { LimitePanelGuard } from '../../plataforma/limite/limite-panel.guard';
import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiProduces, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { Actor, Roles } from '../../plataforma/auth/decoradores';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import { idempotencyKeyEsquema } from '../reservas/reservas.dto';
import {
  ESTADOS_LISTA, CambiarSalidaEntradaDto, CambioSalidaDto, CancelacionDto, CancelarEntradaDto, CortesiaEntradaDto, CrearPanelEntradaDto,
  PersonasEntradaDto, ReactivarEntradaDto, PaginaReservasDto, ReservaDetalleDto, ViajerosSalidaDto,
  cambiarSalidaEsquema, cancelarEsquema, cortesiaEsquema, crearPanelEsquema, exportarEsquema, idEsquema, listarEsquema,
  personasEsquema, reactivarEsquema,
  type CancelarEntrada, type CortesiaEntrada, type CrearPanelEntrada, type ExportarEntrada, type ListarEntrada,
  type PersonasEntrada,
} from './panel-reservas.dto';
import { PanelReservasService } from './panel-reservas.service';

const FILTROS = [
  ApiQuery({ name: 'estado', required: false, enum: ESTADOS_LISTA }),
  ApiQuery({ name: 'tour_id', required: false, schema: { type: 'string', format: 'uuid' } }),
  ApiQuery({ name: 'salida_id', required: false, schema: { type: 'string', format: 'uuid' } }),
  ApiQuery({ name: 'desde', required: false, schema: { type: 'string', format: 'date' } }),
  ApiQuery({ name: 'hasta', required: false, schema: { type: 'string', format: 'date' } }),
  ApiQuery({ name: 'q', required: false, schema: { type: 'string', minLength: 1, maxLength: 100 } }),
  ApiQuery({ name: 'vista', required: false, enum: ['por_confirmar', 'esperando_anticipo'] }),
];
const filtros = (): MethodDecorator => (t, k, d) => FILTROS.forEach((f) => f(t, k, d));

const PERSONAL = ['dueno', 'admin', 'personal'] as const;
const pId = () => new ZodPipe(idEsquema);

@ApiTags('panel-reservas')
@ApiBearerAuth()
@Controller('panel')
export class PanelReservasController {
  constructor(private readonly servicio: PanelReservasService) {}

  @Get('reservas')
  @Roles(...PERSONAL)
  @UseGuards(LimitePanelGuard)
  @filtros()
  @ApiQuery({ name: 'cursor', required: false, schema: { type: 'string', maxLength: 300 } })
  @ApiQuery({ name: 'limite', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } })
  @ApiResponse({ status: 429, description: 'GA_DEMASIADAS_SOLICITUDES' })
  @ApiOkResponse({ type: PaginaReservasDto })
  listar(@Actor() actor: string, @Query(new ZodPipe(listarEsquema)) q: ListarEntrada) {
    return this.servicio.listar(actor, q);
  }

  // Ruta estática: va antes de reservas/:id.
  @Get('reservas/export.csv')
  @Roles('dueno', 'admin')
  @filtros()
  @ApiProduces('text/csv')
  @ApiOkResponse({ description: 'CSV (UTF-8) de las reservas filtradas; las celdas que empiezan con = + - @ se neutralizan', content: { 'text/csv': { schema: { type: 'string' } } } })
  async exportar(@Actor() actor: string, @Query(new ZodPipe(exportarEsquema)) q: ExportarEntrada, @Res({ passthrough: true }) res: FastifyReply): Promise<string> {
    const cuerpo = await this.servicio.exportar(actor, q);
    void res.header('content-type', 'text/csv; charset=utf-8');
    void res.header('content-disposition', 'attachment; filename="reservas.csv"');
    return cuerpo;
  }

  @Get('reservas/:id')
  @Roles(...PERSONAL)
  @ApiOkResponse({ type: ReservaDetalleDto })
  @ApiResponse({ status: 404, description: 'GA_NO_ENCONTRADO' })
  detalle(@Actor() actor: string, @Param('id', pId()) id: string) {
    return this.servicio.detalle(actor, id);
  }

  @Get('salidas/:id/viajeros')
  @Roles(...PERSONAL)
  @ApiOkResponse({ type: ViajerosSalidaDto })
  viajeros(@Actor() actor: string, @Param('id', pId()) id: string) {
    return this.servicio.viajeros(actor, id);
  }

  @Post('reservas')
  @Roles(...PERSONAL)
  @HttpCode(201)
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'UUID v4 generado por el cliente' })
  @ApiBody({ type: CrearPanelEntradaDto, description: 'origen es obligatorio y no puede ser web' })
  @ApiCreatedResponse({ type: ReservaDetalleDto })
  @ApiOkResponse({ type: ReservaDetalleDto, description: 'Repetición idempotente: la misma reservación' })
  @ApiResponse({ status: 409, description: 'GA_CUPO_INSUFICIENTE | GA_SALIDA_CERRADA | GA_IDEMPOTENCIA_CONFLICTO' })
  async crear(
    @Actor() actor: string,
    @Body(new ZodPipe(crearPanelEsquema)) cuerpo: CrearPanelEntrada,
    @Headers('idempotency-key') clave: string | undefined,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<ReservaDetalleDto> {
    const k = idempotencyKeyEsquema.safeParse(clave);
    if (!k.success) throw new ErrorNegocio('GA_VALIDACION', 400, 'Falta la cabecera Idempotency-Key (UUID) o no es válida.');
    const r = await this.servicio.crear(actor, cuerpo, k.data);
    if (!r.creada) void res.status(200);
    return r.reserva;
  }

  @Post('reservas/:id/confirmar')
  @Roles(...PERSONAL)
  @HttpCode(200)
  @ApiOkResponse({ type: ReservaDetalleDto })
  @ApiResponse({ status: 409, description: 'GA_TRANSICION_INVALIDA | GA_CUPO_INSUFICIENTE' })
  confirmar(@Actor() actor: string, @Param('id', pId()) id: string) {
    return this.servicio.confirmar(actor, id);
  }

  @Post('reservas/:id/cancelar')
  @Roles(...PERSONAL)
  @HttpCode(200)
  @ApiBody({ type: CancelarEntradaDto })
  @ApiOkResponse({ type: CancelacionDto })
  cancelar(@Actor() actor: string, @Param('id', pId()) id: string, @Body(new ZodPipe(cancelarEsquema)) b: CancelarEntrada) {
    return this.servicio.cancelar(actor, id, b);
  }

  @Post('reservas/:id/reactivar')
  @Roles(...PERSONAL)
  @HttpCode(200)
  @ApiBody({ type: ReactivarEntradaDto })
  @ApiOkResponse({ type: ReservaDetalleDto })
  reactivar(@Actor() actor: string, @Param('id', pId()) id: string, @Body(new ZodPipe(reactivarEsquema)) b: { estado: 'pendiente' | 'confirmada' }) {
    return this.servicio.reactivar(actor, id, b.estado);
  }

  @Post('reservas/:id/cambiar-salida')
  @Roles(...PERSONAL)
  @HttpCode(200)
  @ApiBody({ type: CambiarSalidaEntradaDto })
  @ApiOkResponse({ type: CambioSalidaDto })
  cambiarSalida(@Actor() actor: string, @Param('id', pId()) id: string, @Body(new ZodPipe(cambiarSalidaEsquema)) b: { salida_id: string }) {
    return this.servicio.cambiarSalida(actor, id, b.salida_id);
  }

  @Post('reservas/:id/personas')
  @Roles(...PERSONAL)
  @HttpCode(200)
  @ApiBody({ type: PersonasEntradaDto })
  @ApiOkResponse({ type: ReservaDetalleDto })
  personas(@Actor() actor: string, @Param('id', pId()) id: string, @Body(new ZodPipe(personasEsquema)) b: PersonasEntrada) {
    return this.servicio.cambiarPersonas(actor, id, b);
  }

  @Post('reservas/:id/cortesia')
  @Roles('dueno')
  @HttpCode(200)
  @ApiBody({ type: CortesiaEntradaDto })
  @ApiOkResponse({ type: ReservaDetalleDto })
  cortesia(@Actor() actor: string, @Param('id', pId()) id: string, @Body(new ZodPipe(cortesiaEsquema)) b: CortesiaEntrada) {
    return this.servicio.cortesia(actor, id, b);
  }
}
