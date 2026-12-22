import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from '@ga/contratos';
import { aProblema, esProblema } from './errores';

// Las rutas del contrato ya incluyen el prefijo /api/v1; la base es solo el origen
// ('' = mismo origen, con proxy de Vite en local).
export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
export const TIMEOUT_MS = 15_000;

let proveedorToken: () => string | null | Promise<string | null> = () => null;
let alNoAutorizado: () => void = () => {};

export const setProveedorToken = (fn: () => string | null | Promise<string | null>) => { proveedorToken = fn; };
export const setAlNoAutorizado = (fn: () => void) => { alNoAutorizado = fn; };

export const mwAuth: Middleware = {
  async onRequest({ request }) {
    const token = await proveedorToken();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    return request;
  },
  onResponse({ request, response }) {
    if (response.status === 401 && new URL(request.url, 'http://x').pathname.includes('/panel')) alNoAutorizado();
    return response;
  },
};

/** Fetch con timeout de 15 s. Se resuelve en cada llamada para poder simular fetch en pruebas. */
const fetchConTimeout = (input: Request | string | URL, init?: RequestInit) => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  if (input instanceof Request) {
    const señal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
    return fetch(new Request(input, { signal: señal }));
  }
  return fetch(input, { ...init, signal: timeout });
};

export const api = createClient<paths>({ baseUrl: API_URL, fetch: fetchConTimeout });
api.use(mwAuth);

/** Descarga un CSV (con Bearer) y lo entrega al navegador. Lanza Problema si falla. */
export async function descargarCsv(ruta: string, params: Record<string, string | number | boolean | null | undefined>, nombreArchivo: string): Promise<void> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const url = `${API_URL}${ruta}${qs.size ? `?${qs}` : ''}`;
  const token = await proveedorToken();
  let res: Response;
  try {
    res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(TIMEOUT_MS * 4) });
  } catch (e) {
    throw aProblema(e);
  }
  if (!res.ok) {
    if (res.status === 401 && ruta.includes('/panel')) alNoAutorizado();
    const cuerpo: unknown = await res.json().catch(() => null);
    throw esProblema(cuerpo) ? cuerpo : aProblema(res);
  }
  const blob = await res.blob();
  const enlace = document.createElement('a');
  const objeto = URL.createObjectURL(blob);
  enlace.href = objeto;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(objeto);
}
