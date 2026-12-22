import { Module } from '@nestjs/common';
import { PanelCatalogoController } from './panel-catalogo.controller';
import { PanelCatalogoRepo } from './panel-catalogo.repo';
import { PanelCatalogoService } from './panel-catalogo.service';

@Module({ controllers: [PanelCatalogoController], providers: [PanelCatalogoService, PanelCatalogoRepo] })
export class PanelCatalogoModule {}
