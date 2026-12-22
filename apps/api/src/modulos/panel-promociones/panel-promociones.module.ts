import { Module } from '@nestjs/common';
import { PanelPromocionesController } from './panel-promociones.controller';
import { PanelPromocionesRepo } from './panel-promociones.repo';
import { PanelPromocionesService } from './panel-promociones.service';

@Module({ controllers: [PanelPromocionesController], providers: [PanelPromocionesService, PanelPromocionesRepo] })
export class PanelPromocionesModule {}
