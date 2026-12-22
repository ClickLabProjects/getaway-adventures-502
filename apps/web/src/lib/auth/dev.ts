// Solo se importa con import() detrás de `import.meta.env.DEV && VITE_AUTH_MODO === 'dev'`; no debe llegar al build.
import type { Rol } from './roles';

export const USUARIOS_DEV: { sub: string; rol: Rol; etiqueta: string }[] = [
  { sub: 'dev-dueno', rol: 'dueno', etiqueta: 'Dueño' },
  { sub: 'dev-admin', rol: 'admin', etiqueta: 'Administrador' },
  { sub: 'dev-personal', rol: 'personal', etiqueta: 'Personal' },
  { sub: 'dev-guia', rol: 'guia', etiqueta: 'Guía' },
];

export const tokenDev = (sub: string): string => `dev.${sub}`;
