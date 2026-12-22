import { ES } from '../i18n';

export type EstadoReserva = keyof typeof ES.estados;

const CLASE: Record<EstadoReserva, string> = {
  pendiente: 'badge-wait', confirmada: 'badge-info', pagada: 'badge-on', cancelada: 'badge-off', vencida: 'badge-warn',
};

export default function BadgeEstado({ estado }: { estado: EstadoReserva }) {
  return <span className={`badge ${CLASE[estado] ?? 'badge-off'}`}>{ES.estados[estado] ?? estado}</span>;
}
