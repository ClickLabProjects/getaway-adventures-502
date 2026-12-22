export const T = {
  titulo: 'Usuarios',
  subtitulo: 'Personas con acceso al panel.',
  nota: 'Las altas las hace el equipo técnico.',
  vacio: 'No hay usuarios.',
  cols: { correo: 'Correo', rol: 'Rol', estado: 'Estado', creado: 'Creado', acciones: 'Acciones' },
  activo: 'Activo',
  inactivo: 'Desactivado',
  tu: 'Tú',
  desactivar: 'Desactivar',
  confirmarTitulo: 'Desactivar usuario',
  confirmarTexto: (c: string) => `${c} ya no podrá entrar al panel. Para volver a activarlo hay que pedirlo al equipo técnico.`,
  ultimoDueno: 'No puedes quitar al último dueño.',
};
