import { InMemoryWebStorage, UserManager, WebStorageStateStore } from 'oidc-client-ts';

const base = (): string => `${window.location.origin}${import.meta.env.BASE_URL}`;

/** Callback registrado en Cognito: `<base>/admin/callback`. */
export const urlCallback = (): string => `${base()}admin/callback`;
export const RUTA_CALLBACK = '/admin/callback';

let gestor: UserManager | null = null;

/**
 * Los tokens viven SOLO en memoria (InMemoryWebStorage). El estado de la petición (state y code_verifier de PKCE)
 * va en sessionStorage porque tiene que sobrevivir a la ida y vuelta a Cognito; no contiene tokens.
 */
export function obtenerGestor(): UserManager {
  if (gestor) return gestor;
  const authority = import.meta.env.VITE_COGNITO_AUTHORITY as string | undefined;
  const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID as string | undefined;
  if (!authority || !clientId) throw new Error('Falta VITE_COGNITO_AUTHORITY o VITE_COGNITO_CLIENT_ID');
  gestor = new UserManager({
    authority,
    client_id: clientId,
    redirect_uri: urlCallback(),
    response_type: 'code',
    scope: 'openid email profile',
    userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    stateStore: new WebStorageStateStore({ store: window.sessionStorage }),
    automaticSilentRenew: true,
    loadUserInfo: false,
  });
  return gestor;
}

/** Cognito no expone end_session_endpoint: el logout es `https://<dominio>/logout?client_id&logout_uri`. */
export function urlLogout(): string {
  const dominio = ((import.meta.env.VITE_COGNITO_DOMAIN as string | undefined) ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const q = new URLSearchParams({ client_id: (import.meta.env.VITE_COGNITO_CLIENT_ID as string | undefined) ?? '', logout_uri: base() });
  return `https://${dominio}/logout?${q}`;
}
