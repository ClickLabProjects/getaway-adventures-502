import { Injectable } from '@nestjs/common';
import { sql, type Kysely } from 'kysely';
import { DbService, type BaseDatos, type Tx } from '../../plataforma/db/db.service';
import type { CrearPromo, EditarPromo, PromoPanelDto } from './panel-promociones.dto';

@Injectable()
export class PanelPromocionesRepo {
  constructor(private readonly db: DbService) {}

  private seleccion(e: Kysely<BaseDatos> | Tx) {
    return e.selectFrom('promociones').select([
      'id', 'titulo', 'titulo_en', 'descripcion', 'descripcion_en', 'imagen_url', 'codigo', 'descuento_pct',
      'tour_id', 'aplica_todos', 'activo',
      sql<string | null>`to_char(desde, 'YYYY-MM-DD')`.as('desde'),
      sql<string | null>`to_char(hasta, 'YYYY-MM-DD')`.as('hasta'),
      sql<string>`to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`.as('created_at'),
    ]);
  }

  private aDto(f: { descuento_pct: string } & Omit<PromoPanelDto, 'descuento_pct'>): PromoPanelDto {
    return { ...f, descuento_pct: Number(f.descuento_pct) };
  }

  async listar(): Promise<PromoPanelDto[]> {
    const f = await this.seleccion(this.db.kysely).orderBy(sql`created_at desc`).orderBy('id').execute();
    return f.map((x) => this.aDto(x));
  }

  async porId(id: string, e: Kysely<BaseDatos> | Tx = this.db.kysely): Promise<PromoPanelDto | null> {
    const f = await this.seleccion(e).where('id', '=', id).executeTakeFirst();
    return f ? this.aDto(f) : null;
  }

  async crear(tx: Tx, c: CrearPromo): Promise<string> {
    const r = await tx.insertInto('promociones').values(c as never).returning('id').executeTakeFirstOrThrow();
    return r.id;
  }

  async editar(tx: Tx, id: string, c: EditarPromo): Promise<boolean> {
    return !!(await tx.updateTable('promociones').set(c as never).where('id', '=', id).returning('id').executeTakeFirst());
  }
}
