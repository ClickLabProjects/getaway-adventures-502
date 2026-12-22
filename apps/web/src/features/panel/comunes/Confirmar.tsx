import type { ReactNode } from 'react';
import { tp } from '../i18n';
import MensajeError from './MensajeError';
import Modal from './Modal';

interface Props {
  titulo: string;
  children?: ReactNode;
  textoConfirmar?: string;
  cargando?: boolean;
  error?: unknown;
  onConfirmar: () => void;
  onCancelar: () => void;
}

export default function Confirmar({ titulo, children, textoConfirmar, cargando, error, onConfirmar, onCancelar }: Props) {
  return (
    <Modal titulo={titulo} onCerrar={onCancelar}>
      {children}
      {error ? <MensajeError error={error} /> : null}
      <div className="row-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancelar}>{tp('cancelar')}</button>
        <button type="button" className="btn" disabled={cargando} aria-busy={cargando} onClick={onConfirmar}>{textoConfirmar ?? tp('confirmar')}</button>
      </div>
    </Modal>
  );
}
