// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import ConRol from './ConRol';
import { useFiltrosUrl } from './useFiltrosUrl';
import { rolTiene } from '../../../lib/auth/roles';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root | null = null;
let el: HTMLElement;
const montar = async (nodo: ReactNode) => {
  el = document.createElement('div');
  raiz = createRoot(el);
  await act(async () => { raiz!.render(nodo); });
};
afterEach(() => { act(() => raiz?.unmount()); raiz = null; });

describe('rolTiene', () => {
  it('respeta la jerarquía', () => {
    expect(rolTiene('personal', 'admin')).toBe(false);
    expect(rolTiene('dueno', 'admin')).toBe(true);
    expect(rolTiene('guia', 'personal')).toBe(false);
  });
});

describe('useFiltrosUrl', () => {
  let api: ReturnType<typeof useFiltrosUrl<'estado' | 'q'>>;
  let ubicacion = '';
  function Sonda() { api = useFiltrosUrl(['estado', 'q'] as const); ubicacion = useLocation().search; return null; }

  it('lee de la URL, escribe, borra vacíos y descarta el cursor', async () => {
    await montar(createElement(MemoryRouter, { initialEntries: ['/x?estado=pagada&cursor=abc&otro=1'] }, createElement(Sonda)));
    expect(api.filtros).toEqual({ estado: 'pagada', q: '' });
    await act(async () => api.setFiltros({ q: 'ana', estado: '' }));
    expect(api.filtros).toEqual({ estado: '', q: 'ana' });
    expect(new URLSearchParams(ubicacion).get('cursor')).toBeNull();
    expect(new URLSearchParams(ubicacion).get('otro')).toBe('1');
    await act(async () => api.limpiar());
    expect(ubicacion).toBe('?otro=1');
  });
});

describe('ConRol', () => {
  // ConRol lee useRol(); se prueba con un contexto simulado mediante vi.mock del módulo.
  it('oculta por rol', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    vi.doMock('../../../lib/auth/SesionProvider', () => ({ useRol: () => 'personal' }));
    const { default: ConRolMock } = await import('./ConRol');
    await montar(createElement('div', null,
      createElement(ConRolMock, { minimo: 'admin', fallback: createElement('i', null, 'no') }, createElement('b', null, 'admin')),
      createElement(ConRolMock, { minimo: 'personal' }, createElement('b', null, 'personal')),
      createElement(ConRolMock, { roles: ['dueno'] }, createElement('b', null, 'dueno')),
    ));
    expect(el.textContent).toBe('nopersonal');
    vi.doUnmock('../../../lib/auth/SesionProvider');
  });
  it('exporta el componente', () => { expect(ConRol).toBeTypeOf('function'); });
});
