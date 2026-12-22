import { aProblema, mensajeError } from '../../../lib/api/errores';
import { tp } from '../i18n';

/** Estado de error con reintento (nunca se confunde con "vacío"). */
export default function MensajeError({ error, onReintentar }: { error: unknown; onReintentar?: () => void }) {
  const p = aProblema(error);
  return (
    <div className="alert alert-error panel-error" role="alert">
      <span>{mensajeError(p, 'es')}</span>
      {onReintentar && <button type="button" className="btn btn-sm btn-ghost" onClick={onReintentar}>{tp('reintentar')}</button>}
    </div>
  );
}
