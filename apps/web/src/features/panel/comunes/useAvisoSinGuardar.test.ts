// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useAvisoSinGuardar } from './useAvisoSinGuardar';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
function Sonda({ sucio }: { sucio: boolean }) { useAvisoSinGuardar(sucio); return createElement('a', { href: '/admin/tours', id: 'l' }, 'x'); }
afterEach(() => { act(() => raiz?.unmount()); raiz = null; vi.restoreAllMocks(); });

async function montar(sucio: boolean) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  raiz = createRoot(el);
  await act(async () => { raiz!.render(createElement(Sonda, { sucio })); });
  return el.querySelector('a')!;
}
const clic = (a: HTMLElement) => { const e = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }); a.dispatchEvent(e); return e; };

describe('useAvisoSinGuardar', () => {
  it('limpio: no pregunta', async () => {
    const conf = vi.spyOn(window, 'confirm');
    const a = await montar(false);
    expect(clic(a).defaultPrevented).toBe(false);
    expect(conf).not.toHaveBeenCalled();
  });
  it('sucio: pregunta y cancela la navegación si se rechaza', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const a = await montar(true);
    expect(clic(a).defaultPrevented).toBe(true);
  });
  it('sucio: deja pasar si se acepta', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const a = await montar(true);
    expect(clic(a).defaultPrevented).toBe(false);
  });
});
