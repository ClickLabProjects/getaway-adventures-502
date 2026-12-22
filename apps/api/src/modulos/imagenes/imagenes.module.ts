import { Module } from '@nestjs/common';
import { ImagenesController } from './imagenes.controller';
import { ImagenesService } from './imagenes.service';
import { PRESIGNADOR_S3, PresignadorAws } from './presignador';

@Module({
  controllers: [ImagenesController],
  providers: [ImagenesService, { provide: PRESIGNADOR_S3, useFactory: () => new PresignadorAws() }],
})
export class ImagenesModule {}
