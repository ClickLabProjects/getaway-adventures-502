import type { Punto } from './charts/BarChart';
import { formatFecha, formatHora } from '../../../lib/formato';
import { T } from './textos';

export interface Salida {
  salida_id: string; fecha: string; hora: string | null; tour: string; unidad_cupo: 'personas' | 'vehiculos';
  cupo: number; ocupados: number; porcentaje: number;
}

export const DIAS_OPCIONES = [7, 14, 30, 60] as const;
export const PERIODOS = ['30d', '90d', '12m', 'todo'] as const;
export type Periodo = (typeof PERIODOS)[number];

export const pct = (n: number): string => `${Number.isInteger(n) ? n : n.toFixed(1)}%`;

/** Una barra por salida, en el orden que manda la API. Solo presenta: el porcentaje viene de la base. */
export function aPuntos(salidas: Salida[]): Punto[] {
  return salidas.map((s) => ({
    label: `${formatFecha(s.fecha, { day: 'numeric', month: 'short' })}${s.hora ? ` ${formatHora(s.hora)}` : ''} · ${s.tour}`,
    value: s.porcentaje,
    detalle: T.detalle(s.ocupados, s.cupo, s.unidad_cupo),
  }));
}
