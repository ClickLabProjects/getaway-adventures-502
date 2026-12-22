// Textos del panel (el panel va en español). No usa lib/i18n.tsx.
export const ES = {
  cargando: 'Cargando…',
  reintentar: 'Reintentar',
  cancelar: 'Cancelar',
  confirmar: 'Confirmar',
  cargarMas: 'Cargar más',
  sinResultados: 'No hay resultados.',
  motivo: 'Motivo',
  nota: 'Nota',
  notaObligatoria: 'La nota es obligatoria para este motivo.',
  elegirMotivo: 'Elige un motivo',
  sinAcceso: 'Sin acceso al panel',
  sinAccesoTexto: 'Tu cuenta no tiene permiso para usar el panel. Pide al dueño que te asigne un rol.',
  sinPermiso: 'No tienes permiso para ver esta sección.',
  cerrarSesion: 'Cerrar sesión',
  iniciarSesion: 'Iniciar sesión',
  redirigiendo: 'Redirigiendo al inicio de sesión…',
  errorSesion: 'No se pudo iniciar sesión',
  menu: 'Menú del panel',
  proximamente: 'Esta pantalla se construye en otro encargo.',
  roles: { dueno: 'Dueño', admin: 'Administrador', personal: 'Personal', guia: 'Guía' },
  estados: { pendiente: 'Pendiente', confirmada: 'Confirmada', pagada: 'Pagada', cancelada: 'Cancelada', vencida: 'Vencida' },
  secciones: {
    reservas: 'Reservas', salidas: 'Salidas', tours: 'Tours', promociones: 'Promociones', clientes: 'Clientes',
    dashboard: 'Dashboard', usuarios: 'Usuarios', configuracion: 'Configuración',
  },
} as const;

export type ClaveSimple = { [K in keyof typeof ES]: (typeof ES)[K] extends string ? K : never }[keyof typeof ES];
export const tp = (clave: ClaveSimple): string => ES[clave];
