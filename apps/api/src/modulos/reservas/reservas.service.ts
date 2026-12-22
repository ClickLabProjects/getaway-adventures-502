import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ACTOR_WEB, DbService, type Tx } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { CaptchaNoDisponible, VERIFICADOR_CAPTCHA, type VerificadorCaptcha } from './captcha';
import { NucleoReserva } from './nucleo-reserva';
import type { CrearReservaEntrada, ReservaDto } from './reservas.dto';
import { aDto, ReservasRepo, type ReservaFila } from './reservas.repo';

const INTENTOS = 3;

interface ErrorPg {
  code?: string;
  constraint?: string;
  detail?: string;
}
const errPg = (e: unknown) => (e ?? {}) as ErrorPg;
const esReintentable = (e: unknown) => {
  const x = errPg(e);
  return x.code === '40P01' || x.code === '40001' || (x.code === '23505' && x.constraint === 'reservaciones_codigo_key');
};
/** Hash estable del cuerpo ya normalizado, sin el token del captcha. */
export function hashCuerpo(e: CrearReservaEntrada): string {
  const { turnstile_token: _omitido, ...resto } = e;
  // acompanantes entra al hash solo si es > 0: así las repeticiones de reservas anteriores (sin el campo) siguen siendo válidas.
  const canonico = JSON.stringify(Object.entries(resto).filter(([k, v]) => k !== 'acompanantes' || v !== 0).sort(([a], [b]) => (a < b ? -1 : 1)));
  return createHash('sha256').update(canonico).digest('hex');
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface ResultadoReserva {
  reserva: ReservaDto;
  /** true si se creó ahora (201); false si era una repetición idempotente (200). */
  creada: boolean;
}

@Injectable()
export class ReservasService {
  private readonly logger = new Logger('Reservas');

  constructor(
    private readonly db: DbService,
    private readonly repo: ReservasRepo,
    private readonly nucleo: NucleoReserva,
    @Inject(VERIFICADOR_CAPTCHA) private readonly captcha: VerificadorCaptcha,
  ) {}

  async crear(e: CrearReservaEntrada, clientRef: string, ip: string | undefined): Promise<ResultadoReserva> {
    // 1. Repetición: misma reservación, sin volver a validar captcha ni crear otra.
    const previa = await this.repo.porClientRef(clientRef);
    if (previa) return this.repeticion(previa, e);

    // 2. Captcha.
    let ok: boolean;
    try {
      ok = await this.captcha.verificar(e.turnstile_token, ip, clientRef);
    } catch (err) {
      if (err instanceof CaptchaNoDisponible) {
        throw new ErrorNegocio('GA_SERVICIO_NO_DISPONIBLE', 503, 'No se pudo verificar el captcha. Intenta de nuevo.');
      }
      throw err;
    }
    if (!ok) {
      // Si otra petición con la misma clave ya creó la reservación, el token ya estaba gastado: se devuelve esa.
      const ganadora = await this.repo.porClientRef(clientRef);
      if (ganadora) return this.repeticion(ganadora, e);
      this.logger.warn(`GA_CAPTCHA salida_id=${e.salida_id}`);
      throw new ErrorNegocio('GA_CAPTCHA', 400, 'No se pudo verificar que eres una persona. Intenta de nuevo.');
    }

    // 3. Transacción con reintentos ante deadlock / serialización.
    try {
      for (let intento = 1; ; intento++) {
        try {
          const fila = await this.db.enTransaccion(ACTOR_WEB, (tx) => this.enTransaccion(tx, e, clientRef));
          return { reserva: aDto(fila), creada: true };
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
        // Dos peticiones simultáneas con la misma clave: la perdedora devuelve la ganadora.
        const ganadora = await this.repo.porClientRef(clientRef);
        if (ganadora) return this.repeticion(ganadora, e);
      }
      throw err; // los errores SQL de negocio los traduce el filtro global (traductor-sql)
    }
  }

  private repeticion(previa: ReservaFila, e: CrearReservaEntrada): ResultadoReserva {
    // Cualquier cambio en el cuerpo (salvo el token del captcha) es un conflicto.
    const mismo = previa.cuerpo_hash !== null
      ? previa.cuerpo_hash === hashCuerpo(e)
      : previa.salida_id === e.salida_id && previa.email.toLowerCase() === e.email;
    if (!mismo) {
      throw new ErrorNegocio('GA_IDEMPOTENCIA_CONFLICTO', 409, 'La clave de idempotencia ya se usó con otra solicitud.');
    }
    return { reserva: aDto(previa), creada: false };
  }

  private async enTransaccion(tx: Tx, e: CrearReservaEntrada, clientRef: string): Promise<ReservaFila> {
    const { turnstile_token: _omitido, ...datos } = e;
    const r = await this.nucleo.crear(tx, datos, {
      origen: 'web', topesWeb: true, clientRef, cuerpoHash: hashCuerpo(e),
    });
    return r.fila;
  }
}
