import fastifyCors from '@fastify/cors';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Config } from '../config/config';

/**
 * Registra CORS solo si hay orígenes configurados (CORS_ORIGENES). Sin orígenes no se registra nada: el diseño
 * final es mismo dominio detrás de CloudFront. Orígenes exactos, sin credenciales (cookies). Llamar ANTES de `app.init()`.
 */
export async function registrarCors(app: NestFastifyApplication, origenes: Config['corsOrigenes']): Promise<void> {
  if (origenes.length === 0) return;
  await app.register(fastifyCors, {
    origin: origenes,
    methods: ['GET', 'POST', 'PATCH'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'If-Match'],
    exposedHeaders: ['ETag', 'Retry-After', 'Content-Disposition'],
    credentials: false,
    maxAge: 600,
  });
}
