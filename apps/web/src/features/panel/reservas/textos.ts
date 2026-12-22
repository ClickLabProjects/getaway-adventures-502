// Textos y catálogos de las pantallas de reservas (el panel va en español).
export const MOTIVOS_CANCELACION = [
  { valor: 'cliente_pidio', etiqueta: 'El cliente lo pidió' },
  { valor: 'no_pago', etiqueta: 'No pagó' },
  { valor: 'clima_volcan', etiqueta: 'Clima o volcán' },
  { valor: 'agencia_cancelo', etiqueta: 'La agencia canceló' },
  { valor: 'duplicada', etiqueta: 'Reserva duplicada' },
  { valor: 'falsa', etiqueta: 'Reserva falsa' },
  { valor: 'otro', etiqueta: 'Otro (nota obligatoria)' },
] as const;

export const METODOS_PAGO = [
  { valor: 'efectivo_q', etiqueta: 'Efectivo (Q)' },
  { valor: 'efectivo_usd', etiqueta: 'Efectivo (USD)' },
  { valor: 'transferencia', etiqueta: 'Transferencia' },
  { valor: 'deposito', etiqueta: 'Depósito' },
  { valor: 'tarjeta_oficina', etiqueta: 'Tarjeta en oficina' },
  { valor: 'enlace_pago', etiqueta: 'Enlace de pago' },
] as const;

export const METODOS_REEMBOLSO = METODOS_PAGO.filter((m) => m.valor !== 'efectivo_usd');

export const ORIGENES = [
  { valor: 'whatsapp', etiqueta: 'WhatsApp' },
  { valor: 'instagram', etiqueta: 'Instagram' },
  { valor: 'oficina', etiqueta: 'Oficina' },
  { valor: 'telefono', etiqueta: 'Teléfono' },
] as const;

export const ETIQUETA_ORIGEN: Record<string, string> = { web: 'Web', ...Object.fromEntries(ORIGENES.map((o) => [o.valor, o.etiqueta])) };
export const ETIQUETA_METODO: Record<string, string> = Object.fromEntries(METODOS_PAGO.map((m) => [m.valor, m.etiqueta]));
export const ETIQUETA_MOTIVO: Record<string, string> = Object.fromEntries(MOTIVOS_CANCELACION.map((m) => [m.valor, m.etiqueta]));

export const ESTADO_PAGO: Record<string, string> = { sin_pago: 'Sin pago', parcial: 'Pago parcial', pagado: 'Pagado' };
export const TIPO_PAGO: Record<string, string> = { pago: 'Pago', reembolso: 'Reembolso', anulacion: 'Anulación' };

export const ETIQUETA_ACCION: Record<string, string> = {
  crear: 'Reserva creada', confirmar: 'Confirmada', cancelar: 'Cancelada', reactivar: 'Reactivada',
  cambiar_salida: 'Cambio de salida', cambiar_personas: 'Cambio de personas', cortesia: 'Cortesía',
  pagar: 'Pagada por completo', reabrir_saldo: 'Saldo reabierto (vuelve a confirmada)', vencer: 'Vencida',
  anonimizar: 'Datos anonimizados', editar: 'Edición',
};

export const VISTAS = [
  { valor: '', etiqueta: 'Todas' },
  { valor: 'por_confirmar', etiqueta: 'Por confirmar' },
  { valor: 'esperando_anticipo', etiqueta: 'Esperando anticipo' },
] as const;

export const T = {
  tituloLista: 'Reservas',
  nueva: 'Nueva reserva',
  exportar: 'Exportar CSV',
  buscar: 'Buscar (código, nombre, correo o teléfono)',
  estado: 'Estado',
  tour: 'Tour',
  todos: 'Todos',
  desde: 'Salida desde',
  hasta: 'Salida hasta',
  limpiar: 'Limpiar filtros',
  vistas: 'Vistas de reservas',
  vacioLista: 'No hay reservas con estos filtros.',
  volver: 'Volver a reservas',
  guardar: 'Guardar',
} as const;
