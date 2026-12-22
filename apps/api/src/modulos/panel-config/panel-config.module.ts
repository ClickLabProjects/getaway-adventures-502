import { Module } from '@nestjs/common';
import { PanelConfigController } from './panel-config.controller';
import { PanelConfigRepo } from './panel-config.repo';

@Module({ controllers: [PanelConfigController], providers: [PanelConfigRepo] })
export class PanelConfigModule {}
