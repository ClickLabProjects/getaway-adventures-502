import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Actor, Roles } from '../../plataforma/auth/decoradores';
import { ZodPipe } from '../../plataforma/validacion/zod.pipe';
import { SubidaDto, SubidaEntradaDto, subidaEsquema, type Subida } from './imagenes.dto';
import { ImagenesService } from './imagenes.service';

@ApiTags('imagenes')
@ApiBearerAuth()
@Controller('panel/imagenes')
export class ImagenesController {
  constructor(private readonly servicio: ImagenesService) {}

  @Post('subida')
  @Roles('dueno', 'admin')
  @HttpCode(200)
  @ApiBody({ type: SubidaEntradaDto })
  @ApiOkResponse({ type: SubidaDto })
  @ApiResponse({ status: 503, description: 'GA_SERVICIO_NO_DISPONIBLE (subida de imágenes sin configurar)' })
  subida(@Actor() actor: string, @Body(new ZodPipe(subidaEsquema)) e: Subida): Promise<SubidaDto> {
    return this.servicio.subida(actor, e);
  }
}
