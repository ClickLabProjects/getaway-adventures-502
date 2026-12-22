import { isIP } from 'node:net';
import { z } from 'zod';

const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  DATABASE_URL: z.string().min(1),
  AUTH_MODO: z.enum(['cognito', 'dev']).default('cognito'),
  COGNITO_USER_POOL_ID: z.string().min(1).optional(),
  COGNITO_CLIENT_ID: z.string().min(1).optional(),
  COGNITO_REGION: z.string().min(1).optional(),
  TURNSTILE_SECRET: z.string().min(1).optional(),
  TURNSTILE_HOSTNAMES: z.string().optional(),
  VERSION_AVISO_PRIVACIDAD: z.string().min(1).max(40).default('2026-11-24'),
  TRUST_PROXY: z.string().optional(),
  RATE_LIMIT_RESERVAS_MAX: z.coerce.number().int().min(1).default(10),
  RATE_LIMIT_RESERVAS_VENTANA_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_PANEL_MAX: z.coerce.number().int().min(1).default(120),
  RATE_LIMIT_PANEL_VENTANA_MS: z.coerce.number().int().min(1000).default(60_000),
  S3_BUCKET_IMAGENES: z.string().min(1).optional(),
  S3_REGION: z.string().min(1).optional(),
  IMAGENES_URL_BASE: z.string().min(1).optional(),
  IMAGENES_HOSTS_PERMITIDOS: z.string().optional(),
  CORS_ORIGENES: z.string().optional(),
});

export type Config = {
  entorno: 'development' | 'test' | 'production';
  puerto: number;
  databaseUrl: string;
  /** `dev` solo existe con NODE_ENV=development: tokens `dev.<sub>` sin Cognito. */
  authModo: 'cognito' | 'dev';
  /** Obligatorio con authModo=cognito; ausente en modo dev. */
  cognito?: { userPoolId: string; clientId: string; region: string };
  /** Secreto de Cloudflare Turnstile. Obligatorio en producción; sin él (dev/test) se usa un verificador falso. */
  turnstileSecret?: string;
  /** Hostnames que Turnstile debe devolver (p. ej. el dominio del sitio). Obligatorio en producción. */
  turnstileHostnames: string[];
  /** Versión del aviso de privacidad que se guarda con el consentimiento. */
  versionAviso: string;
  /** Opción `trustProxy` de Fastify: false, número de saltos o lista de IP/CIDR. Nunca `true`. */
  trustProxy: boolean | number | string[];
  /** Límite por IP de POST /reservaciones. */
  limiteReservas: { max: number; ventanaMs: number };
  /** Límite por usuario (sub) de las listas del panel (reservas y clientes). */
  limitePanel: { max: number; ventanaMs: number };
  /** Subida de imágenes a S3. Ausente si falta alguna de S3_BUCKET_IMAGENES, S3_REGION o IMAGENES_URL_BASE (el endpoint responde 503). */
  imagenes?: { bucket: string; region: string; urlBase: string };
  /** Hosts permitidos para imagen_url/galeria (vacío = cualquier host https). */
  imagenesHostsPermitidos: string[];
  /** Orígenes CORS exactos. Vacío = sin CORS (mismo dominio). */
  corsOrigenes: string[];
};

export const CONFIG = Symbol('CONFIG');

// Valores falsos: solo se usan cuando NODE_ENV=test.
const VALORES_DE_PRUEBA = {
  DATABASE_URL: 'postgres://ga_dev:ga_dev_clave_falsa@localhost:5432/ga_dev',
  COGNITO_USER_POOL_ID: 'us-east-1_PRUEBA',
  COGNITO_CLIENT_ID: 'cliente-de-prueba',
  COGNITO_REGION: 'us-east-1',
};

export function cargarConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const limpio = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ''));
  const base = limpio['NODE_ENV'] === 'test' ? { ...VALORES_DE_PRUEBA, ...limpio } : limpio;
  const r = esquema.safeParse(base);
  if (!r.success) {
    // Solo nombres de variables, nunca valores.
    const campos = [...new Set(r.error.issues.map((i) => i.path.join('.')))].join(', ');
    throw new Error(`Configuración inválida o incompleta. Revisa las variables: ${campos}`);
  }
  const e = r.data;
  if (e.AUTH_MODO === 'dev' && e.NODE_ENV !== 'development') {
    throw new Error('Configuración inválida. AUTH_MODO=dev solo se permite con NODE_ENV=development');
  }
  if (e.AUTH_MODO === 'dev' && !hostDbLocal(e.DATABASE_URL)) {
    throw new Error('Configuración inválida. AUTH_MODO=dev solo se permite con una base local (host localhost, 127.0.0.1 o ::1)');
  }
  if (e.AUTH_MODO === 'cognito') {
    const faltan = (['COGNITO_USER_POOL_ID', 'COGNITO_CLIENT_ID', 'COGNITO_REGION'] as const).filter((k) => !e[k]);
    if (faltan.length) throw new Error(`Configuración inválida o incompleta. Revisa las variables: ${faltan.join(', ')}`);
  }
  const hostnames = (e.TURNSTILE_HOSTNAMES ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  const trustProxy = parsearTrustProxy(e.TRUST_PROXY);
  if (e.NODE_ENV === 'production') {
    exigirTlsVerificado(e.DATABASE_URL);
    if (!e.TURNSTILE_SECRET) throw new Error('Configuración inválida o incompleta. Revisa las variables: TURNSTILE_SECRET');
    if (hostnames.length === 0) throw new Error('Configuración inválida o incompleta. Revisa las variables: TURNSTILE_HOSTNAMES');
    if (!e.IMAGENES_HOSTS_PERMITIDOS?.trim()) throw new Error('Configuración inválida o incompleta. Revisa las variables: IMAGENES_HOSTS_PERMITIDOS');
  }
  if (e.NODE_ENV === 'test' && e.TURNSTILE_SECRET) {
    throw new Error('Configuración inválida. TURNSTILE_SECRET no debe definirse con NODE_ENV=test');
  }
  const hostsImagenes = parsearHostsImagenes(e.IMAGENES_HOSTS_PERMITIDOS);
  const corsOrigenes = parsearCorsOrigenes(e.CORS_ORIGENES, e.NODE_ENV === 'production');
  const urlBase = e.IMAGENES_URL_BASE ? parsearUrlBaseImagenes(e.IMAGENES_URL_BASE) : undefined;
  return {
    entorno: e.NODE_ENV,
    puerto: e.PORT,
    databaseUrl: e.DATABASE_URL,
    authModo: e.AUTH_MODO,
    ...(e.AUTH_MODO === 'cognito'
      ? { cognito: { userPoolId: e.COGNITO_USER_POOL_ID!, clientId: e.COGNITO_CLIENT_ID!, region: e.COGNITO_REGION! } }
      : {}),
    ...(e.TURNSTILE_SECRET ? { turnstileSecret: e.TURNSTILE_SECRET } : {}),
    turnstileHostnames: hostnames,
    versionAviso: e.VERSION_AVISO_PRIVACIDAD,
    trustProxy,
    limiteReservas: { max: e.RATE_LIMIT_RESERVAS_MAX, ventanaMs: e.RATE_LIMIT_RESERVAS_VENTANA_MS },
    limitePanel: { max: e.RATE_LIMIT_PANEL_MAX, ventanaMs: e.RATE_LIMIT_PANEL_VENTANA_MS },
    ...(e.S3_BUCKET_IMAGENES && e.S3_REGION && urlBase
      ? { imagenes: { bucket: e.S3_BUCKET_IMAGENES, region: e.S3_REGION, urlBase } }
      : {}),
    imagenesHostsPermitidos: hostsImagenes,
    corsOrigenes,
  };
}

/** true si el host de DATABASE_URL es de este equipo. */
function hostDbLocal(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
  } catch {
    return false;
  }
}

/** IMAGENES_URL_BASE: URL https sin parámetros; se guarda sin "/" final. */
function parsearUrlBaseImagenes(valor: string): string {
  try {
    const u = new URL(valor.trim());
    if (u.protocol === 'https:' && !u.search && !u.hash && !u.username && !u.password) return u.href.replace(/\/+$/, '');
  } catch {
    // cae al error común
  }
  throw new Error('Configuración inválida. Revisa las variables: IMAGENES_URL_BASE');
}

/** IMAGENES_HOSTS_PERMITIDOS: lista de hostnames (sin esquema, sin comodines). */
export function parsearHostsImagenes(valor: string | undefined): string[] {
  const hosts = (valor ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (!hosts.every((h) => /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/.test(h))) {
    throw new Error('Configuración inválida. Revisa las variables: IMAGENES_HOSTS_PERMITIDOS');
  }
  return hosts;
}

/** CORS_ORIGENES: orígenes exactos (esquema + host[:puerto], sin ruta). Se rechaza "*". En producción solo https. */
export function parsearCorsOrigenes(valor: string | undefined, produccion: boolean): string[] {
  const partes = (valor ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  const error = () => new Error('Configuración inválida. Revisa las variables: CORS_ORIGENES');
  return partes.map((o) => {
    let u: URL;
    try {
      u = new URL(o);
    } catch {
      throw error();
    }
    const https = u.protocol === 'https:';
    if (!(https || (u.protocol === 'http:' && !produccion)) || u.origin !== o.replace(/\/$/, '') || o.endsWith('/') || o.includes('*')) throw error();
    return u.origin;
  });
}

/** En producción la conexión a la base exige TLS verificado. Nunca se muestra la URL. */
function exigirTlsVerificado(url: string): void {
  let modo: string | null = null;
  try {
    modo = new URL(url).searchParams.get('sslmode');
  } catch {
    throw new Error('Configuración inválida. Revisa las variables: DATABASE_URL');
  }
  if (modo !== 'verify-full') {
    throw new Error('Configuración inválida. DATABASE_URL en producción debe incluir sslmode=verify-full');
  }
}

/**
 * TRUST_PROXY: vacío o "false" → false (la IP es la del socket). Un entero ≥ 1 → número de saltos de proxy de
 * confianza. Una lista separada por comas de IP o CIDR → solo esos proxies son de confianza. `true` se rechaza:
 * confiaría en cualquier X-Forwarded-For.
 */
export function parsearTrustProxy(valor: string | undefined): boolean | number | string[] {
  const v = (valor ?? '').trim();
  if (v === '' || v.toLowerCase() === 'false' || v === '0') return false;
  if (/^\d+$/.test(v)) return Number(v);
  const partes = v.split(',').map((p) => p.trim()).filter(Boolean);
  const validas = partes.length > 0 && partes.every((p) => {
    const [ip, mascara, ...resto] = p.split('/');
    if (resto.length || !ip || isIP(ip) === 0) return false;
    if (mascara === undefined) return true;
    const max = isIP(ip) === 4 ? 32 : 128;
    return /^\d+$/.test(mascara) && Number(mascara) <= max;
  });
  if (!validas) throw new Error('Configuración inválida. Revisa las variables: TRUST_PROXY');
  return partes;
}

/**
 * Valor para la opción `trustProxy` de Fastify. Fastify 5 trata un número como "no confiar en nadie" (falla cerrado),
 * así que los saltos se convierten en una función: se confía en los primeros `n` saltos desde el socket
 * (n = 1: solo el proxy que se conecta a la API). Solo es seguro si la API NO es alcanzable más que a través
 * de ese proxy (ver DESPLIEGUE.md).
 */
export function trustProxyParaFastify(tp: boolean | number | string[]): boolean | string[] | ((addr: string, i: number) => boolean) {
  return typeof tp === 'number' ? (_addr: string, i: number) => i < tp : tp;
}
