import { useState, type FormEvent } from 'react';
import { api } from '../../../lib/api/cliente';
import { useMutacion } from '../../../lib/api/hooks';
import { desenvolver } from '../../../lib/reserva/catalogo';
import MensajeError from '../comunes/MensajeError';
import Modal from '../comunes/Modal';
import { tp } from '../i18n';
import { coincideCorreo } from './logica';
import { T } from './textos';

interface Props { correo: string; onHecho: (n: number) => void; onCerrar: () => void }

export default function AnonimizarCliente({ correo, onHecho, onCerrar }: Props) {
  const [escrito, setEscrito] = useState('');
  const ok = coincideCorreo(escrito, correo);
  const m = useMutacion(async () => desenvolver(await api.POST('/api/v1/panel/clientes/anonimizar', { body: { email: correo } })));

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    const r = await m.ejecutar();
    if (r) onHecho(r.reservaciones_anonimizadas);
  };

  return (
    <Modal titulo={T.anonTitulo} onCerrar={onCerrar} sucio={!!escrito}>
      <form onSubmit={(e) => void enviar(e)}>
        <p>{T.anonAviso}</p>
        <p id="anon-pide"><strong>{T.anonEscribe(correo)}</strong></p>
        <label htmlFor="anon-correo">{T.anonCampo}</label>
        <input id="anon-correo" className="cli-anon-input" type="email" autoComplete="off" value={escrito} onChange={(e) => setEscrito(e.target.value)} aria-describedby="anon-pide" />
        {m.error?.code === 'GA_RESERVA_FUTURA_ACTIVA'
          ? <p className="alert alert-error" role="alert">{T.futuraActiva}</p>
          : m.error ? <MensajeError error={m.error} /> : null}
        <div className="row-actions">
          <button type="button" className="btn btn-ghost" onClick={onCerrar}>{tp('cancelar')}</button>
          <button type="submit" className="btn btn-peligro" disabled={!ok || m.cargando} aria-busy={m.cargando}>{T.anonBoton}</button>
        </div>
      </form>
    </Modal>
  );
}
