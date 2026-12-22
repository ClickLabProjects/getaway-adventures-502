import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Actor, Roles } from '../../plataforma/auth/decoradores';
import type { PeticionAutenticada } from '../../plataforma/auth/guarda-auth';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import {
  crearTourEsquema, editarSalidaEsquema, editarTourEsquema, generarSalidasEsquema, idEsquema, rangoEsquema,
  CrearTourEntradaDto, EditarSalidaEntradaDto, EditarTourEntradaDto, GeneracionDto, GenerarSalidasEntradaDto,
  SalidaPanelDto, TourPanelDto,
  type CrearTour, type EditarSalida, type EditarTour, type GenerarSalidas, type Rango,
} from './panel-catalogo.dto';
import { PanelCatalogoService } from './panel-catalogo.service';

const id = new ZodPipe(idEsquema);
const VERSION = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$/;

/** If-Match = `actualizado_en` tal como lo devuelve la API (con o sin comillas). */
function version(h: string | undefined): string {
  const v = h?.trim().replace(/^W\//, '').replace(/^"|"$/g, '');
  if (!v) throw new ErrorNegocio('GA_PRECONDICION_REQUERIDA', 428, 'Falta el header If-Match con actualizado_en.');
  if (!VERSION.test(v)) throw new ErrorNegocio('GA_PETICION_INVALIDA', 400, 'El header If-Match no es válido.');
  return v;
}

@ApiTags('panel-catalogo')
@ApiBearerAuth()
@Controller('panel')
export class PanelCatalogoController {
  constructor(private readonly servicio: PanelCatalogoService) {}

  @Get('tours')
  @Roles('dueno', 'admin', 'personal')
  @ApiOkResponse({ type: [TourPanelDto] })
  listar(): Promise<TourPanelDto[]> {
    return this.servicio.listar();
  }

  @Get('tours/:id')
  @Roles('dueno', 'admin', 'personal')
  @ApiOkResponse({ type: TourPanelDto })
  detalle(@Param('id', id) tourId: string): Promise<TourPanelDto> {
    return this.servicio.detalle(tourId);
  }

  @Post('tours')
  @Roles('dueno', 'admin')
  @ApiBody({ type: CrearTourEntradaDto })
  @ApiCreatedResponse({ type: TourPanelDto })
  @ApiResponse({ status: 409, description: 'GA_DUPLICADO (slug repetido)' })
  crear(@Actor() actor: string, @Body(new ZodPipe(crearTourEsquema)) c: CrearTour): Promise<TourPanelDto> {
    return this.servicio.crear(actor, c);
  }

  @Patch('tours/:id')
  @Roles('dueno', 'admin')
  @ApiHeader({ name: 'If-Match', required: true, description: 'actualizado_en del tour tal como lo devolvió la API (con o sin comillas)' })
  @ApiBody({ type: EditarTourEntradaDto })
  @ApiOkResponse({ type: TourPanelDto })
  @ApiResponse({ status: 409, description: 'GA_CONFLICTO_VERSION' })
  editar(
    @Actor() actor: string,
    @Param('id', id) tourId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body(new ZodPipe(editarTourEsquema)) c: EditarTour,
  ): Promise<TourPanelDto> {
    return this.servicio.editar(actor, tourId, version(ifMatch), c);
  }

  @Get('tours/:id/salidas')
  @Roles('dueno', 'admin', 'personal')
  @ApiQuery({ name: 'desde', required: false, schema: { type: 'string', format: 'date' } })
  @ApiQuery({ name: 'hasta', required: false, schema: { type: 'string', format: 'date' } })
  @ApiOkResponse({ type: [SalidaPanelDto] })
  salidas(@Param('id', id) tourId: string, @Query(new ZodPipe(rangoEsquema)) r: Rango): Promise<SalidaPanelDto[]> {
    return this.servicio.salidas(tourId, r);
  }

  @Post('tours/:id/salidas/generar')
  @HttpCode(200)
  @Roles('dueno', 'admin', 'personal')
  @ApiBody({ type: GenerarSalidasEntradaDto })
  @ApiOkResponse({ type: GeneracionDto })
  generar(
    @Actor() actor: string,
    @Param('id', id) tourId: string,
    @Body(new ZodPipe(generarSalidasEsquema)) c: GenerarSalidas,
  ): Promise<GeneracionDto> {
    return this.servicio.generar(actor, tourId, c);
  }

  @Patch('salidas/:id')
  @Roles('dueno', 'admin', 'personal')
  @ApiBody({ type: EditarSalidaEntradaDto })
  @ApiOkResponse({ type: SalidaPanelDto })
  @ApiResponse({ status: 409, description: 'GA_CUPO_MENOR_A_OCUPADO | GA_SALIDA_PASADA' })
  editarSalida(
    @Actor() actor: string,
    @Req() req: PeticionAutenticada,
    @Param('id', id) salidaId: string,
    @Body(new ZodPipe(editarSalidaEsquema)) c: EditarSalida,
  ): Promise<SalidaPanelDto> {
    return this.servicio.editarSalida(actor, req.usuario!.rol, salidaId, c);
  }
}
