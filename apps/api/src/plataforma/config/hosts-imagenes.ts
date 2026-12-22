import { z } from 'zod';
import { parsearHostsImagenes } from './config';

/**
 * URL de imagen para catálogo/promociones: solo https y, si IMAGENES_HOSTS_PERMITIDOS está definida, solo esos hosts.
 * La lista se lee del entorno al validar (los esquemas zod se crean al importar, antes de cargar la config).
 */
export const urlImagen = z
  .string()
  .max(500)
  .url()
  .refine((u) => u.toLowerCase().startsWith('https://'), 'Debe ser https')
  .refine((u) => !/[()"'\\\s]/.test(u), 'Caracteres no permitidos en la URL')
  .refine((u) => {
    const hosts = parsearHostsImagenes(process.env['IMAGENES_HOSTS_PERMITIDOS']);
    if (hosts.length === 0) return true;
    try {
      return hosts.includes(new URL(u).host.toLowerCase());
    } catch {
      return false;
    }
  }, 'Host de imagen no permitido')
  .transform((u) => new URL(u).href);
