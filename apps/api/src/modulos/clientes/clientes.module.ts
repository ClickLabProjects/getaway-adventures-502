import { Module } from '@nestjs/common';
import { ClientesController } from './clientes.controller';
import { ClientesRepo } from './clientes.repo';
import { ClientesService } from './clientes.service';

@Module({ controllers: [ClientesController], providers: [ClientesService, ClientesRepo] })
export class ClientesModule {}
