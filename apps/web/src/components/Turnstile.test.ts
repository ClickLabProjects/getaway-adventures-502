import { describe, expect, it, vi } from 'vitest';
import { ACCION_TURNSTILE } from '@ga/contratos';
import { montarWidget } from './Turnstile';

describe('montarWidget', () => {
  it('pasa la acción de Turnstile, la sitekey y el idioma a render', () => {
    const render = vi.fn((..._a: unknown[]) => 'w1');
    const api = { render, reset: vi.fn(), remove: vi.fn() };
    const onToken = vi.fn();
    const id = montarWidget(api, document.createElement('div'), 'es', { onToken }, 'clave-x');
    expect(id).toBe('w1');
    const opts = render.mock.calls[0][1] as Record<string, unknown>;
    expect(opts.action).toBe(ACCION_TURNSTILE);
    expect(opts.sitekey).toBe('clave-x');
    expect(opts.language).toBe('es');
  });

  it('entrega el token y lo anula al expirar o fallar', () => {
    const render = vi.fn((..._a: unknown[]) => 'w1');
    const onToken = vi.fn();
    const onFalla = vi.fn();
    montarWidget({ render, reset: vi.fn(), remove: vi.fn() }, document.createElement('div'), 'en', { onToken, onFalla }, 'k');
    const o = render.mock.calls[0][1] as Record<string, (x?: string) => void>;
    o.callback('tok');
    o['expired-callback']();
    o['error-callback']();
    expect(onToken.mock.calls.map((c) => c[0])).toEqual(['tok', null, null]);
    expect(onFalla).toHaveBeenCalledOnce();
  });
});
