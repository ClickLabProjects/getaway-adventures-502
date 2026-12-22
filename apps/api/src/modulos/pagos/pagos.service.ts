import { Injectable } from '@nestjs/common';
import { DbService, type Tx } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import type { PagoConSaldoDto, PagoDto, PagosReservaDto } from './pagos.dto';
import type { AnularPagoEntrada, ReembolsoEntrada, RegistrarPagoEntrada } from './pagos.dto';
import { PagosRepo } from './pagos.repo';

const noEncontrada = () => new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'La reservación no existe.');

/** Campos del cuerpo que identifican una solicitud: una repetición con la misma clave debe traerlos iguales. */
function mismoPago(p: PagoDto, reservaId: string, e: RegistrarPagoEntrada): boolean {
  return (
    p.tipo === 'pago' &&
    p.reservacion_id === reservaId &&
    p.metodo === e.metodo &&
    p.moneda === e.moneda &&
    p.monto === e.monto &&
    p.tipo_cambio === (e.tipo_cambio ?? null) &&
    p.referencia === (e.referencia ?? null) &&
    p.recibido_el === e.recibido_el
  );
}

@Injectable()
export class PagosService {
  constructor(
    private readonly db: DbService,
    private readonly repo: PagosRepo,
  ) {}

  async registrar(actor: string, reservaId: string, e: RegistrarPagoEntrada, clave: string): Promise<{ resultado: PagoConSaldoDto; creado: boolean }> {
    const clientRef = `panel:${clave}`; // mismo formato que en reservas
    try {
      return await this.db.enTransaccion(actor, async (tx) => {
        const previo = await this.repo.pagoPorClientRef(tx, clientRef);
        if (previo) return this.repetir(tx, previo, reservaId, e);
        if (!(await this.repo.existeReserva(tx, reservaId))) throw noEncontrada();
        if (e.confirmar_excedente === true) await this.repo.permitirExcedente(tx);
        const pago = await this.repo.insertar(tx, {
          reservacionId: reservaId,
          tipo: 'pago',
          metodo: e.metodo,
          moneda: e.moneda,
          monto: e.monto,
          tipoCambio: e.tipo_cambio ?? null,
          montoQ: e.monto, // provisional: la base lo recalcula (USD = monto x tipo de cambio)
          referencia: e.referencia ?? null,
          recibidoEl: e.recibido_el,
          clientRef,
        });
        return { resultado: { pago, saldo: await this.repo.saldo(tx, reservaId) }, creado: true };
      });
    } catch (err) {
      if (esChoqueClientRef(err)) {
        // Carrera entre dos peticiones con la misma clave: la otra ya confirmó; se devuelve su pago.
        return this.db.enTransaccion(actor, async (tx) => {
          const previo = await this.repo.pagoPorClientRef(tx, clientRef);
          if (!previo) throw err;
          return this.repetir(tx, previo, reservaId, e);
        });
      }
      throw traducirRestriccion(err);
    }
  }

  private async repetir(tx: Tx, previo: PagoDto, reservaId: string, e: RegistrarPagoEntrada) {
    if (!mismoPago(previo, reservaId, e)) {
      throw new ErrorNegocio('GA_IDEMPOTENCIA_CONFLICTO', 409, 'La clave de idempotencia ya se usó con otra solicitud.');
    }
    return { resultado: { pago: previo, saldo: await this.repo.saldo(tx, reservaId) }, creado: false };
  }

  async anular(actor: string, pagoId: string, e: AnularPagoEntrada): Promise<PagoConSaldoDto> {
    try {
      return await this.db.enTransaccion(actor, async (tx) => {
        const orig = await this.repo.pagoPorId(tx, pagoId);
        if (!orig) throw new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'El pago no existe.');
        if (orig.tipo !== 'pago') {
          throw new ErrorNegocio('GA_TRANSICION_INVALIDA', 409, 'Solo se pueden anular pagos.');
        }
        // La base copia del original reservación, método y montos; aquí van solo para cumplir las restricciones.
        const pago = await this.repo.insertar(tx, {
          reservacionId: orig.reservacion_id,
          tipo: 'anulacion',
          anulaPagoId: orig.id,
          metodo: orig.metodo,
          moneda: orig.moneda,
          monto: orig.monto,
          tipoCambio: orig.tipo_cambio,
          montoQ: orig.monto_q,
          motivo: e.motivo,
        });
        return { pago, saldo: await this.repo.saldo(tx, orig.reservacion_id) };
      });
    } catch (err) {
      throw traducirRestriccion(err);
    }
  }

  async reembolsar(actor: string, reservaId: string, e: ReembolsoEntrada): Promise<PagoConSaldoDto> {
    try {
      return await this.db.enTransaccion(actor, async (tx) => {
        if (!(await this.repo.existeReserva(tx, reservaId))) throw noEncontrada();
        const pago = await this.repo.insertar(tx, {
          reservacionId: reservaId,
          tipo: 'reembolso',
          metodo: e.metodo,
          moneda: 'GTQ',
          monto: e.monto_q,
          montoQ: e.monto_q,
          motivo: e.motivo,
        });
        return { pago, saldo: await this.repo.saldo(tx, reservaId) };
      });
    } catch (err) {
      throw traducirRestriccion(err);
    }
  }

  listar(actor: string, reservaId: string): Promise<PagosReservaDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      if (!(await this.repo.existeReserva(tx, reservaId))) throw noEncontrada();
      return { pagos: await this.repo.listar(tx, reservaId), saldo: await this.repo.saldo(tx, reservaId) };
    });
  }
}

const esChoqueClientRef = (e: unknown) => {
  const x = e as { code?: string; constraint?: string };
  return x?.code === '23505' && x.constraint === 'pagos_client_ref_key';
};

/** Check de la base sin código GA (fecha de recepción fuera de rango, tipo de cambio fuera de rango): 422. */
function traducirRestriccion(err: unknown): unknown {
  const x = err as { code?: string };
  if (x?.code === '23514') {
    return new ErrorNegocio('GA_VALIDACION', 422, 'La fecha de recepción o el tipo de cambio están fuera del rango permitido.');
  }
  return err;
}
