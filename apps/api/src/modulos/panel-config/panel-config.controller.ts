import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Actor, Roles } from '../../plataforma/auth/decoradores';
import { DbService } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import {
  ConfiguracionCambioDto, ConfiguracionDto, desactivarParamsEsquema, UsuarioPanelDto,
} from './panel-config.dto';
import { PanelConfigRepo } from './panel-config.repo';

@ApiTags('panel-config')
@ApiBearerAuth()
@Controller('panel')
export class PanelConfigController {
  constructor(private readonly repo: PanelConfigRepo, private readonly db: DbService) {}

  @Get('configuracion')
  @Roles('dueno', 'admin')
  @ApiOkResponse({ type: [ConfiguracionDto] })
  configuracion(): Promise<ConfiguracionDto[]> {
    return this.repo.configuracion();
  }

  @Get('configuracion/historial')
  @Roles('dueno', 'admin')
  @ApiOkResponse({ type: [ConfiguracionCambioDto] })
  historial(): Promise<ConfiguracionCambioDto[]> {
    return this.repo.historial();
  }

  @Get('usuarios')
  @Roles('dueno')
  @ApiOkResponse({ type: [UsuarioPanelDto] })
  usuarios(): Promise<UsuarioPanelDto[]> {
    return this.repo.usuarios();
  }

  @Post('usuarios/:sub/desactivar')
  @Roles('dueno')
  @HttpCode(200)
  @ApiParam({ name: 'sub', description: 'Identificador (sub de Cognito) del usuario' })
  @ApiOkResponse({ type: UsuarioPanelDto })
  @ApiResponse({ status: 409, description: 'GA_ULTIMO_DUENO' })
  async desactivar(
    @Actor() actor: string,
    @Param(new ZodPipe(desactivarParamsEsquema)) p: { sub: string },
  ): Promise<UsuarioPanelDto> {
    const u = await this.db.enTransaccion(actor, (tx) => this.repo.desactivar(tx, p.sub));
    if (!u) throw new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'Usuario no encontrado.');
    return u;
  }
}
