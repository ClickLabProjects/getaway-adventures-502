import { celdaCsv } from '../../plataforma/csv';
import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DbService, type Tx } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { anticipoDe, cotizar } from '../reservas/cotizador';
import { NucleoReserva } from '../reservas/nucleo-reserva';
import {
  MOTIVOS_REEMBOLSO_TOTAL,
  type CambioSalidaDto, type CancelacionDto, type CancelarEntrada, type CortesiaEntrada, type CrearPanelEntrada,
  type ExportarEntrada, type ListarEntrada, type PaginaReservasDto, type PersonasEntrada, type ReservaDetalleDto,
  type ViajerosSalidaDto,
} from './panel-reservas.dto';
import { PanelReservasRepo, aListaDto, type FilaLista, type ReservaBloqueada } from './panel-reservas.repo';

const INTENTOS = 3;
export const TOPE_EXPORTACION = 10_000;

interface ErrorPg { code?: string; constraint?: string }
const errPg = (e: unknown) => (e ?? {}) as ErrorPg;
const esReintentable = (e: unknown) => {
  const x = errPg(e);
  return x.code === '40P01' || x.code === '40001' || (x.code === '23505' && x.constraint === 'reservaciones_codigo_key');
};
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

const noEncontrada = () => new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'La reservación no existe.');
const transicionInvalida = (detalle: string) => new ErrorNegocio('GA_TRANSICION_INVALIDA', 409, detalle);

/** Hash estable del cuerpo ya validado (para detectar el reuso de una Idempotency-Key con otra solicitud). */
export function hashCuerpoPanel(e: CrearPanelEntrada): string {
  const canonico = JSON.stringify(Object.entries(e).sort(([a], [b]) => (a < b ? -1 : 1)));
  return createHash('sha256').update(canonico).digest('hex');
}

function codificarCursor(k: string, id: string): string {
  return Buffer.from(JSON.stringify({ k, id })).toString('base64url');
}
function decodificarCursor(c: string): { k: string; id: string } {
  try {
    const o = JSON.parse(Buffer.from(c, 'base64url').toString('utf8')) as { k?: unknown; id?: unknown };
    if (typeof o.k === 'string' && typeof o.id === 'string'
      && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(o.k)
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o.id)) return { k: o.k, id: o.id };
  } catch { /* cursor ilegible */ }
  throw new ErrorNegocio('GA_VALIDACION', 400, 'Datos inválidos en: cursor');
}

@Injectable()
export class PanelReservasService {
  constructor(
    private readonly db: DbService,
    private readonly repo: PanelReservasRepo,
    private readonly nucleo: NucleoReserva,
  ) {}

  async listar(actor: string, q: ListarEntrada): Promise<PaginaReservasDto> {
    const { cursor, limite, ...filtros } = q;
    const cur = cursor ? decodificarCursor(cursor) : null;
    return this.db.enTransaccion(actor, async (tx) => {
      const { filas, hayMas } = await this.repo.listar(tx, filtros, limite, cur);
      const ultima = filas[filas.length - 1];
      return {
        items: filas.map(aListaDto),
        siguiente_cursor: hayMas && ultima ? codificarCursor(ultima.clave, ultima.id) : null,
      };
    });
  }

  async detalle(actor: string, id: string): Promise<ReservaDetalleDto> {
    return this.db.enTransaccion(actor, (tx) => this.detalleEn(tx, id));
  }

  private async detalleEn(tx: Tx, id: string): Promise<ReservaDetalleDto> {
    const d = await this.repo.detalle(tx, id);
    if (!d) throw noEncontrada();
    return d;
  }

  async viajeros(actor: string, salidaId: string): Promise<ViajerosSalidaDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      const v = await this.repo.viajeros(tx, salidaId);
      if (!v) throw new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'La salida no existe.');
      return v;
    });
  }

  async crear(actor: string, e: CrearPanelEntrada, clave: string): Promise<{ reserva: ReservaDetalleDto; creada: boolean }> {
    const clientRef = `panel:${clave}`;
    const hash = hashCuerpoPanel(e);
    const repetir = async (): Promise<{ reserva: ReservaDetalleDto; creada: boolean } | null> => {
      const previa = await this.db.enTransaccion(actor, async (tx) => {
        const p = await this.repo.idPorClientRef(tx, clientRef);
        if (!p) return null;
        if (p.cuerpo_hash !== hash) {
          throw new ErrorNegocio('GA_IDEMPOTENCIA_CONFLICTO', 409, 'La clave de idempotencia ya se usó con otra solicitud.');
        }
        return this.detalleEn(tx, p.id);
      });
      return previa ? { reserva: previa, creada: false } : null;
    };

    const previa = await repetir();
    if (previa) return previa;

    const { origen, estado, ...datos } = e;
    try {
      for (let intento = 1; ; intento++) {
        try {
          const reserva = await this.db.enTransaccion(actor, async (tx) => {
            // Personal del panel: puede reservar aunque la salida ya haya cerrado en línea.
            await sql`select set_config('ga.permitir_fuera_de_plazo', 'on', true)`.execute(tx);
            const r = await this.nucleo.crear(tx, datos, { origen, estado, topesWeb: false, clientRef, cuerpoHash: hash });
            return this.detalleEn(tx, r.id);
          });
          return { reserva, creada: true };
        } catch (err) {
          if (intento < INTENTOS && esReintentable(err)) {
            await pausa(20 * intento + Math.floor(Math.random() * 30));
            continue;
          }
          throw err;
        }
      }
    } catch (err) {
      const x = errPg(err);
      if (x.code === '23505' && x.constraint === 'reservaciones_client_ref_key') {
        const ganadora = await repetir(); // dos peticiones simultáneas con la misma clave
        if (ganadora) return ganadora;
      }
      throw err; // los errores SQL de negocio los traduce el filtro global
    }
  }

  private async bloquear(tx: Tx, id: string): Promise<ReservaBloqueada> {
    const r = await this.repo.bloquear(tx, id);
    if (!r) throw noEncontrada();
    return r;
  }

  async confirmar(actor: string, id: string): Promise<ReservaDetalleDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      const r = await this.bloquear(tx, id);
      if (r.estado !== 'pendiente' && r.estado !== 'vencida') {
        throw transicionInvalida('Solo se puede confirmar una reservación pendiente o vencida.');
      }
      await this.repo.cambiarEstado(tx, id, 'confirmada'); // el trigger revalida el cupo
      return this.detalleEn(tx, id);
    });
  }

  async cancelar(actor: string, id: string, e: CancelarEntrada): Promise<CancelacionDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      const r = await this.bloquear(tx, id);
      if (r.estado === 'cancelada') throw transicionInvalida('La reservación ya está cancelada.');
      await this.repo.cancelar(tx, id, e.motivo, e.nota);
      return {
        ...(await this.detalleEn(tx, id)),
        reembolso_sugerido_pct: MOTIVOS_REEMBOLSO_TOTAL.includes(e.motivo) ? 100 : null,
      };
    });
  }

  async reactivar(actor: string, id: string, estado: 'pendiente' | 'confirmada'): Promise<ReservaDetalleDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      const r = await this.bloquear(tx, id);
      if (r.estado !== 'cancelada' && r.estado !== 'vencida') {
        throw transicionInvalida('Solo se puede reactivar una reservación cancelada o vencida.');
      }
      await this.repo.cambiarEstado(tx, id, estado); // el trigger revalida el cupo
      return this.detalleEn(tx, id);
    });
  }

  async cambiarSalida(actor: string, id: string, salidaId: string): Promise<CambioSalidaDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      const r = await this.bloquear(tx, id);
      if (r.estado === 'cancelada' || r.estado === 'vencida') {
        throw transicionInvalida('No se puede cambiar la salida de una reservación cancelada o vencida.');
      }
      if (r.salida_id === salidaId) throw new ErrorNegocio('GA_VALIDACION', 400, 'La reservación ya está en esa salida.');
      const destino = await this.repo.salidaDestino(tx, salidaId);
      if (!destino) throw new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'La salida de destino no existe.');
      if (destino.tour_id !== r.tour_id) {
        throw new ErrorNegocio('GA_VALIDACION', 422, 'La salida de destino debe ser del mismo tour.');
      }
      await this.repo.cambiarSalida(tx, id, salidaId); // precio y descuento no cambian
      const detalle = await this.detalleEn(tx, id);
      // Decisión de la agencia (4.2): al cambiar de salida el precio de la reservación se MANTIENE. Si la salida
      // destino tiene un precio propio distinto, se informa en `precio_salida_destino_q` (solo informativo).
      const precioDestino = destino.precio_q === null ? null : Number(destino.precio_q);
      const distinto = precioDestino !== null && precioDestino !== Number(r.precio_unitario_q);
      return {
        ...detalle, cambio_tardio: r.cambio_tardio, cambios_previos: r.cambios_fecha,
        ...(distinto ? { precio_salida_destino_q: precioDestino } : {}),
      };
    });
  }

  async cambiarPersonas(actor: string, id: string, e: PersonasEntrada): Promise<ReservaDetalleDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      const r = await this.bloquear(tx, id);
      if (!['pendiente', 'confirmada', 'pagada'].includes(r.estado)) {
        throw transicionInvalida('Solo se puede cambiar las personas de una reservación activa.');
      }
      if (r.cortesia_en) throw transicionInvalida('Una cortesía no se puede modificar.');
      const acompanantes = e.acompanantes ?? r.acompanantes;
      if (acompanantes > e.personas) {
        throw new ErrorNegocio('GA_VALIDACION', 400, 'Datos inválidos en: acompanantes');
      }
      // Precios y % guardados en la reservación; si nunca tuvo tarifa de acompañante se usa la vigente del tour.
      const precioAcomp = r.precio_acompanante_q ?? r.tour_precio_acompanante_q;
      if (acompanantes > 0 && precioAcomp === null) {
        throw new ErrorNegocio('GA_ACOMPANANTES_NO_ADMITIDOS', 422, 'Este tour no admite acompañantes.', { campo: 'acompanantes' });
      }
      const c = cotizar({
        precioTour: r.precio_unitario_q, precioSalida: null, personas: e.personas, acompanantes,
        precioAcompanante: precioAcomp, descuentoPct: r.descuento_pct,
      });
      await this.repo.cambiarPersonas(tx, id, {
        personas: e.personas, acompanantes,
        precioAcompananteQ: acompanantes > 0 ? c.precioAcompananteQ : (r.precio_acompanante_q === null ? null : Number(r.precio_acompanante_q)),
        subtotalQ: c.subtotalQ, descuentoQ: c.descuentoQ, totalQ: c.totalQ,
        anticipoQ: r.pct_anticipo === null ? null : anticipoDe(c.totalQ, Number(r.pct_anticipo)),
      });
      return this.detalleEn(tx, id);
    });
  }

  async cortesia(actor: string, id: string, e: CortesiaEntrada): Promise<ReservaDetalleDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      const r = await this.bloquear(tx, id);
      if (r.cortesia_en) throw transicionInvalida('La reservación ya es una cortesía.');
      if (!['pendiente', 'vencida', 'confirmada'].includes(r.estado)) {
        throw transicionInvalida('Solo se puede dar de cortesía una reservación pendiente, vencida o confirmada.');
      }
      if (Number(r.pagado_neto_q) > 0) {
        throw transicionInvalida('La reservación ya tiene pagos registrados; anúlalos o reembólsalos primero.');
      }
      // Pendiente o vencida pasa por confirmada; la base la deja en pagada (total Q0). El trigger exige un dueño activo.
      await this.repo.cortesia(tx, id, e.motivo, 'confirmada');
      return this.detalleEn(tx, id);
    });
  }

  /** CSV de reservas (admin). Deja una fila en auditoría con los filtros (sin datos personales). */
  async exportar(actor: string, f: ExportarEntrada): Promise<string> {
    return this.db.enTransaccion(actor, async (tx) => {
      const filas = await this.repo.paraExportar(tx, f, TOPE_EXPORTACION);
      if (filas.length > TOPE_EXPORTACION) {
        throw new ErrorNegocio('GA_VALIDACION', 422, `Hay más de ${TOPE_EXPORTACION} filas; acota los filtros.`);
      }
      const { q, ...resto } = f;
      await this.repo.auditar(tx, 'reservaciones', 'exportar', actor, {
        filtros: { ...resto, con_busqueda: q !== undefined }, // el texto buscado puede ser un dato personal
        filas: filas.length,
      });
      return csv(filas);
    });
  }
}

const ENCABEZADO = [
  'codigo', 'estado', 'origen', 'fecha_viaje', 'hora', 'tour', 'nombre', 'email', 'telefono', 'personas', 'acompanantes',
  'total_q', 'pagado_neto_q', 'saldo_q', 'estado_pago', 'creado_en',
];

function csv(filas: FilaLista[]): string {
  const lineas = [ENCABEZADO.join(',')];
  for (const f of filas) {
    lineas.push([
      f.codigo, f.estado, f.origen, f.fecha, f.hora, f.tour_nombre, f.nombre, f.email, f.telefono, f.personas,
      f.acompanantes, f.total_q, f.pagado_neto_q, f.saldo_q, f.estado_pago, f.creado_en.toISOString(),
    ].map(celdaCsv).join(','));
  }
  return `\uFEFF${lineas.join('\r\n')}\r\n`;
}
