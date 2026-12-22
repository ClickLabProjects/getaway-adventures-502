import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DbService, type Tx } from '../../plataforma/db/db.service';
import type { ConfiguracionCambioDto, ConfiguracionDto, UsuarioPanelDto } from './panel-config.dto';

@Injectable()
export class PanelConfigRepo {
  constructor(private readonly db: DbService) {}

  async configuracion(): Promise<ConfiguracionDto[]> {
    const r = await sql<ConfiguracionDto>`
      select clave, valor, descripcion, pendiente_confirmar, actualizado_en::text as actualizado_en
        from ga.configuracion order by clave`.execute(this.db.kysely);
    return r.rows;
  }

  async historial(): Promise<ConfiguracionCambioDto[]> {
    const r = await sql<ConfiguracionCambioDto>`
      select clave, valor_anterior, valor_nuevo, cambiado_en::text as cambiado_en, cambiado_por
        from ga.configuracion_historial order by cambiado_en desc, id limit 200`.execute(this.db.kysely);
    return r.rows;
  }

  async usuarios(): Promise<UsuarioPanelDto[]> {
    const r = await sql<UsuarioPanelDto>`
      select cognito_sub as sub, email, rol, activo, creado_en::text as creado_en
        from ga.usuarios_panel order by creado_en, cognito_sub`.execute(this.db.kysely);
    return r.rows;
  }

  /** El trigger de la base rechaza (GA013) al último dueño activo y deja la fila de auditoría. */
  async desactivar(tx: Tx, sub: string): Promise<UsuarioPanelDto | null> {
    const r = await sql<UsuarioPanelDto>`
      update ga.usuarios_panel set activo = false where cognito_sub = ${sub}
      returning cognito_sub as sub, email, rol, activo, creado_en::text as creado_en`.execute(tx);
    return r.rows[0] ?? null;
  }
}
