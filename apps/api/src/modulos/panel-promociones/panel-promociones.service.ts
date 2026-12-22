import { Injectable } from '@nestjs/common';
import { DbService } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import type { CrearPromo, EditarPromo, PromoPanelDto } from './panel-promociones.dto';
import { PanelPromocionesRepo } from './panel-promociones.repo';

/** El tope de descuento (GA005) lo traduce el traductor único; aquí solo las restricciones de forma. */
function traducirRestriccion(e: unknown): never {
  const code = (e as { code?: string } | null)?.code;
  if (code === '23505') throw new ErrorNegocio('GA_DUPLICADO', 409, 'Ya existe una promoción con ese código.');
  if (code === '23514' || code === '23503') {
    throw new ErrorNegocio('GA_VALIDACION', 422, 'Los datos no cumplen las reglas de la promoción (alcance, fechas o tour).');
  }
  throw e;
}

@Injectable()
export class PanelPromocionesService {
  constructor(private readonly db: DbService, private readonly repo: PanelPromocionesRepo) {}

  listar(): Promise<PromoPanelDto[]> {
    return this.repo.listar();
  }

  async detalle(id: string): Promise<PromoPanelDto> {
    const p = await this.repo.porId(id);
    if (!p) throw new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'No se encontró la promoción.');
    return p;
  }

  async crear(actor: string, c: CrearPromo): Promise<PromoPanelDto> {
    try {
      return await this.db.enTransaccion(actor, async (tx) => (await this.repo.porId(await this.repo.crear(tx, c), tx))!);
    } catch (e) {
      return traducirRestriccion(e);
    }
  }

  async editar(actor: string, id: string, c: EditarPromo): Promise<PromoPanelDto> {
    try {
      return await this.db.enTransaccion(actor, async (tx) => {
        if (!(await this.repo.editar(tx, id, c))) throw new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'No se encontró la promoción.');
        return (await this.repo.porId(id, tx))!;
      });
    } catch (e) {
      return traducirRestriccion(e);
    }
  }
}
