import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../plataforma/auth/decoradores';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import {
  ocupacionEsquema, PERIODOS, OcupacionSalidaDto, ventasEsquema, VentasDto, type OcupacionEntrada, type VentasEntrada,
} from './dashboard.dto';
import { DashboardRepo } from './dashboard.repo';

@ApiTags('panel-dashboard')
@ApiBearerAuth()
@Controller('panel/dashboard')
export class DashboardController {
  constructor(private readonly repo: DashboardRepo) {}

  @Get('ocupacion')
  @Roles('dueno', 'admin', 'personal')
  @ApiQuery({ name: 'dias', required: false, schema: { type: 'integer', minimum: 1, maximum: 60, default: 14 } })
  @ApiOkResponse({ type: [OcupacionSalidaDto] })
  ocupacion(@Query(new ZodPipe(ocupacionEsquema)) q: OcupacionEntrada): Promise<OcupacionSalidaDto[]> {
    return this.repo.ocupacion(q.dias);
  }

  @Get('ventas')
  @Roles('dueno', 'admin')
  @ApiQuery({ name: 'periodo', required: false, enum: PERIODOS })
  @ApiOkResponse({ type: VentasDto })
  ventas(@Query(new ZodPipe(ventasEsquema)) q: VentasEntrada): Promise<VentasDto> {
    return this.repo.ventas(q.periodo);
  }
}
