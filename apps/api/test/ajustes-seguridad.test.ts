import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { celdaCsv } from '../src/plataforma/csv';
import { ClientesService } from '../src/modulos/clientes/clientes.service';
import { PagosService } from '../src/modulos/pagos/pagos.service';
import { crearTourEsquema } from '../src/modulos/panel-catalogo/panel-catalogo.dto';
import { crearPromoEsquema } from '../src/modulos/panel-promociones/panel-promociones.dto';
import { PREFIJO_GLOBAL } from '../src/openapi';
import { crearApp, dbSimulada } from './ayudas';

const ROLES = { 'u-personal': 'personal', 'u-admin': 'admin', 'u-otro': 'personal' } as const;
const auth = (sub: string) => ({ authorization: `Bearer valido:${sub}` });
const P = `/${PREFIJO_GLOBAL}/panel`;

describe('cache-control: no-store en /panel/*', () => {
  it('lo llevan las respuestas del panel; las públicas no', async () => {
    const app = await crearApp({ roles: ROLES, db: dbSimulada });
    try {
      const ok = await app.inject({ method: 'GET', url: `${P}/clientes`, headers: auth('u-personal') });
      expect(ok.statusCode).toBe(200);
      expect(ok.headers['cache-control']).toBe('no-store');
      const reservas = await app.inject({ method: 'GET', url: `${P}/reservas`, headers: auth('u-personal') });
      expect(reservas.headers['cache-control']).toBe('no-store');
      const pub = await app.inject({ method: 'GET', url: `/${PREFIJO_GLOBAL}/tours` });
      expect(pub.headers['cache-control']).not.toBe('no-store');
    } finally {
      await app.close();
    }
  });
});

describe('celdaCsv único', () => {
  it('neutraliza también números negativos', () => {
    expect(celdaCsv(-5)).toBe("'-5");
    expect(celdaCsv('-1')).toBe("'-1");
    expect(celdaCsv(5)).toBe('5');
    expect(celdaCsv(true)).toBe('true');
  });
});

describe('tope de exportación de clientes', () => {
  const servicio = (n: number, captura: { limite?: number } = {}) =>
    new ClientesService(
      {
        todos: async (_tx: unknown, limite: number) => {
          captura.limite = limite;
          return Array.from({ length: n }, () => ({ tours: [] }));
        },
        auditarExportacion: async () => undefined,
      } as never,
      { enTransaccion: (_a: string, fn: (tx: unknown) => unknown) => fn(null) } as never,
    );
  it('pide tope+1 filas y con más de 10 000 responde 422 GA_VALIDACION', async () => {
    const cap: { limite?: number } = {};
    await expect(servicio(10_001, cap).exportarCsv('panel:x')).rejects.toMatchObject({ status: 422, code: 'GA_VALIDACION' });
    expect(cap.limite).toBe(10_001);
    await expect(servicio(10_000).exportarCsv('panel:x')).resolves.toContain('email');
  });
});

describe('límite por usuario en las listas del panel', () => {
  afterEach(() => {
    delete process.env['RATE_LIMIT_PANEL_MAX'];
  });
  it('429 GA_DEMASIADAS_SOLICITUDES al pasar el máximo; otro usuario y otras rutas no se afectan', async () => {
    process.env['RATE_LIMIT_PANEL_MAX'] = '2';
    const app = await crearApp({ roles: ROLES, db: dbSimulada });
    try {
      const lista = (url: string, sub: string) => app.inject({ method: 'GET', url: `${P}${url}`, headers: auth(sub) });
      expect((await lista('/clientes', 'u-personal')).statusCode).toBe(200);
      expect((await lista('/clientes', 'u-personal')).statusCode).toBe(200);
      const r = await lista('/clientes', 'u-personal');
      expect(r.statusCode).toBe(429);
      expect(r.json().code).toBe('GA_DEMASIADAS_SOLICITUDES');
      expect((await lista('/clientes', 'u-otro')).statusCode).toBe(200);
      expect((await lista('/reservas', 'u-personal')).statusCode).toBe(200);
      expect((await lista('/reservas', 'u-personal')).statusCode).toBe(200);
      expect((await lista('/reservas', 'u-personal')).statusCode).toBe(429);
    } finally {
      await app.close();
    }
  });
  it('por defecto permite 120 por minuto', async () => {
    const app = await crearApp({ roles: ROLES, db: dbSimulada });
    try {
      let ultimo = 0;
      for (let i = 0; i < 120; i++) ultimo = (await app.inject({ method: 'GET', url: `${P}/clientes`, headers: auth('u-admin') })).statusCode;
      expect(ultimo).toBe(200);
      expect((await app.inject({ method: 'GET', url: `${P}/clientes`, headers: auth('u-admin') })).statusCode).toBe(429);
    } finally {
      await app.close();
    }
  });
});

describe('solo https en imagen_url y galeria', () => {
  const tour = { slug: 'tour-x', nombre: 'T', destino: 'D', precio_q: 100 };
  const promo = { titulo: 'Promo', descuento_pct: 10 };
  it('catálogo', () => {
    expect(crearTourEsquema.safeParse({ ...tour, imagen_url: 'https://x.test/a.jpg', galeria: ['https://x.test/b.jpg'] }).success).toBe(true);
    for (const u of ['http://x.test/a.jpg', 'javascript:alert(1)', 'data:text/html,x', 'ftp://x.test/a'])
      expect(crearTourEsquema.safeParse({ ...tour, imagen_url: u }).success, u).toBe(false);
    expect(crearTourEsquema.safeParse({ ...tour, galeria: ['http://x.test/b.jpg'] }).success).toBe(false);
  });
  it('promociones', () => {
    expect(crearPromoEsquema.safeParse({ ...promo, imagen_url: 'https://x.test/a.jpg' }).success).toBe(true);
    expect(crearPromoEsquema.safeParse({ ...promo, imagen_url: 'http://x.test/a.jpg' }).success).toBe(false);
    expect(crearPromoEsquema.safeParse({ ...promo, imagen_url: 'javascript:alert(1)' }).success).toBe(false);
  });
});

describe('cursor de clientes', () => {
  it('con fecha no ISO (Date.parse la aceptaría) responde 400 GA_VALIDACION', async () => {
    const app = await crearApp({ roles: ROLES, db: dbSimulada });
    try {
      const cur = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
      for (const u of ['2026-01-01', 'Jan 1 2026', '2026-01-01T00:00:00Z', '2026-01-01 00:00:00.123456+00']) {
        const r = await app.inject({ method: 'GET', url: `${P}/clientes?cursor=${cur({ u, e: 'a@b.co' })}`, headers: auth('u-personal') });
        expect(r.statusCode, u).toBe(400);
        expect(r.json().code).toBe('GA_VALIDACION');
      }
      const ok = await app.inject({
        method: 'GET', url: `${P}/clientes?cursor=${cur({ u: '2026-01-01T00:00:00.123456Z', e: 'a@b.co' })}`, headers: auth('u-personal'),
      });
      expect(ok.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });
});

describe('idempotencia de pagos', () => {
  it('guarda client_ref como panel:<clave> y busca con el mismo valor', async () => {
    const vistos: string[] = [];
    const repo = {
      pagoPorClientRef: async (_tx: unknown, ref: string) => (vistos.push(`buscar:${ref}`), null),
      existeReserva: async () => true,
      insertar: async (_tx: unknown, n: { clientRef: string }) => (vistos.push(`insertar:${n.clientRef}`), { id: 'p' }),
      saldo: async () => ({}),
    };
    const s = new PagosService({ enTransaccion: (_a: string, fn: (tx: unknown) => unknown) => fn(null) } as never, repo as never);
    const k = '11111111-1111-4111-8111-111111111111';
    await s.registrar('panel:x', 'r', { metodo: 'efectivo', moneda: 'GTQ', monto: 10, recibido_el: '2026-01-01' } as never, k);
    expect(vistos).toEqual([`buscar:panel:${k}`, `insertar:panel:${k}`]);
  });
});

describe('sin console. en apps/api/src', () => {
  it('ningún archivo usa console.', () => {
    const raiz = join(__dirname, '..', 'src');
    const ts: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) recorrer(p);
        else if (p.endsWith('.ts')) ts.push(p);
      }
    };
    recorrer(raiz);
    const con = ts.filter((p) => /\bconsole\./.test(readFileSync(p, 'utf8')));
    expect(con, 'usa Logger de Nest, no console').toEqual([]);
  });
});

