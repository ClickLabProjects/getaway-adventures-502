import { Body, Controller, Get, HttpCode, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiProduces, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { LimitePanelGuard } from '../../plataforma/limite/limite-panel.guard';
import { Actor, Roles } from '../../plataforma/auth/decoradores';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import {
  anonimizarEsquema, AnonimizarDto, AnonimizarEntradaDto, ClientesPaginaDto, consentimientoEsquema, ConsentimientoDto,
  ConsentimientoEntradaDto, listarClientesEsquema, SEGMENTOS, type AnonimizarEntrada, type ConsentimientoEntrada,
  type ListarClientesEntrada,
} from './clientes.dto';
import { ClientesService } from './clientes.service';

@ApiTags('panel-clientes')
@ApiBearerAuth()
@Controller('panel/clientes')
export class ClientesController {
  constructor(private readonly servicio: ClientesService) {}

  @Get()
  @Roles('dueno', 'admin', 'personal')
  @UseGuards(LimitePanelGuard)
  @ApiQuery({ name: 'segmento', required: false, enum: SEGMENTOS })
  @ApiQuery({ name: 'acepta', required: false, enum: ['true', 'false'] })
  @ApiQuery({ name: 'q', required: false, schema: { type: 'string', minLength: 1, maxLength: 100 } })
  @ApiQuery({ name: 'cursor', required: false, schema: { type: 'string', minLength: 1, maxLength: 300 } })
  @ApiQuery({ name: 'limite', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } })
  @ApiResponse({ status: 429, description: 'GA_DEMASIADAS_SOLICITUDES' })
  @ApiOkResponse({ type: ClientesPaginaDto })
  listar(@Query(new ZodPipe(listarClientesEsquema)) q: ListarClientesEntrada): Promise<ClientesPaginaDto> {
    return this.servicio.listar(q);
  }

  @Post('consentimiento')
  @Roles('dueno', 'admin', 'personal')
  @HttpCode(200)
  @ApiBody({ type: ConsentimientoEntradaDto })
  @ApiOkResponse({ type: ConsentimientoDto })
  consentimiento(
    @Actor() actor: string,
    @Body(new ZodPipe(consentimientoEsquema)) c: ConsentimientoEntrada,
  ): Promise<ConsentimientoDto> {
    return this.servicio.consentimiento(actor, c.email, c.acepta);
  }

  @Post('anonimizar')
  @Roles('dueno')
  @HttpCode(200)
  @ApiBody({ type: AnonimizarEntradaDto })
  @ApiOkResponse({ type: AnonimizarDto })
  @ApiResponse({ status: 409, description: 'GA_RESERVA_FUTURA_ACTIVA' })
  anonimizar(@Actor() actor: string, @Body(new ZodPipe(anonimizarEsquema)) c: AnonimizarEntrada): Promise<AnonimizarDto> {
    return this.servicio.anonimizar(actor, c.email);
  }

  @Get('export.csv')
  @Roles('dueno', 'admin')
  @ApiProduces('text/csv')
  @ApiOkResponse({ description: 'CSV de clientes', content: { 'text/csv': { schema: { type: 'string' } } } })
  async exportar(@Actor() actor: string, @Res({ passthrough: true }) res: FastifyReply): Promise<string> {
    const csv = await this.servicio.exportarCsv(actor);
    void res.header('content-type', 'text/csv; charset=utf-8');
    void res.header('content-disposition', 'attachment; filename="clientes.csv"');
    return csv;
  }
}
