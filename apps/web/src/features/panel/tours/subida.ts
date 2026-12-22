import { api } from '../../../lib/api/cliente';
import { aProblema } from '../../../lib/api/errores';
import { desenvolver } from '../../../lib/reserva/catalogo';
import { validarArchivo, type ErrorArchivo } from './logica';

export const TEXTO_ERROR_ARCHIVO: Record<ErrorArchivo, string> = {
  tipo: 'Solo se aceptan imágenes JPG, PNG o WebP.',
  tamano: 'La imagen pesa más de 5 MB.',
  vacio: 'El archivo está vacío.',
};

/**
 * Sube una imagen: pide un POST prefirmado a la API y envía el archivo directo a S3
 * (multipart: primero los campos, el archivo al final). Devuelve la URL pública.
 * Lanza Problema (503 si el almacenamiento no está configurado).
 */
export async function subirImagenTour(archivo: File): Promise<string> {
  const err = validarArchivo(archivo);
  if (err) throw { status: 400, code: 'GA_PETICION_INVALIDA', title: TEXTO_ERROR_ARCHIVO[err], detail: TEXTO_ERROR_ARCHIVO[err] };
  const firma = desenvolver(await api.POST('/api/v1/panel/imagenes/subida', {
    body: { tipo_contenido: archivo.type as 'image/jpeg', tamano_bytes: archivo.size, proposito: 'tour' },
  }));
  const form = new FormData();
  for (const [k, v] of Object.entries(firma.campos)) form.append(k, v);
  form.append('file', archivo);
  let res: Response;
  try {
    res = await fetch(firma.url_subida, { method: 'POST', body: form, signal: AbortSignal.timeout(60_000) });
  } catch (e) {
    throw aProblema(e);
  }
  if (!res.ok) throw { status: 502, code: 'GA_SERVICIO_NO_DISPONIBLE', title: 'No se pudo subir la imagen' };
  return firma.url_publica;
}
