import { useEffect, useRef } from 'react';

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}
declare global {
  interface Window { turnstile?: TurnstileApi }
}

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** Sitekey de prueba de Cloudflare: siempre pasa. Solo si no hay VITE_TURNSTILE_SITEKEY. */
const SITEKEY_PRUEBA = '1x00000000000000000000AA';
const SITEKEY = (import.meta.env.VITE_TURNSTILE_SITEKEY as string | undefined) || SITEKEY_PRUEBA;

let promesaScript: Promise<void> | null = null;
function cargarScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!promesaScript) {
    promesaScript = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_URL;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => { promesaScript = null; s.remove(); reject(new Error('turnstile')); };
      document.head.appendChild(s);
    });
  }
  return promesaScript;
}

interface Props {
  onToken: (token: string | null) => void;
  /** Cada vez que cambia, se pide un token nuevo (los tokens son de un solo uso). */
  reiniciar?: number;
  lang: 'en' | 'es';
  /** Se avisa si el script no cargó (bloqueador, sin red). */
  onFalla?: () => void;
}

/** Widget de Cloudflare Turnstile. El script se carga al montarlo (al abrir el formulario). */
export default function Turnstile({ onToken, reiniciar = 0, lang, onFalla }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const idWidget = useRef<string | undefined>();
  const cb = useRef({ onToken, onFalla });
  cb.current = { onToken, onFalla };

  useEffect(() => {
    let vivo = true;
    cargarScript().then(() => {
      if (!vivo || !caja.current || !window.turnstile) return;
      idWidget.current = window.turnstile.render(caja.current, {
        sitekey: SITEKEY,
        language: lang,
        callback: (tk: string) => cb.current.onToken(tk),
        'expired-callback': () => cb.current.onToken(null),
        'error-callback': () => { cb.current.onToken(null); cb.current.onFalla?.(); },
      });
    }, () => { if (vivo) cb.current.onFalla?.(); });
    return () => {
      vivo = false;
      if (idWidget.current && window.turnstile) window.turnstile.remove(idWidget.current);
      idWidget.current = undefined;
    };
  }, [lang]);

  useEffect(() => {
    if (reiniciar > 0 && idWidget.current && window.turnstile) {
      cb.current.onToken(null);
      window.turnstile.reset(idWidget.current);
    }
  }, [reiniciar]);

  return <div ref={caja} className="turnstile" />;
}
