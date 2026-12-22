import { describe, expect, it } from 'vitest';
import { crearApp, dbSimulada } from './ayudas';
import { MATRIZ_AUTORIZACION } from './matriz-autorizacion';

// Respuesta real de la guarda por ruta: sin token 401; guía y usuario sin rol 403; un rol permitido no recibe 401/403.
const ID = '00000000-0000-4000-8000-000000000000';
const rutas = Object.entries(MATRIZ_AUTORIZACION).map(([clave, roles]) => {
  const [metodo, ruta] = clave.split(' ') as [string, string];
  return { clave, metodo, url: ruta.replace(/:\w+/g, ID), roles };
});
const panel = rutas.filter((r) => r.url.includes('/panel/'));

describe('matriz de autorización: respuestas reales', () => {
  it('declara rutas del panel', () => expect(panel.length).toBeGreaterThanOrEqual(36));

  it('sin token 401; guía 403; autenticado sin rol 403; rol permitido nunca 401/403', async () => {
    const app = await crearApp({
      db: dbSimulada,
      roles: { 'u-dueno': 'dueno', 'u-admin': 'admin', 'u-personal': 'personal', 'u-guia': 'guia' },
    });
    try {
      const pedir = (r: (typeof rutas)[number], sub?: string) =>
        app.inject({
          method: r.metodo as 'GET' | 'POST' | 'PATCH',
          url: r.url,
          headers: { ...(sub ? { authorization: `Bearer valido:${sub}` } : {}), 'content-type': 'application/json' },
          payload: r.metodo === 'GET' ? undefined : {},
        });
      for (const r of panel) {
        expect((await pedir(r)).statusCode, `${r.clave} sin token`).toBe(401);
        expect((await pedir(r, 'u-guia')).statusCode, `${r.clave} guía`).toBe(403);
        expect((await pedir(r, 'u-sin-rol')).statusCode, `${r.clave} sin rol`).toBe(403);
        for (const rol of ['dueno', 'admin', 'personal'] as const) {
          const s = (await pedir(r, `u-${rol}`)).statusCode;
          if (r.roles.includes(rol)) expect([401, 403, 500], `${r.clave} ${rol} debería pasar la guarda sin 500`).not.toContain(s);
          else expect(s, `${r.clave} ${rol} debería ser 403`).toBe(403);
        }
      }
    } finally {
      await app.close();
    }
  });
});
