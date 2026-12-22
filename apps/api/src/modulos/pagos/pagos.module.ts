import { Module } from '@nestjs/common';
import { PagosController } from './pagos.controller';
import { PagosRepo } from './pagos.repo';
import { PagosService } from './pagos.service';

@Module({ controllers: [PagosController], providers: [PagosService, PagosRepo] })
export class PagosModule {}
