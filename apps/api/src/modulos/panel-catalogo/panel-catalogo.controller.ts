import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Actor, Roles } from '../../plataforma/auth/decoradores';
import type { PeticionAutenticada } from '../../plataforma/auth/guarda-auth';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import {
  crearTourEsquema, editarSalidaEsquema, editarTourEsquema, generarSalidasEsquema, idEsquema, rangoEsquema,
  type CrearTour, type EditarSalida, type EditarTour, type GenerarSalidas, type GeneracionDto, type Rango,
  type SalidaPanelDto, type TourPanelDto,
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
  listar(): Promise<TourPanelDto[]> {
    return this.servicio.listar();
  }

  @Get('tours/:id')
  @Roles('dueno', 'admin', 'personal')
  detalle(@Param('id', id) tourId: string): Promise<TourPanelDto> {
    return this.servicio.detalle(tourId);
  }

  @Post('tours')
  @Roles('dueno', 'admin')
  crear(@Actor() actor: string, @Body(new ZodPipe(crearTourEsquema)) c: CrearTour): Promise<TourPanelDto> {
    return this.servicio.crear(actor, c);
  }

  @Patch('tours/:id')
  @Roles('dueno', 'admin')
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
  salidas(@Param('id', id) tourId: string, @Query(new ZodPipe(rangoEsquema)) r: Rango): Promise<SalidaPanelDto[]> {
    return this.servicio.salidas(tourId, r);
  }

  @Post('tours/:id/salidas/generar')
  @HttpCode(200)
  @Roles('dueno', 'admin', 'personal')
  generar(
    @Actor() actor: string,
    @Param('id', id) tourId: string,
    @Body(new ZodPipe(generarSalidasEsquema)) c: GenerarSalidas,
  ): Promise<GeneracionDto> {
    return this.servicio.generar(actor, tourId, c);
  }

  @Patch('salidas/:id')
  @Roles('dueno', 'admin', 'personal')
  editarSalida(
    @Actor() actor: string,
    @Req() req: PeticionAutenticada,
    @Param('id', id) salidaId: string,
    @Body(new ZodPipe(editarSalidaEsquema)) c: EditarSalida,
  ): Promise<SalidaPanelDto> {
    return this.servicio.editarSalida(actor, req.usuario!.rol, salidaId, c);
  }
}
