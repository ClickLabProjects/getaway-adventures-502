import { Pool } from 'pg';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PREFIJO_GLOBAL } from '../src/openapi';
import type { Rol } from '../src/plataforma/auth/decoradores';
import { USUARIOS_PANEL } from '../src/plataforma/auth/usuarios-panel.service';
import { VERIFICADOR_TOKEN } from '../src/plataforma/auth/verificador-token';
import { cargarConfig } from '../src/plataforma/config/config';
import { PRESIGNADOR_S3, type ParametrosPostPrefirmado, type Presignador } from '../src/modulos/imagenes/presignador';
import { crearTourEsquema } from '../src/modulos/panel-catalogo/panel-catalogo.dto';
import { crearPromoEsquema } from '../src/modulos/panel-promociones/panel-promociones.dto';
import { crearApp, dbSimulada, verificadorFalso } from './ayudas';
import { hayBaseLista, URL_APP, URL_DEV } from './ayudas-db';

const ENV_S3 = {
  S3_BUCKET_IMAGENES: 'bucket-de-prueba',
  S3_REGION: 'us-east-1',
  IMAGENES_URL_BASE: 'https://cdn.ejemplo.test/',
};
const roles: Record<string, Rol> = { 'img-dueno': 'dueno', 'img-admin': 'admin', 'img-personal': 'personal', 'img-guia': 'guia' };
const llamadas: ParametrosPostPrefirmado[] = [];
const presignadorFalso: Presignador = {
  async crearPostPrefirmado(p) {
    llamadas.push(p);
    return { url: `https://${p.bucket}.s3.${p.region}.amazonaws.com/`, fields: { key: p.clave, 'Content-Type': p.tipoContenido, Policy: 'x' } };
  },
};

async function conEnv<T>(env: Record<string, string>, fn: () => Promise<T>): Promise<T> {
  const antes = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

const cuerpo = { tipo_contenido: 'image/png', tamano_bytes: 1000, proposito: 'tour' };
const post = (app: NestFastifyApplication, sub: string | undefined, payload: unknown) =>
  app.inject({
    method: 'POST', url: `/${PREFIJO_GLOBAL}/panel/imagenes/subida`, payload: payload as object,
    headers: sub ? { authorization: `Bearer valido:${sub}` } : {},
  });

describe('POST /panel/imagenes/subida sin base (validación y configuración)', () => {
  it('sin configuración S3 responde 503 GA_SERVICIO_NO_DISPONIBLE', async () => {
    const app = await crearApp({ roles, db: dbSimulada });
    try {
      const r = await post(app, 'img-admin', cuerpo);
      expect(r.statusCode).toBe(503);
      expect(r.json().code).toBe('GA_SERVICIO_NO_DISPONIBLE');
    } finally {
      await app.close();
    }
  });

  it('roles: anónimo 401, personal y guía 403; tipos y tamaños inválidos 400', async () => {
    await conEnv(ENV_S3, async () => {
      const modulo = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(VERIFICADOR_TOKEN).useValue(verificadorFalso)
        .overrideProvider(USUARIOS_PANEL).useValue({ rolDe: async (s: string) => roles[s] ?? null })
        .overrideProvider(PRESIGNADOR_S3).useValue(presignadorFalso)
        .compile();
      const app = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
      app.setGlobalPrefix(PREFIJO_GLOBAL);
      await app.init();
      await app.getHttpAdapter().getInstance().ready();
      try {
        expect((await post(app, undefined, cuerpo)).statusCode).toBe(401);
        expect((await post(app, 'img-personal', cuerpo)).statusCode).toBe(403);
        expect((await post(app, 'img-guia', cuerpo)).statusCode).toBe(403);
        const malos = [
          { ...cuerpo, tipo_contenido: 'image/gif' },
          { ...cuerpo, tipo_contenido: 'text/html' },
          { ...cuerpo, tamano_bytes: 0 },
          { ...cuerpo, tamano_bytes: 5 * 1024 * 1024 + 1 },
          { ...cuerpo, tamano_bytes: 1.5 },
          { ...cuerpo, proposito: 'otro' },
          { ...cuerpo, nombre: 'x.png' },
          { tipo_contenido: 'image/png' },
        ];
        for (const m of malos) {
          const r = await post(app, 'img-admin', m);
          expect(r.statusCode, JSON.stringify(m)).toBe(400);
          expect(r.json().code).toBe('GA_VALIDACION');
        }
        expect(llamadas).toHaveLength(0);
      } finally {
        await app.close();
      }
    });
  });
});

describe('POST /panel/imagenes/subida con base', () => {
  const dev = new Pool({ connectionString: URL_DEV, max: 2 });
  let app: NestFastifyApplication | undefined;
  let lista = false;
  let restaurar: (() => void) | undefined;

  beforeAll(async () => {
    lista = await hayBaseLista();
    if (!lista) return;
    const antes = { ...process.env };
    Object.assign(process.env, ENV_S3, { DATABASE_URL: URL_APP });
    restaurar = () => {
      for (const k of [...Object.keys(ENV_S3), 'DATABASE_URL']) if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k];
    };
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(VERIFICADOR_TOKEN).useValue(verificadorFalso)
      .overrideProvider(USUARIOS_PANEL).useValue({ rolDe: async (s: string) => roles[s] ?? null })
      .overrideProvider(PRESIGNADOR_S3).useValue(presignadorFalso)
      .compile();
    app = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix(PREFIJO_GLOBAL);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => {
    await app?.close();
    restaurar?.();
    await dev.end();
  });

  it('admin y dueño reciben la subida con condiciones correctas, url pública y expiración de 5 min', async (ctx) => {
    if (!lista) return ctx.skip();
    for (const sub of ['img-admin', 'img-dueno']) {
      llamadas.length = 0;
      const antes = Date.now();
      const r = await post(app!, sub, { tipo_contenido: 'image/webp', tamano_bytes: 123_456, proposito: 'tour' });
      expect(r.statusCode).toBe(200);
      const j = r.json() as { url_subida: string; campos: Record<string, string>; url_publica: string; clave: string; expira_en: string };
      expect(Object.keys(j).sort()).toEqual(['campos', 'clave', 'expira_en', 'url_publica', 'url_subida']);
      expect(j.clave).toMatch(/^tours\/[0-9a-f-]{36}\.webp$/);
      expect(j.url_publica).toBe(`https://cdn.ejemplo.test/${j.clave}`);
      expect(j.campos['key']).toBe(j.clave);
      const vence = Date.parse(j.expira_en);
      expect(vence - antes).toBeGreaterThan(299_000);
      expect(vence - antes).toBeLessThan(302_000);
      expect(llamadas).toEqual([{
        bucket: 'bucket-de-prueba', region: 'us-east-1', clave: j.clave, tipoContenido: 'image/webp',
        minBytes: 1, maxBytes: 123_456, expiraSegundos: 300,
      }]);
    }
  });

  it('el tope nunca supera 5 MB y la auditoría guarda la clave sin datos personales', async (ctx) => {
    if (!lista) return ctx.skip();
    llamadas.length = 0;
    const r = await post(app!, 'img-admin', { ...cuerpo, tamano_bytes: 5 * 1024 * 1024 });
    expect(r.statusCode).toBe(200);
    expect(llamadas[0]!.maxBytes).toBe(5 * 1024 * 1024);
    const { clave } = r.json() as { clave: string };
    const a = await dev.query(`select entidad, accion, actor, cambios from ga.auditoria where cambios->>'clave' = $1`, [clave]);
    expect(a.rows).toHaveLength(1);
    expect(a.rows[0].accion).toBe('subir_imagen');
    expect(a.rows[0].actor).toBe('panel:img-admin');
    expect(Object.keys(a.rows[0].cambios).sort()).toEqual(['clave', 'proposito', 'tamano_bytes', 'tipo_contenido']);
  });
});

describe('configuración de imágenes', () => {
  it('sin las tres variables no hay `imagenes`; con ellas se normaliza la URL base', () => {
    expect(cargarConfig({ NODE_ENV: 'test' }).imagenes).toBeUndefined();
    expect(cargarConfig({ NODE_ENV: 'test', S3_BUCKET_IMAGENES: 'b' }).imagenes).toBeUndefined();
    expect(cargarConfig({ NODE_ENV: 'test', ...ENV_S3 }).imagenes).toEqual({ bucket: 'bucket-de-prueba', region: 'us-east-1', urlBase: 'https://cdn.ejemplo.test' });
  });
  it('IMAGENES_URL_BASE debe ser https', () => {
    expect(() => cargarConfig({ NODE_ENV: 'test', ...ENV_S3, IMAGENES_URL_BASE: 'http://cdn.ejemplo.test' })).toThrow(/IMAGENES_URL_BASE/);
  });
});

describe('urlImagen: caracteres peligrosos y normalización', () => {
  const tour = {
    slug: 'tour-prueba', nombre: 'T', destino: 'D', descripcion: '', imagen_url: 'https://cdn.ejemplo.test/a.jpg', precio_q: 10,
    duracion: '1 h', incluye: [], punto_salida: 'P', activo: true, orden: 0, horario: null, galeria: [], lat: null, lng: null,
  };
  it('rechaza ( ) " \' \\ y espacios; normaliza con URL.href', () => {
    const campos = (u: string) => (crearTourEsquema.safeParse({ ...tour, imagen_url: u }).error?.issues ?? []).map((i) => i.path[0]);
    for (const malo of ['https://cdn.ejemplo.test/a(1).jpg', 'https://cdn.ejemplo.test/a".jpg', "https://cdn.ejemplo.test/a'.jpg",
      'https://cdn.ejemplo.test/a\\b.jpg', 'https://cdn.ejemplo.test/a b.jpg']) {
      expect(campos(malo), malo).toContain('imagen_url');
    }
    const r = crearTourEsquema.safeParse({ ...tour, imagen_url: 'https://CDN.Ejemplo.test' });
    expect(r.success && r.data.imagen_url).toBe('https://cdn.ejemplo.test/');
  });
});

describe('IMAGENES_HOSTS_PERMITIDOS en catálogo y promociones', () => {
  const tour = {
    slug: 'tour-prueba', nombre: 'T', destino: 'D', descripcion: '', imagen_url: 'https://cdn.ejemplo.test/a.jpg', precio_q: 10,
    duracion: '1 h', incluye: [], punto_salida: 'P', activo: true, orden: 0, horario: null, galeria: ['https://cdn.ejemplo.test/b.jpg'],
    lat: null, lng: null,
  };
  it('sin lista acepta cualquier host https', async () => {
    const r = crearTourEsquema.safeParse({ ...tour, imagen_url: 'https://otro.test/a.jpg' });
    expect(r.error?.issues.map((i) => i.path.join('.')) ?? []).not.toContain('imagen_url');
  });
  it('con lista rechaza otros hosts en imagen_url y galeria, y sigue exigiendo https', async () => {
    await conEnv({ IMAGENES_HOSTS_PERMITIDOS: 'cdn.ejemplo.test' }, async () => {
      const campos = (o: object) => (crearTourEsquema.safeParse({ ...tour, ...o }).error?.issues ?? []).map((i) => i.path[0]);
      expect(campos({})).not.toContain('imagen_url');
      expect(campos({})).not.toContain('galeria');
      expect(campos({ imagen_url: 'https://otro.test/a.jpg' })).toContain('imagen_url');
      expect(campos({ imagen_url: 'https://cdn.ejemplo.test.malo.test/a.jpg' })).toContain('imagen_url');
      expect(campos({ imagen_url: 'http://cdn.ejemplo.test/a.jpg' })).toContain('imagen_url');
      expect(campos({ galeria: ['https://otro.test/b.jpg'] })).toContain('galeria');
      const p = crearPromoEsquema.safeParse({ titulo: 'T', descuento_pct: 10, imagen_url: 'https://otro.test/a.jpg' });
      expect(p.error?.issues.map((i: { path: PropertyKey[] }) => i.path[0])).toContain('imagen_url');
    });
  });
});
