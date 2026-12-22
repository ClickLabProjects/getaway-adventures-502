import { describe, expect, it, vi } from 'vitest';
import { permitirReinicio, revocarToken, volverSeguro } from './seguridad';

const memoria = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe('volverSeguro', () => {
  it('acepta rutas del panel', () => {
    expect(volverSeguro('/admin')).toBe('/admin');
    expect(volverSeguro('/admin/reservas?x=1')).toBe('/admin/reservas?x=1');
  });
  it('rechaza todo lo demás', () => {
    for (const v of ['https://evil.com', '//evil.com', '/adminx', '/admin//evil.com', '/otra', undefined, 5]) expect(volverSeguro(v)).toBe('/admin');
  });
});

describe('permitirReinicio', () => {
  it('permite 2 en 60 s y bloquea el tercero', () => {
    const a = memoria();
    expect(permitirReinicio(a, 1000)).toBe(true);
    expect(permitirReinicio(a, 2000)).toBe(true);
    expect(permitirReinicio(a, 3000)).toBe(false);
  });
  it('vuelve a permitir pasada la ventana', () => {
    const a = memoria();
    permitirReinicio(a, 0); permitirReinicio(a, 1);
    expect(permitirReinicio(a, 61_000)).toBe(true);
  });
});

describe('revocarToken', () => {
  it('envía token y client_id en form-urlencoded', async () => {
    const f = vi.fn(async () => new Response(null, { status: 200 }));
    await revocarToken('rt', 'https://d.auth.test/', 'cid', f as never);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://d.auth.test/oauth2/revoke');
    expect(String(init.body)).toBe('token=rt&client_id=cid');
  });
  it('no lanza si falla', async () => {
    await expect(revocarToken('rt', 'd', 'c', (async () => { throw new Error('red'); }) as never)).resolves.toBeUndefined();
  });
});
