import { Module } from '@nestjs/common';
import { ReservasModule } from '../reservas/reservas.module';
import { PanelReservasController } from './panel-reservas.controller';
import { PanelReservasRepo } from './panel-reservas.repo';
import { PanelReservasService } from './panel-reservas.service';

@Module({
  imports: [ReservasModule],
  controllers: [PanelReservasController],
  providers: [PanelReservasService, PanelReservasRepo],
})
export class PanelReservasModule {}
