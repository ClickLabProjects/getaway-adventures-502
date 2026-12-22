import { formatQ } from '../../../lib/formato';

/** Solo muestra: los montos los calcula la base. */
export default function Dinero({ monto }: { monto: number | string | null | undefined }) {
  if (monto === null || monto === undefined || monto === '') return <span className="muted">—</span>;
  const n = Number(monto);
  return <span className="dinero">{Number.isFinite(n) ? formatQ(n) : String(monto)}</span>;
}
