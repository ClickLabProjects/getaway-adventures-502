// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { SesionProvider, useSesion, type SesionCtx } from './SesionProvider';
import { conectarApi } from './conexion';
import { mwAuth } from '../api/cliente';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
let ctx: SesionCtx | null = null;
function Sonda() { ctx = useSesion(); return null; }

async function montar() {
  const el = document.createElement('div');
  raiz = createRoot(el);
  await act(async () => {
    raiz!.render(createElement(MemoryRouter, { initialEntries: ['/admin'] }, createElement(SesionProvider, null, createElement(Sonda))));
  });
}

afterEach(() => {
  act(() => raiz?.unmount());
  raiz = null; ctx = null;
  vi.unstubAllEnvs(); vi.unstubAllGlobals();
});

describe('useSesion en modo dev', () => {
  it('arranca anónimo con selector y entra con el token dev.<sub>', async () => {
    vi.stubEnv('VITE_AUTH_MODO', 'dev');
    const fetchMock = vi.fn(async (_req: Request) => new Response(JSON.stringify({ sub: 'dev-admin', rol: 'admin' }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await montar();
    expect(ctx!.sesion).toEqual({ estado: 'anonimo', modoDev: true });
    expect(ctx!.entrarDev).toBeTypeOf('function');

    await act(async () => { await ctx!.entrarDev!('dev-admin'); });
    expect(fetchMock).toHaveBeenCalledOnce();
    const req = fetchMock.mock.calls[0][0] as Request;
    expect(new URL(req.url).pathname).toBe('/api/v1/yo');
    expect(req.headers.get('Authorization')).toBe('Bearer dev.dev-admin');
    expect(ctx!.sesion).toMatchObject({ estado: 'autenticado', usuario: { sub: 'dev-admin', rol: 'admin' } });
  });

  it('403 de /yo deja la sesión en sin_acceso', async () => {
    vi.stubEnv('VITE_AUTH_MODO', 'dev');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status: 403, code: 'GA_SIN_PERMISO' }), { status: 403, headers: { 'content-type': 'application/problem+json' } })));
    await montar();
    await act(async () => { await ctx!.entrarDev!('dev-guia'); });
    expect(ctx!.sesion.estado).toBe('sin_acceso');
  });
});

describe('401 en el panel', () => {
  it('llama a reiniciar sesión', async () => {
    const reiniciar = vi.fn();
    conectarApi({ token: () => 'x', reiniciar });
    await mwAuth.onResponse!({ request: new Request('http://api.test/api/v1/panel/reservas'), response: new Response(null, { status: 401 }) } as never);
    expect(reiniciar).toHaveBeenCalledOnce();
  });

  it('en modo dev vuelve al selector', async () => {
    vi.stubEnv('VITE_AUTH_MODO', 'dev');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ sub: 'dev-admin', rol: 'admin' }), { status: 200, headers: { 'content-type': 'application/json' } })));
    await montar();
    await act(async () => { await ctx!.entrarDev!('dev-admin'); });
    expect(ctx!.sesion.estado).toBe('autenticado');
    await mwAuth.onResponse!({ request: new Request('http://api.test/api/v1/panel/reservas'), response: new Response(null, { status: 401 }) } as never);
    await act(async () => {});
    expect(ctx!.sesion).toEqual({ estado: 'anonimo', modoDev: true });
  });
});
