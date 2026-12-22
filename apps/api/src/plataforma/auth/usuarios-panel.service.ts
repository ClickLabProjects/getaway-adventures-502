import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import type { Rol } from './decoradores';

export const USUARIOS_PANEL = Symbol('USUARIOS_PANEL');

export interface UsuariosPanelService {
  /** Rol del usuario (sub de Cognito) o null si no existe o está inactivo. */
  rolDe(sub: string): Promise<Rol | null>;
}

/** Lee `ga.usuarios_panel` en cada petición (sin caché): desactivar a alguien surte efecto de inmediato. */
@Injectable()
export class UsuariosPanelDb implements UsuariosPanelService {
  constructor(private readonly db: DbService) {}

  async rolDe(sub: string): Promise<Rol | null> {
    const fila = await this.db.kysely
      .selectFrom('usuarios_panel')
      .select('rol')
      .where('cognito_sub', '=', sub)
      .where('activo', '=', true)
      .executeTakeFirst();
    return fila?.rol ?? null;
  }
}
