import { Body, Controller, Get, Headers, HttpCode, Param, Post, Res } from '@nestjs/common';
import { ApiBody, ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { Actor, Roles } from '../../plataforma/auth/decoradores';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import {
  AnularPagoEntradaDto,
  anularPagoEsquema,
  idEsquema,
  PagoConSaldoDto,
  PagosReservaDto,
  ReembolsoEntradaDto,
  reembolsoEsquema,
  RegistrarPagoEntradaDto,
  registrarPagoEsquema,
  type AnularPagoEntrada,
  type ReembolsoEntrada,
  type RegistrarPagoEntrada,
} from './pagos.dto';
import { PagosService } from './pagos.service';
import { idempotencyKeyEsquema } from '../reservas/reservas.dto';

const id = new ZodPipe(idEsquema);

@ApiTags('panel-pagos')
@Controller('panel')
export class PagosController {
  constructor(private readonly servicio: PagosService) {}

  @Post('reservas/:id/pagos')
  @Roles('dueno', 'admin', 'personal')
  @HttpCode(201)
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'UUID v4 generado por el cliente' })
  @ApiBody({ type: RegistrarPagoEntradaDto })
  @ApiCreatedResponse({ type: PagoConSaldoDto })
  @ApiOkResponse({ type: PagoConSaldoDto, description: 'Repetición idempotente: el mismo pago' })
  @ApiResponse({ status: 409, description: 'GA_IDEMPOTENCIA_CONFLICTO | GA_TRANSICION_INVALIDA' })
  @ApiResponse({ status: 422, description: 'GA_EXCEDENTE_SIN_CONFIRMAR' })
  async registrar(
    @Actor() actor: string,
    @Param('id', id) reservaId: string,
    @Body(new ZodPipe(registrarPagoEsquema)) cuerpo: RegistrarPagoEntrada,
    @Headers('idempotency-key') clave: string | undefined,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<PagoConSaldoDto> {
    const k = idempotencyKeyEsquema.safeParse(clave);
    if (!k.success) {
      throw new ErrorNegocio('GA_VALIDACION', 400, 'Falta la cabecera Idempotency-Key (UUID) o no es válida.');
    }
    void res.header('cache-control', 'no-store');
    const r = await this.servicio.registrar(actor, reservaId, cuerpo, k.data);
    if (!r.creado) void res.status(200);
    return r.resultado;
  }

  @Post('pagos/:id/anular')
  @Roles('dueno', 'admin')
  @HttpCode(201)
  @ApiBody({ type: AnularPagoEntradaDto })
  @ApiCreatedResponse({ type: PagoConSaldoDto })
  @ApiResponse({ status: 409, description: 'GA_PAGO_YA_ANULADO' })
  @ApiResponse({ status: 422, description: 'GA_REEMBOLSO_EXCEDE' })
  anular(
    @Actor() actor: string,
    @Param('id', id) pagoId: string,
    @Body(new ZodPipe(anularPagoEsquema)) cuerpo: AnularPagoEntrada,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<PagoConSaldoDto> {
    void res.header('cache-control', 'no-store');
    return this.servicio.anular(actor, pagoId, cuerpo);
  }

  @Post('reservas/:id/reembolsos')
  @Roles('dueno', 'admin')
  @HttpCode(201)
  @ApiBody({ type: ReembolsoEntradaDto })
  @ApiCreatedResponse({ type: PagoConSaldoDto })
  @ApiResponse({ status: 422, description: 'GA_REEMBOLSO_EXCEDE' })
  reembolsar(
    @Actor() actor: string,
    @Param('id', id) reservaId: string,
    @Body(new ZodPipe(reembolsoEsquema)) cuerpo: ReembolsoEntrada,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<PagoConSaldoDto> {
    void res.header('cache-control', 'no-store');
    return this.servicio.reembolsar(actor, reservaId, cuerpo);
  }

  @Get('reservas/:id/pagos')
  @Roles('dueno', 'admin', 'personal')
  @ApiOkResponse({ type: PagosReservaDto })
  listar(
    @Actor() actor: string,
    @Param('id', id) reservaId: string,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<PagosReservaDto> {
    void res.header('cache-control', 'no-store');
    return this.servicio.listar(actor, reservaId);
  }
}
