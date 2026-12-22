import { useEffect } from 'react';

export const AVISO_SALIR = 'Hay cambios sin guardar. ¿Salir de todos modos?';

/**
 * Avisa antes de perder cambios: cierre o recarga de la pestaña (`beforeunload`) y clics en enlaces internos.
 * La app usa BrowserRouter (sin router de datos), así que `useBlocker` no está disponible.
 */
export function useAvisoSinGuardar(sucio: boolean): void {
  useEffect(() => {
    if (!sucio) return;
    const alSalir = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    const alClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      if (a.origin !== window.location.origin) return;
      if (!window.confirm(AVISO_SALIR)) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('beforeunload', alSalir);
    document.addEventListener('click', alClic, true);
    return () => { window.removeEventListener('beforeunload', alSalir); document.removeEventListener('click', alClic, true); };
  }, [sucio]);
}
