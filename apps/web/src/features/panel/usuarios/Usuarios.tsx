import { useState } from 'react';
import { api } from '../../../lib/api/cliente';
import { useConsulta, useMutacion } from '../../../lib/api/hooks';
import { useSesion } from '../../../lib/auth/SesionProvider';
import { formatInstanteGT } from '../../../lib/formato';
import { desenvolver } from '../../../lib/reserva/catalogo';
import Confirmar from '../comunes/Confirmar';
import MensajeError from '../comunes/MensajeError';
import { ES, tp } from '../i18n';
import { T } from './textos';
import type { components } from '@ga/contratos';

type UsuarioPanel = components['schemas']['UsuarioPanelDto'];

export default function Usuarios() {
  const { sesion } = useSesion();
  const yo = sesion.estado === 'autenticado' ? sesion.usuario.sub : null;
  const lista = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/panel/usuarios', { signal })), []);
  const [objetivo, setObjetivo] = useState<UsuarioPanel | null>(null);

  const desactivar = useMutacion(async (u: UsuarioPanel) => {
    // El contrato OpenAPI no declara el parámetro {sub}; por eso el cast (pendiente de corregir en la API).
    desenvolver(await api.POST('/api/v1/panel/usuarios/{sub}/desactivar', { params: { path: { sub: u.sub } } }));
    return true;
  });
  const confirmar = async () => {
    if (objetivo && (await desactivar.ejecutar(objetivo))) { setObjetivo(null); lista.recargar(); }
  };

  return (
    <section aria-labelledby="usr-h">
      <div className="admin-title"><div><h2 id="usr-h">{T.titulo}</h2><p className="muted">{T.subtitulo}</p></div></div>
      <p className="alert" role="note">{T.nota}</p>

      {lista.error && <MensajeError error={lista.error} onReintentar={lista.recargar} />}
      {lista.cargando && !lista.data && <p className="muted" role="status">{tp('cargando')}</p>}
      {lista.data && lista.data.length === 0 && <p className="empty muted">{T.vacio}</p>}
      {lista.data && lista.data.length > 0 && (
        <div className="panel-tabla-scroll" aria-busy={lista.cargando}>
          <table className="panel-tabla">
            <caption className="sr-only">{T.titulo}</caption>
            <thead><tr>{Object.values(T.cols).map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {lista.data.map((u) => (
                <tr key={u.sub}>
                  <td data-label={T.cols.correo}>{u.email}{u.sub === yo && <> <span className="badge badge-info">{T.tu}</span></>}</td>
                  <td data-label={T.cols.rol}>{ES.roles[u.rol]}</td>
                  <td data-label={T.cols.estado}><span className={`badge ${u.activo ? 'badge-on' : 'badge-off'}`}>{u.activo ? T.activo : T.inactivo}</span></td>
                  <td data-label={T.cols.creado}>{formatInstanteGT(u.creado_en)}</td>
                  <td data-label={T.cols.acciones}>
                    {u.activo && u.sub !== yo
                      ? <button type="button" className="btn btn-sm btn-ghost" style={{ minHeight: 44 }} aria-label={`${T.desactivar}: ${u.email}`} onClick={() => { setObjetivo(u); }}>{T.desactivar}</button>
                      : <span className="muted">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {objetivo && (
        <Confirmar
          titulo={T.confirmarTitulo}
          textoConfirmar={T.desactivar}
          peligro
          cargando={desactivar.cargando}
          error={desactivar.error && desactivar.error.code !== 'GA_ULTIMO_DUENO' ? desactivar.error : undefined}
          onConfirmar={() => void confirmar()}
          onCancelar={() => setObjetivo(null)}
        >
          <p>{T.confirmarTexto(objetivo.email)}</p>
          <p>Rol actual: <strong>{ES.roles[objetivo.rol]}</strong></p>
          {desactivar.error?.code === 'GA_ULTIMO_DUENO' && <p className="alert alert-error" role="alert">{T.ultimoDueno}</p>}
        </Confirmar>
      )}
    </section>
  );
}
