// Lógica pura de salidas: agrupar por fecha y horario. Sin React.
export interface SalidaPublica {
  id: string;
  fecha: string; // 'YYYY-MM-DD'
  hora: string; // 'HH:MM'
  cupo: number;
  disponibles: number;
  precio_q: number;
}

export interface DiaSalidas {
  fecha: string;
  /** Salidas del día ordenadas por hora. */
  salidas: SalidaPublica[];
  /** Suma de lugares libres del día. */
  disponibles: number;
  agotado: boolean;
  /** Más de un horario ese día: hay que elegir horario con chips. */
  requiereHorario: boolean;
}

/** Agrupa por fecha (ascendente) y ordena los horarios de cada día. */
export function agruparPorFecha(salidas: SalidaPublica[]): DiaSalidas[] {
  const porFecha = new Map<string, SalidaPublica[]>();
  for (const s of salidas) {
    const lista = porFecha.get(s.fecha);
    if (lista) lista.push(s);
    else porFecha.set(s.fecha, [s]);
  }
  return [...porFecha.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([fecha, lista]) => {
      const ordenadas = [...lista].sort((a, b) => (a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : 0));
      const disponibles = ordenadas.reduce((n, s) => n + Math.max(0, s.disponibles), 0);
      return { fecha, salidas: ordenadas, disponibles, agotado: disponibles <= 0, requiereHorario: ordenadas.length > 1 };
    });
}

/**
 * Salida que queda elegida al tocar una fecha: la única del día, o ninguna si hay que elegir horario.
 * Si solo una de varias tiene cupo no se elige sola: el turista debe ver el horario.
 */
export function salidaAutomatica(dia: DiaSalidas | undefined): SalidaPublica | undefined {
  if (!dia || dia.requiereHorario) return undefined;
  const s = dia.salidas[0];
  return s && s.disponibles > 0 ? s : undefined;
}

/** Busca la salida elegida dentro de los días; undefined si ya no existe (p. ej. tras recargar). */
export function buscarSalida(dias: DiaSalidas[], salidaId: string): SalidaPublica | undefined {
  for (const d of dias) for (const s of d.salidas) if (s.id === salidaId) return s;
  return undefined;
}
