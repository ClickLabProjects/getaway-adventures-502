import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, setAlNoAutorizado, setProveedorToken } from './cliente';
import { aProblema } from './errores';

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
// Las rutas reales vienen del contrato; aquí basta una cualquiera.
const get = (ruta: string) => (api as any).GET(ruta);

afterEach(() => { vi.unstubAllGlobals(); setProveedorToken(() => null); setAlNoAutorizado(() => {}); });

describe('cliente', () => {
  it('agrega Bearer si hay token', async () => {
    const f = vi.fn(async () => json(200));
    vi.stubGlobal('fetch', f);
    setProveedorToken(() => 'abc');
    await get('/api/v1/yo');
    expect((f.mock.calls[0] as unknown as [Request])[0].headers.get('Authorization')).toBe('Bearer abc');
  });
  it('sin token no manda Authorization', async () => {
    const f = vi.fn(async () => json(200));
    vi.stubGlobal('fetch', f);
    await get('/api/v1/yo');
    expect((f.mock.calls[0] as unknown as [Request])[0].headers.has('Authorization')).toBe(false);
  });
  it('401 en /panel llama al callback; fuera de /panel no', async () => {
    const cb = vi.fn();
    setAlNoAutorizado(cb);
    vi.stubGlobal('fetch', vi.fn(async () => json(401, { status: 401, code: 'GA_NO_AUTENTICADO' })));
    await get('/api/v1/panel/reservas');
    expect(cb).toHaveBeenCalledTimes(1);
    await get('/api/v1/yo');
    expect(cb).toHaveBeenCalledTimes(1);
  });
  it('timeout o red caída → GA_SERVICIO_NO_DISPONIBLE', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('timeout', 'TimeoutError'); }));
    const e = await get('/api/v1/yo').catch((x: unknown) => x);
    expect(aProblema(e).code).toBe('GA_SERVICIO_NO_DISPONIBLE');
  });
  it('pasa una señal de timeout al fetch', async () => {
    const f = vi.fn(async () => json(200));
    vi.stubGlobal('fetch', f);
    await get('/api/v1/yo');
    expect((f.mock.calls[0] as unknown as [Request])[0].signal).toBeInstanceOf(AbortSignal);
  });
});
