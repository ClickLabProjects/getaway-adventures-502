import { S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import type { Conditions } from '@aws-sdk/s3-presigned-post/dist-types/types';

export const PRESIGNADOR_S3 = Symbol('PRESIGNADOR_S3');

export interface ParametrosPostPrefirmado {
  bucket: string;
  region: string;
  clave: string;
  tipoContenido: string;
  /** Rango permitido de tamaño del cuerpo. */
  minBytes: number;
  maxBytes: number;
  expiraSegundos: number;
}

export interface PostPrefirmado {
  url: string;
  fields: Record<string, string>;
}

/** Costura para pruebas: la implementación real usa el SDK de AWS; las pruebas inyectan una simulada (sin red). */
export interface Presignador {
  crearPostPrefirmado(p: ParametrosPostPrefirmado): Promise<PostPrefirmado>;
}

/** Credenciales: cadena por defecto del SDK (rol de la instancia). Nunca claves en config. El cliente se crea al primer uso. */
export class PresignadorAws implements Presignador {
  private cliente?: S3Client;

  async crearPostPrefirmado(p: ParametrosPostPrefirmado): Promise<PostPrefirmado> {
    this.cliente ??= new S3Client({ region: p.region });
    const condiciones: Conditions[] = [
      ['content-length-range', p.minBytes, p.maxBytes],
      ['eq', '$Content-Type', p.tipoContenido],
    ];
    return createPresignedPost(this.cliente, {
      Bucket: p.bucket,
      Key: p.clave,
      Fields: { 'Content-Type': p.tipoContenido },
      Conditions: condiciones,
      Expires: p.expiraSegundos,
    });
  }
}
