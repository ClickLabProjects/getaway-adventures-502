import type { INestApplication } from '@nestjs/common';
import { completarErrores } from './plataforma/errores/problema.openapi';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const PREFIJO_GLOBAL = 'api/v1';

export function crearDocumentoOpenapi(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Getaway Adventures 502 API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const documento = SwaggerModule.createDocument(app, config);
  completarErrores(documento as unknown as Parameters<typeof completarErrores>[0]);
  return documento;
}

/** Sirve el JSON en /api/v1/openapi.json, sin UI. */
export function servirOpenapi(app: INestApplication) {
  const documento = crearDocumentoOpenapi(app);
  SwaggerModule.setup('openapi', app, documento, {
    ui: false,
    useGlobalPrefix: true,
    jsonDocumentUrl: 'openapi.json',
    yamlDocumentUrl: 'openapi.yaml',
  });
  return documento;
}
