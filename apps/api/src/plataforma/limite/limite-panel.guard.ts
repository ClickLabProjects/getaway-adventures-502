import { CanActivate, ExecutionContext, Inject, Injectable, Logger } from '@nestjs/common';
import { CONFIG, type Config } from '../config/config';
import { ErrorNegocio } from '../errores/error-negocio';

/**
 * Límite por usuario (sub) para las listas del panel. Ventana fija en memoria (una sola instancia; con varias
 * habría que compartir el contador). Va con `@UseGuards` DESPUÉS de la guarda global, que ya puso `req.usuario`.
 * Cada controlador que lo usa tiene su propio contador.
 */
@Injectable()
export class LimitePanelGuard implements CanActivate {
  private readonly logger = new Logger('LimitePanel');
  private readonly cubos = new Map<string, { n: number; hasta: number }>();

  constructor(@Inject(CONFIG) private readonly config: Config) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<{ usuario?: { sub: string } }>();
    const sub = req.usuario?.sub;
    if (!sub) return true; // sin usuario ya lo negó la guarda global
    const { max, ventanaMs } = this.config.limitePanel;
    const ahora = Date.now();
    if (this.cubos.size > 5000) for (const [k, v] of this.cubos) if (v.hasta <= ahora) this.cubos.delete(k);
    let c = this.cubos.get(sub);
    if (!c || c.hasta <= ahora) {
      c = { n: 0, hasta: ahora + ventanaMs };
      this.cubos.set(sub, c);
    }
    c.n += 1;
    if (c.n > max) {
      this.logger.warn('GA_DEMASIADAS_SOLICITUDES'); // sin el sub: es un identificador personal
      throw new ErrorNegocio('GA_DEMASIADAS_SOLICITUDES', 429, 'Demasiadas solicitudes. Intenta de nuevo en un momento.');
    }
    return true;
  }
}
