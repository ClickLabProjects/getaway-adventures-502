import { setAlNoAutorizado, setProveedorToken } from '../api/cliente';

/** Conecta el cliente de la API con la sesión: token en cada petición y 401 → reiniciar sesión. */
export function conectarApi(opts: { token: () => string | null | Promise<string | null>; reiniciar: () => void }): void {
  setProveedorToken(opts.token);
  setAlNoAutorizado(opts.reiniciar);
}
