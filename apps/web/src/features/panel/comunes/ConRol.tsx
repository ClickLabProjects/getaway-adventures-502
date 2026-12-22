import type { ReactNode } from 'react';
import { rolTiene, type Rol } from '../../../lib/auth/roles';
import { useRol } from '../../../lib/auth/SesionProvider';

interface Props {
  /** Rol mínimo (P+ = 'personal', A+ = 'admin', D = 'dueno'). */
  minimo?: Rol;
  /** Lista exacta de roles permitidos (alternativa a `minimo`). */
  roles?: Rol[];
  fallback?: ReactNode;
  children?: ReactNode;
}

/** Oculta a quien no tenga el rol. Solo es presentación: la API es quien autoriza. */
export default function ConRol({ minimo, roles, fallback = null, children }: Props) {
  const rol = useRol();
  if (!rol) return <>{fallback}</>;
  const ok = (minimo ? rolTiene(rol, minimo) : true) && (roles ? roles.includes(rol) : true);
  return <>{ok ? children : fallback}</>;
}
