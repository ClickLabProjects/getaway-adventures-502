// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Modal from './Modal';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
let host: HTMLElement;
async function montar(sucio: boolean, onCerrar: () => void) {
  host = document.createElement('div');
  document.body.appendChild(host);
  raiz = createRoot(host);
  await act(async () => { raiz!.render(createElement(Modal, { titulo: 'T', onCerrar, sucio, children: createElement('button', null, 'ok') })); });
}
afterEach(() => { act(() => raiz?.unmount()); raiz = null; host?.remove(); vi.restoreAllMocks(); });
const escape = () => act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });

describe('Modal', () => {
  it('Escape cierra si no está sucio', async () => {
    const cerrar = vi.fn();
    await montar(false, cerrar);
    escape();
    expect(cerrar).toHaveBeenCalledOnce();
  });
  it('sucio: Escape pide confirmación', async () => {
    const cerrar = vi.fn();
    const conf = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await montar(true, cerrar);
    escape();
    expect(cerrar).not.toHaveBeenCalled();
    escape();
    expect(conf).toHaveBeenCalledTimes(2);
    expect(cerrar).toHaveBeenCalledOnce();
  });
  it('no cierra con clic en el fondo, bloquea scroll y marca inert el resto', async () => {
    const cerrar = vi.fn();
    await montar(false, cerrar);
    const fondo = document.querySelector('.panel-modal-fondo')!;
    act(() => { fondo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); fondo.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(cerrar).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe('hidden');
    expect(host.hasAttribute('inert')).toBe(true);
    act(() => raiz!.unmount()); raiz = null;
    expect(document.body.style.overflow).toBe('');
    expect(host.hasAttribute('inert')).toBe(false);
  });
});
