import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { CONFIG, type Config } from '../../plataforma/config/config';
import type { OrigenReservacion } from '../../plataforma/db/tipos';
import type { Tx } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { PromocionesRepo } from '../promociones/promociones.repo';
import { normalizarEmail, normalizarTelefono } from './contacto';
import { anticipoDe, cotizar } from './cotizador';
import { ReservasRepo, type ReservaFila } from './reservas.repo';

/** Datos de una reservación ya validados (los comparten la web y el panel). */
export interface EntradaNucleo {
  salida_id: string;
  nombre: string;
  email: string;
  telefono: string;
  personas: number;
  acompanantes: number;
  notas: string | null;
  codigo_promo: string | null;
  acepta_promos: boolean;
  necesita_factura: boolean;
  idioma: 'es' | 'en';
}

export interface OpcionesNucleo {
  origen: OrigenReservacion;
  /** Solo la reserva en línea: aplica el tope web de personas, el límite por contacto y el 60 % retenido. */
  topesWeb: boolean;
  /** Estado con el que nace (el panel puede crearla ya confirmada). */
  estado?: 'pendiente' | 'confirmada';
  clientRef: string;
  cuerpoHash: string;
}

/**
 * Núcleo de creación de una reservación dentro de una transacción ya abierta: bloquea la salida, valida,
 * cotiza, calcula el anticipo e inserta. Cupo, salida activa y plazo los valida el trigger de la base.
 */
@Injectable()
export class NucleoReserva {
  private readonly logger = new Logger('Reservas');

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly repo: ReservasRepo,
    private readonly promos: PromocionesRepo,
  ) {}

  async crear(tx: Tx, e: EntradaNucleo, o: OpcionesNucleo): Promise<{ id: string; fila: ReservaFila }> {
    const salida = await this.repo.bloquearSalida(tx, e.salida_id);
    if (!salida) throw new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'La salida seleccionada no existe.');
    if (!salida.activo || !salida.tour_activo) {
      throw new ErrorNegocio('GA_SALIDA_CERRADA', 409, 'La salida seleccionada no está disponible.');
    }

    if (o.topesWeb) {
      const maxPersonas = salida.max_personas_web ?? (await this.repo.configInt(tx, 'max_personas_reserva_web'));
      if (e.personas > maxPersonas) {
        throw new ErrorNegocio('GA_LIMITE_PERSONAS', 422, `Máximo ${maxPersonas} personas por reservación en línea.`, {
          max_personas: maxPersonas,
        });
      }

      // Con la salida bloqueada, los conteos no pueden cambiar bajo nuestros pies.
      const maxPendientes = await this.repo.configInt(tx, 'max_pendientes_por_contacto');
      const pendientes = await this.repo.pendientesDelContacto(
        tx, salida.id, normalizarEmail(e.email), normalizarTelefono(e.telefono),
      );
      if (pendientes >= maxPendientes) {
        this.logger.warn(`GA_LIMITE_CONTACTO salida_id=${salida.id} pendientes=${pendientes} max=${maxPendientes}`);
        throw new ErrorNegocio('GA_LIMITE_CONTACTO', 422, 'Ya tienes reservaciones pendientes para esta salida.');
      }

      // Tope de cupo que pueden retener las pendientes (sin pagar) de la web.
      const pct = await this.repo.configInt(tx, 'pct_max_cupo_pendiente_web');
      const retenidas = await this.repo.personasPendientes(tx, salida.id);
      if ((retenidas + e.personas) * 100 > salida.cupo * pct) {
        this.logger.warn(`GA_CUPO_RETENIDO salida_id=${salida.id} pendientes=${retenidas} nuevas=${e.personas} cupo=${salida.cupo} pct=${pct}`);
        throw new ErrorNegocio(
          'GA_CUPO_RETENIDO', 409,
          'Esta salida tiene muchos lugares pendientes de pago. Intenta más tarde o contáctanos.',
        );
      }
    }

    if (e.acompanantes > 0 && salida.precio_acompanante_q === null) {
      throw new ErrorNegocio('GA_ACOMPANANTES_NO_ADMITIDOS', 422, 'Este tour no admite acompañantes.', { campo: 'acompanantes' });
    }

    let promoId: string | null = null;
    let descuentoPct: number | null = null;
    if (e.codigo_promo) {
      const p = await this.promos.validar(e.codigo_promo, salida.tour_slug, tx);
      if (!p) throw new ErrorNegocio('GA_PROMO_INVALIDA', 422, 'El código de promoción no es válido para este tour.');
      promoId = p.id;
      // Defensa en profundidad: nunca más que el tope vigente aunque la promo guardada lo supere.
      const tope = await this.repo.configInt(tx, 'pct_max_descuento_codigo');
      descuentoPct = Math.min(Number(p.descuento_pct), tope);
    }

    const c = cotizar({
      precioTour: salida.precio_tour,
      precioSalida: salida.precio_salida,
      personas: e.personas,
      acompanantes: e.acompanantes,
      precioAcompanante: salida.precio_acompanante_q,
      descuentoPct,
    });

    // Anticipo efectivo: el del tour o el global; se copia a la reservación (centavos enteros, mitades hacia arriba).
    const pctAnticipo = salida.pct_anticipo !== null
      ? Number(salida.pct_anticipo)
      : await this.repo.configInt(tx, 'pct_anticipo_defecto');
    const anticipoQ = anticipoDe(c.totalQ, pctAnticipo);

    let codigo: string;
    do {
      codigo = `GA-${randomBytes(3).toString('hex').toUpperCase()}`;
    } while (await this.repo.codigoExiste(tx, codigo));

    const id = await this.repo.insertar(tx, {
      codigo,
      salidaId: salida.id,
      nombre: e.nombre,
      email: e.email,
      telefono: e.telefono,
      personas: e.personas,
      acompanantes: e.acompanantes,
      idioma: e.idioma,
      precioUnitarioQ: c.precioUnitarioQ,
      precioAcompananteQ: c.precioAcompananteQ,
      descuentoPct: descuentoPct ?? 0,
      notas: e.notas,
      subtotalQ: c.subtotalQ,
      descuentoQ: c.descuentoQ,
      totalQ: c.totalQ,
      promoId,
      aceptaPromos: e.acepta_promos,
      necesitaFactura: e.necesita_factura,
      pctAnticipo,
      anticipoQ,
      clientRef: o.clientRef,
      cuerpoHash: o.cuerpoHash,
      origen: o.origen,
      ...(o.estado ? { estado: o.estado } : {}),
    });
    if (e.acepta_promos) {
      await this.repo.insertarConsentimiento(tx, e.email, id, this.config.versionAviso, o.topesWeb ? 'reserva' : 'panel');
    }
    return { id, fila: await this.repo.porId(tx, id) };
  }
}
