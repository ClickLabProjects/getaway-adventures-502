import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props { titulo: string; onCerrar: () => void; children: ReactNode }

/** Diálogo modal accesible: role=dialog, foco al abrir y al cerrar, Escape y Tab atrapado. */
export default function Modal({ titulo, onCerrar, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const idTitulo = useId();
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const foco = () => ref.current?.querySelectorAll<HTMLElement>('button, input, select, textarea, [href]') ?? [];
    foco()[0]?.focus();
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { cerrarRef.current(); return; }
      if (e.key !== 'Tab') return;
      const el = [...foco()].filter((x) => !(x as HTMLButtonElement).disabled);
      if (!el.length) return;
      const [primero, ultimo] = [el[0], el[el.length - 1]];
      if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
    };
    document.addEventListener('keydown', alTecla);
    return () => { document.removeEventListener('keydown', alTecla); previo?.focus?.(); };
  }, []);

  return (
    <div className="panel-modal-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div ref={ref} className="panel-modal card" role="dialog" aria-modal="true" aria-labelledby={idTitulo}>
        <h3 id={idTitulo}>{titulo}</h3>
        {children}
      </div>
    </div>
  );
}
