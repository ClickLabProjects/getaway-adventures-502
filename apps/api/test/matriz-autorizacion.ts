import type { Rol } from '../src/plataforma/auth/decoradores';

/**
 * Matriz de autorización: toda ruta que NO sea @Publico() debe estar aquí con los roles
 * que pueden usarla. La prueba `matriz-autorizacion.test.ts` falla si falta alguna
 * (o si lo declarado aquí no coincide con @Roles).
 * Clave: "MÉTODO /ruta completa".
 */
export const MATRIZ_AUTORIZACION: Record<string, Rol[]> = {
  'GET /api/v1/yo': ['dueno', 'admin', 'personal', 'guia'],
  // panel-catalogo
  'GET /api/v1/panel/tours': ['dueno', 'admin', 'personal'],
  'GET /api/v1/panel/tours/:id': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/tours': ['dueno', 'admin'],
  'PATCH /api/v1/panel/tours/:id': ['dueno', 'admin'],
  'GET /api/v1/panel/tours/:id/salidas': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/tours/:id/salidas/generar': ['dueno', 'admin', 'personal'],
  'PATCH /api/v1/panel/salidas/:id': ['dueno', 'admin', 'personal'],
  // panel-promociones
  'GET /api/v1/panel/promociones': ['dueno', 'admin', 'personal'],
  'GET /api/v1/panel/promociones/:id': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/promociones': ['dueno', 'admin'],
  'PATCH /api/v1/panel/promociones/:id': ['dueno', 'admin'],
  // panel-reservas, pagos, clientes, dashboard, panel-config
  'GET /api/v1/panel/reservas': ['dueno', 'admin', 'personal'],
  'GET /api/v1/panel/reservas/export.csv': ['dueno', 'admin'],
  'GET /api/v1/panel/reservas/:id': ['dueno', 'admin', 'personal'],
  'GET /api/v1/panel/salidas/:id/viajeros': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/reservas': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/reservas/:id/confirmar': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/reservas/:id/cancelar': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/reservas/:id/reactivar': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/reservas/:id/cambiar-salida': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/reservas/:id/personas': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/reservas/:id/cortesia': ['dueno'],
  'POST /api/v1/panel/reservas/:id/pagos': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/pagos/:id/anular': ['dueno', 'admin'],
  'POST /api/v1/panel/reservas/:id/reembolsos': ['dueno', 'admin'],
  'GET /api/v1/panel/reservas/:id/pagos': ['dueno', 'admin', 'personal'],
  'GET /api/v1/panel/clientes': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/clientes/consentimiento': ['dueno', 'admin', 'personal'],
  'POST /api/v1/panel/clientes/anonimizar': ['dueno'],
  'GET /api/v1/panel/clientes/export.csv': ['dueno', 'admin'],
  'GET /api/v1/panel/dashboard/ocupacion': ['dueno', 'admin', 'personal'],
  'GET /api/v1/panel/dashboard/ventas': ['dueno', 'admin'],
  'GET /api/v1/panel/configuracion': ['dueno', 'admin'],
  'GET /api/v1/panel/configuracion/historial': ['dueno', 'admin'],
  'GET /api/v1/panel/usuarios': ['dueno'],
  'POST /api/v1/panel/usuarios/:sub/desactivar': ['dueno'],
  'POST /api/v1/panel/imagenes/subida': ['dueno', 'admin'],
};

/** Rutas públicas conocidas (sin token). `rutas-publicas.test.ts` comprueba que sean @Publico() y que no haya otras. */
export const RUTAS_PUBLICAS: string[] = [
  'GET /api/v1/tours',
  'GET /api/v1/tours/:slug',
  'GET /api/v1/tours/:slug/salidas',
  'GET /api/v1/promociones',
  'POST /api/v1/promociones/validar',
  'POST /api/v1/reservaciones',
];
