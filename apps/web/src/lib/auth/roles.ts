export type Rol = 'dueno' | 'admin' | 'personal' | 'guia';

const NIVEL: Record<Rol, number> = { guia: 0, personal: 1, admin: 2, dueno: 3 };

/** true si `rol` es `minimo` o superior (P+ = personal o más). */
export const rolTiene = (rol: Rol, minimo: Rol): boolean => NIVEL[rol] >= NIVEL[minimo];
