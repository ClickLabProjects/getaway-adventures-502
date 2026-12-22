/** Solo se vuelve a rutas internas del panel: evita redirecciones abiertas desde el `state` de OIDC. */
export function volverSeguro(volver: unknown): string {
  return typeof volver === 'string' && /^\/admin(\/|$)/.test(volver) && !volver.includes('//') && !volver.includes('\\') ? volver : '/admin';
}

const CLAVE_REINICIOS = 'ga.reinicios401';
export const MAX_REINICIOS = 2;
export const VENTANA_MS = 60_000;

/** Registra un reinicio por 401 y dice si aún se permite (máximo 2 en 60 s, contados en sessionStorage). */
export function permitirReinicio(almacen: Pick<Storage, 'getItem' | 'setItem'> = window.sessionStorage, ahora = Date.now()): boolean {
  let marcas: number[] = [];
  try {
    const crudo = JSON.parse(almacen.getItem(CLAVE_REINICIOS) ?? '[]') as unknown;
    if (Array.isArray(crudo)) marcas = crudo.filter((n): n is number => typeof n === 'number' && ahora - n < VENTANA_MS);
  } catch { /* contador ilegible: se reinicia */ }
  if (marcas.length >= MAX_REINICIOS) return false;
  marcas.push(ahora);
  try { almacen.setItem(CLAVE_REINICIOS, JSON.stringify(marcas)); } catch { /* sin storage: se permite */ }
  return true;
}

/** Revoca el refresh token en Cognito; si falla, el logout sigue igual. */
export async function revocarToken(token: string | undefined, dominio: string, clientId: string, f: typeof fetch = fetch): Promise<void> {
  if (!token || !dominio) return;
  const host = dominio.replace(/^https?:\/\//, '').replace(/\/$/, '');
  try {
    await f(`https://${host}/oauth2/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token, client_id: clientId }),
    });
  } catch { /* se ignora */ }
}
