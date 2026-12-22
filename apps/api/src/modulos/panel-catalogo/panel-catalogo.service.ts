import { Injectable } from '@nestjs/common';
import type { Rol } from '../../plataforma/auth/decoradores';
import { DbService } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import type {
  CrearTour, EditarSalida, EditarTour, GenerarSalidas, GeneracionDto, Rango, SalidaPanelDto, TourPanelDto,
} from './panel-catalogo.dto';
import { PanelCatalogoRepo } from './panel-catalogo.repo';

const DIA_MS = 86_400_000;
const dias = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DIA_MS);
const sumar = (f: string, n: number) => new Date(Date.parse(`${f}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
const noEncontrado = () => new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'No se encontró el recurso.');
const invalido = (d: string) => new ErrorNegocio('GA_VALIDACION', 400, d);

/** Violaciones de unicidad / check / FK de la base -> errores de negocio sin filtrar el mensaje de Postgres. */
function traducirRestriccion(e: unknown): never {
  const code = (e as { code?: string } | null)?.code;
  if (code === '23505') throw new ErrorNegocio('GA_DUPLICADO', 409, 'Ya existe un registro con ese valor único (slug u horario).');
  if (code === '23514' || code === '23503' || code === '22007' || code === '22008') {
    throw invalido('Los datos no cumplen las reglas del catálogo.');
  }
  throw e;
}

@Injectable()
export class PanelCatalogoService {
  constructor(private readonly db: DbService, private readonly repo: PanelCatalogoRepo) {}

  listar(): Promise<TourPanelDto[]> {
    return this.repo.listar();
  }

  async detalle(id: string): Promise<TourPanelDto> {
    return (await this.repo.porId(id)) ?? Promise.reject(noEncontrado());
  }

  async crear(actor: string, c: CrearTour): Promise<TourPanelDto> {
    try {
      return await this.db.enTransaccion(actor, async (tx) => {
        const id = await this.repo.crear(tx, c);
        return (await this.repo.porId(id, tx))!;
      });
    } catch (e) {
      return traducirRestriccion(e);
    }
  }

  async editar(actor: string, id: string, version: string, c: EditarTour): Promise<TourPanelDto> {
    try {
      return await this.db.enTransaccion(actor, async (tx) => {
        if (!(await this.repo.editar(tx, id, version, c))) {
          if (!(await this.repo.existe(tx, id))) throw noEncontrado();
          throw new ErrorNegocio('GA_CONFLICTO_VERSION', 409, 'El registro cambió; recarga e intenta de nuevo.');
        }
        return (await this.repo.porId(id, tx))!;
      });
    } catch (e) {
      return traducirRestriccion(e);
    }
  }

  async salidas(tourId: string, r: Rango): Promise<SalidaPanelDto[]> {
    if (!(await this.repo.porId(tourId))) throw noEncontrado();
    const desde = r.desde ?? (await this.repo.hoy());
    const hasta = r.hasta ?? sumar(desde, 90);
    if (hasta < desde || dias(desde, hasta) > 365) throw invalido('Rango de fechas inválido (máximo 366 días).');
    return this.repo.salidas(tourId, desde, hasta);
  }

  async generar(actor: string, tourId: string, c: GenerarSalidas): Promise<GeneracionDto> {
    if (c.hasta < c.desde || dias(c.desde, c.hasta) > 365) throw invalido('Rango de fechas inválido (máximo 366 días).');
    if (c.desde < (await this.repo.hoy())) {
      throw new ErrorNegocio('GA_VALIDACION', 422, 'La fecha inicial no puede ser anterior a hoy.');
    }
    try {
      return await this.db.enTransaccion(actor, async (tx) => {
        const t = await this.repo.tourParaGenerar(tx, tourId);
        if (!t) throw noEncontrado();
        const dsem = c.dias_semana ?? t.dias_semana?.map(Number);
        const horas = c.horas ?? t.horas_salida ?? (t.hora_salida ? [t.hora_salida] : undefined);
        const cupo = c.cupo ?? t.cupo_defecto;
        if (!dsem?.length || !horas?.length || !cupo) {
          throw invalido('Faltan días, horas o cupo (el tour no tiene valores por defecto).');
        }
        return this.repo.generar(tx, tourId, c.desde, c.hasta, [...new Set(dsem)], [...new Set(horas)], cupo);
      });
    } catch (e) {
      return traducirRestriccion(e);
    }
  }

  async editarSalida(actor: string, rol: Rol, id: string, c: EditarSalida): Promise<SalidaPanelDto> {
    if (c.precio_q !== undefined && rol !== 'dueno' && rol !== 'admin') {
      throw new ErrorNegocio('GA_SIN_PERMISO', 403, 'No tienes permiso para cambiar el precio.');
    }
    try {
      return await this.db.enTransaccion(actor, async (tx) => {
        if (!(await this.repo.editarSalida(tx, id, c))) throw noEncontrado();
        return (await this.repo.salidaPorId(tx, id))!;
      });
    } catch (e) {
      return traducirRestriccion(e);
    }
  }
}
