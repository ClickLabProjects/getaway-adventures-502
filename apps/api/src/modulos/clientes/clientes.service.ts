import { Injectable } from '@nestjs/common';
import { DbService } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import type {
  AnonimizarDto, ClientesPaginaDto, ConsentimientoDto, ListarClientesEntrada,
} from './clientes.dto';
import { aDto, ClientesRepo } from './clientes.repo';

/** Neutraliza fórmulas de hoja de cálculo (= + - @, tab, CR) y cita lo que lleve coma, comillas o saltos. */
export function celdaCsv(valor: string | number | boolean | null | undefined): string {
  let s = valor === null || valor === undefined ? '' : String(valor);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

@Injectable()
export class ClientesService {
  constructor(private readonly repo: ClientesRepo, private readonly db: DbService) {}

  async listar(f: ListarClientesEntrada): Promise<ClientesPaginaDto> {
    let cursor: { u: string; e: string } | null = null;
    if (f.cursor) {
      try {
        const c = JSON.parse(Buffer.from(f.cursor, 'base64url').toString('utf8')) as { u?: unknown; e?: unknown };
        if (typeof c.u !== 'string' || typeof c.e !== 'string' || Number.isNaN(Date.parse(c.u))) throw new Error('x');
        cursor = { u: c.u, e: c.e };
      } catch {
        throw new ErrorNegocio('GA_VALIDACION', 400, 'Datos inválidos en: cursor');
      }
    }
    const { filas, limite } = await this.repo.listar(f, cursor);
    const pagina = filas.slice(0, limite);
    const ultima = pagina[pagina.length - 1];
    const siguiente = filas.length > limite && ultima
      ? Buffer.from(JSON.stringify({ u: ultima.ultima_txt, e: ultima.email })).toString('base64url')
      : null;
    return { items: pagina.map(aDto), siguiente_cursor: siguiente };
  }

  consentimiento(actor: string, email: string, acepta: boolean): Promise<ConsentimientoDto> {
    return this.db.enTransaccion(actor, async (tx) => {
      if (!(await this.repo.existe(tx, email))) throw new ErrorNegocio('GA_NO_ENCONTRADO', 404, 'Cliente no encontrado.');
      await this.repo.guardarConsentimiento(tx, email, acepta);
      return { acepta };
    });
  }

  anonimizar(actor: string, email: string): Promise<AnonimizarDto> {
    return this.db.enTransaccion(actor, async (tx) => ({ reservaciones_anonimizadas: await this.repo.anonimizar(tx, email) }));
  }

  exportarCsv(actor: string): Promise<string> {
    return this.db.enTransaccion(actor, async (tx) => {
      const filas = await this.repo.todos(tx);
      await this.repo.auditarExportacion(tx, actor, filas.length);
      const enc = ['email', 'nombre', 'telefono', 'reservas', 'reservas_activas', 'viajeros', 'total_q', 'pagado_q', 'acepta_promos', 'ultimo_viaje', 'tours'];
      const lineas = filas.map((f) =>
        [f.email, f.nombre, f.telefono, f.reservas, f.reservas_activas, f.viajeros, f.total_q, f.pagado_q, f.acepta_promos, f.ultimo_viaje, f.tours.join('; ')]
          .map((v, i) => (i >= 3 && i <= 7 ? celdaNumero(v) : celdaCsv(v as string)))
          .join(','),
      );
      return `﻿${[enc.join(','), ...lineas].join('\r\n')}\r\n`;
    });
  }
}

/** Números y booleanos van tal cual (un monto negativo no es una fórmula). */
const celdaNumero = (v: unknown) => String(v);
