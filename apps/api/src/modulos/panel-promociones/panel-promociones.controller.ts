import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Actor, Roles } from '../../plataforma/auth/decoradores';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import {
  crearPromoEsquema, editarPromoEsquema, idPromoEsquema,
  type CrearPromo, type EditarPromo, type PromoPanelDto,
} from './panel-promociones.dto';
import { PanelPromocionesService } from './panel-promociones.service';

const id = new ZodPipe(idPromoEsquema);

@ApiTags('panel-promociones')
@ApiBearerAuth()
@Controller('panel/promociones')
export class PanelPromocionesController {
  constructor(private readonly servicio: PanelPromocionesService) {}

  @Get()
  @Roles('dueno', 'admin', 'personal')
  listar(): Promise<PromoPanelDto[]> {
    return this.servicio.listar();
  }

  @Get(':id')
  @Roles('dueno', 'admin', 'personal')
  detalle(@Param('id', id) promoId: string): Promise<PromoPanelDto> {
    return this.servicio.detalle(promoId);
  }

  @Post()
  @Roles('dueno', 'admin')
  crear(@Actor() actor: string, @Body(new ZodPipe(crearPromoEsquema)) c: CrearPromo): Promise<PromoPanelDto> {
    return this.servicio.crear(actor, c);
  }

  @Patch(':id')
  @Roles('dueno', 'admin')
  editar(
    @Actor() actor: string,
    @Param('id', id) promoId: string,
    @Body(new ZodPipe(editarPromoEsquema)) c: EditarPromo,
  ): Promise<PromoPanelDto> {
    return this.servicio.editar(actor, promoId, c);
  }
}
