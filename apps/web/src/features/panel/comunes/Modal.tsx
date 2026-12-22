import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  titulo: string;
  onCerrar: () => void;
  /** El formulario tiene cambios sin guardar: Escape pide confirmación antes de cerrar. */
  sucio?: boolean;
  children: ReactNode;
}

export const AVISO_SUCIO = 'Hay cambios sin guardar. ¿Cerrar y descartarlos?';

const FOCALIZABLES = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/**
 * Diálogo modal accesible: role=dialog, en portal, resto de la página `inert`, scroll del body bloqueado,
 * foco al abrir y al cerrar, Tab atrapado y Escape (con confirmación si `sucio`). No cierra con clic en el fondo.
 */
export default function Modal({ titulo, onCerrar, sucio = false, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const fondoRef = useRef<HTMLDivElement>(null);
  const idTitulo = useId();
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  const sucioRef = useRef(sucio);
  sucioRef.current = sucio;

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const inertes: Element[] = [];
    for (const hijo of Array.from(document.body.children)) {
      if (hijo === fondoRef.current || hijo.hasAttribute('inert')) continue;
      hijo.setAttribute('inert', '');
      inertes.push(hijo);
    }
    const foco = () => [...(ref.current?.querySelectorAll<HTMLElement>(FOCALIZABLES) ?? [])]
      .filter((x) => !(x as HTMLButtonElement).disabled);
    foco()[0]?.focus();
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (sucioRef.current && !window.confirm(AVISO_SUCIO)) return;
        cerrarRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const el = foco();
      if (!el.length) return;
      const [primero, ultimo] = [el[0], el[el.length - 1]];
      if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
    };
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('keydown', alTecla);
      document.body.style.overflow = overflow;
      inertes.forEach((h) => h.removeAttribute('inert'));
      if (previo?.isConnected) previo.focus?.();
      else {
        const h2 = document.querySelector<HTMLElement>('h2');
        if (h2) { h2.tabIndex = -1; h2.focus(); }
      }
    };
  }, []);

  return createPortal(
    <div ref={fondoRef} className="panel-modal-fondo">
      <div ref={ref} className="panel-modal card" role="dialog" aria-modal="true" aria-labelledby={idTitulo}>
        <h3 id={idTitulo}>{titulo}</h3>
        {children}
      </div>
    </div>,
    document.body,
  );
}
