import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { User } from 'oidc-client-ts';
import { api } from '../api/cliente';
import { aProblema, type Problema } from '../api/errores';
import { conectarApi } from './conexion';
import { obtenerGestor, RUTA_CALLBACK, urlLogout } from './oidc';
import type { Rol } from './roles';
import { permitirReinicio, revocarToken, volverSeguro } from './seguridad';

export interface Usuario { sub: string; rol: Rol; nombre?: string; correo?: string }

export type Sesion =
  | { estado: 'cargando' }
  | { estado: 'anonimo'; modoDev: boolean; error?: string }
  | { estado: 'autenticado'; usuario: Usuario }
  | { estado: 'sin_acceso'; correo?: string }
  | { estado: 'error'; problema: Problema };

export interface SesionCtx {
  sesion: Sesion;
  iniciarSesion: (volverA?: string) => Promise<void>;
  cerrarSesion: () => Promise<void>;
  /** Solo existe en modo dev local. */
  entrarDev?: (sub: string) => Promise<void>;
  reintentar: () => void;
}

const Contexto = createContext<SesionCtx | null>(null);

export function useSesion(): SesionCtx {
  const c = useContext(Contexto);
  if (!c) throw new Error('useSesion fuera de SesionProvider');
  return c;
}

/** Rol del usuario autenticado, o null. */
export function useRol(): Rol | null {
  const { sesion } = useSesion();
  return sesion.estado === 'autenticado' ? sesion.usuario.rol : null;
}

// StrictMode monta dos veces: el código de Cognito solo se canjea una vez.
let canje: Promise<User | undefined> | null = null;

const perfil = (u: User | null | undefined) => {
  const p = u?.profile as Record<string, unknown> | undefined;
  const texto = (k: string) => (typeof p?.[k] === 'string' ? (p[k] as string) : undefined);
  return { nombre: texto('name') ?? texto('cognito:username'), correo: texto('email') };
};

export function SesionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [sesion, setSesion] = useState<Sesion>({ estado: 'cargando' });
  const modoDev = import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev';
  const tokenDevRef = useRef<string | null>(null);
  const reiniciando = useRef(false);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  const iniciarSesion = useCallback(async (volverA?: string) => {
    if (import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev') { setSesion({ estado: 'anonimo', modoDev: true }); return; }
    try {
      await obtenerGestor().signinRedirect({ state: { volver: volverA ?? (pathRef.current.startsWith('/admin/callback') ? '/admin' : pathRef.current) } });
    } catch (e) {
      setSesion({ estado: 'anonimo', modoDev: false, error: e instanceof Error ? e.message : 'Error al iniciar sesión' });
    }
  }, []);

  const cargarYo = useCallback(async (u?: User | null) => {
    setSesion({ estado: 'cargando' });
    try {
      const { data, error, response } = await api.GET('/api/v1/yo');
      if (data) {
        setSesion({ estado: 'autenticado', usuario: { sub: data.sub, rol: data.rol, ...perfil(u) } });
      } else if (response.status === 401) {
        reiniciarRef.current();
      } else if (response.status === 403) {
        setSesion({ estado: 'sin_acceso', correo: perfil(u).correo });
      } else {
        setSesion({ estado: 'error', problema: aProblema(error ?? response) });
      }
    } catch (e) {
      setSesion({ estado: 'error', problema: aProblema(e) });
    }
  }, []);

  const reiniciar = useCallback(() => {
    if (reiniciando.current) return;
    reiniciando.current = true;
    tokenDevRef.current = null;
    if (import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev') {
      setSesion({ estado: 'anonimo', modoDev: true });
      reiniciando.current = false;
      return;
    }
    if (!permitirReinicio()) {
      setSesion({ estado: 'error', problema: aProblema(new Error('La sesión se reinició demasiadas veces seguidas. Cierra sesión y vuelve a entrar.')) });
      reiniciando.current = false;
      return;
    }
    obtenerGestor().removeUser().catch(() => {}).then(() => iniciarSesion(pathRef.current)).finally(() => { reiniciando.current = false; });
  }, [iniciarSesion]);
  const reiniciarRef = useRef(reiniciar);
  reiniciarRef.current = reiniciar;

  // Conexión con el cliente de la API.
  useEffect(() => {
    conectarApi({
      token: async () => {
        if (tokenDevRef.current) return tokenDevRef.current;
        if (import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev') return null;
        const u = await obtenerGestor().getUser();
        return u && !u.expired ? u.access_token : null;
      },
      reiniciar: () => reiniciarRef.current(),
    });
  }, []);

  const arrancar = useCallback(async () => {
    if (import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev') { setSesion({ estado: 'anonimo', modoDev: true }); return; }
    try {
      const gestor = obtenerGestor();
      if (pathRef.current.startsWith(RUTA_CALLBACK)) {
        canje ??= gestor.signinCallback();
        const u = await canje;
        canje = null;
        const volver = volverSeguro((u?.state as { volver?: unknown } | undefined)?.volver);
        navigate(volver, { replace: true });
        await cargarYo(u);
        return;
      }
      const u = await gestor.getUser();
      if (!u || u.expired) { await iniciarSesion(pathRef.current); return; }
      await cargarYo(u);
    } catch (e) {
      canje = null;
      setSesion({ estado: 'anonimo', modoDev: false, error: e instanceof Error ? e.message : 'Error de autenticación' });
    }
  }, [cargarYo, iniciarSesion, navigate]);

  useEffect(() => {
    void arrancar();
    if (import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev') return;
    let gestor: ReturnType<typeof obtenerGestor> | null = null;
    try { gestor = obtenerGestor(); } catch { return; }
    const alError = () => reiniciarRef.current();
    gestor.events.addSilentRenewError(alError);
    return () => gestor?.events.removeSilentRenewError(alError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cerrarSesion = useCallback(async () => {
    tokenDevRef.current = null;
    if (import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev') { setSesion({ estado: 'anonimo', modoDev: true }); return; }
    const gestor = obtenerGestor();
    const u = await gestor.getUser().catch(() => null);
    await revocarToken(
      u?.refresh_token,
      (import.meta.env.VITE_COGNITO_DOMAIN as string | undefined) ?? '',
      (import.meta.env.VITE_COGNITO_CLIENT_ID as string | undefined) ?? '',
    );
    await gestor.removeUser().catch(() => {});
    window.location.assign(urlLogout());
  }, []);

  const entrarDev = useCallback(async (sub: string) => {
    if (import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev') {
      const { tokenDev } = await import('./dev');
      tokenDevRef.current = tokenDev(sub);
      await cargarYo(null);
    }
  }, [cargarYo]);

  const reintentar = useCallback(() => { void (tokenDevRef.current ? cargarYo(null) : arrancar()); }, [arrancar, cargarYo]);

  const valor = useMemo<SesionCtx>(
    () => ({ sesion, iniciarSesion, cerrarSesion, reintentar, entrarDev: modoDev ? entrarDev : undefined }),
    [sesion, iniciarSesion, cerrarSesion, reintentar, entrarDev, modoDev],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
