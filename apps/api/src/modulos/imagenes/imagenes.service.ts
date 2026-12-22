import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { CONFIG, type Config } from '../../plataforma/config/config';
import { DbService } from '../../plataforma/db/db.service';
import { ErrorNegocio } from '../../plataforma/errores/error-negocio';
import { RelojService } from '../../plataforma/reloj/reloj.service';
import { EXTENSION, MAX_BYTES_IMAGEN, type SubidaDto, type Subida } from './imagenes.dto';
import { PRESIGNADOR_S3, type Presignador } from './presignador';

export const EXPIRA_SEGUNDOS = 300;

@Injectable()
export class ImagenesService {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(PRESIGNADOR_S3) private readonly presignador: Presignador,
    private readonly db: DbService,
    private readonly reloj: RelojService,
  ) {}

  async subida(actor: string, e: Subida): Promise<SubidaDto> {
    const img = this.config.imagenes;
    if (!img) throw new ErrorNegocio('GA_SERVICIO_NO_DISPONIBLE', 503, 'La subida de imágenes no está configurada.');
    // La clave la decide la API: nunca el nombre del archivo del cliente.
    const clave = `tours/${randomUUID()}.${EXTENSION[e.tipo_contenido]}`;
    const post = await this.presignador.crearPostPrefirmado({
      bucket: img.bucket,
      region: img.region,
      clave,
      tipoContenido: e.tipo_contenido,
      minBytes: 1,
      maxBytes: Math.min(e.tamano_bytes, MAX_BYTES_IMAGEN),
      expiraSegundos: EXPIRA_SEGUNDOS,
    });
    await this.db.enTransaccion(actor, async (tx) => {
      await sql`insert into ga.auditoria (entidad, entidad_id, accion, actor, cambios)
                values ('imagen', null, 'subir_imagen', ${actor},
                        ${JSON.stringify({ clave, tipo_contenido: e.tipo_contenido, tamano_bytes: e.tamano_bytes, proposito: e.proposito })}::jsonb)`.execute(tx);
    });
    return {
      url_subida: post.url,
      campos: post.fields,
      url_publica: `${img.urlBase}/${clave}`,
      clave,
      expira_en: new Date(this.reloj.ahora().getTime() + EXPIRA_SEGUNDOS * 1000).toISOString(),
    };
  }
}
