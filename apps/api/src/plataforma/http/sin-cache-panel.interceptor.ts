import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Observable } from 'rxjs';

/** Toda respuesta bajo /api/v1/panel/ lleva `cache-control: no-store` (datos personales y de dinero). */
@Injectable()
export class SinCachePanelInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() === 'http') {
      const http = ctx.switchToHttp();
      const ruta = http.getRequest<FastifyRequest>().url.split('?')[0] ?? '';
      // Se pone antes del manejador: también queda en las respuestas de error.
      if (/^\/api\/v1\/panel(\/|$)/.test(ruta)) void http.getResponse<FastifyReply>().header('cache-control', 'no-store');
    }
    return next.handle();
  }
}
