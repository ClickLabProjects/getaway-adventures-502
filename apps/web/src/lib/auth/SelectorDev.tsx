import { useState } from 'react';
import { USUARIOS_DEV } from './dev';
import { useSesion } from './SesionProvider';

/** Selector de usuario del modo dev local. Solo se carga con import() condicionado a DEV. */
export default function SelectorDev() {
  const { entrarDev } = useSesion();
  const [sub, setSub] = useState(USUARIOS_DEV[1].sub);
  return (
    <div className="container section panel-centro">
      <form className="card panel-tarjeta" onSubmit={(e) => { e.preventDefault(); void entrarDev?.(sub); }}>
        <h2>Modo desarrollo</h2>
        <p className="muted">Entrada local sin Cognito. No existe en producción.</p>
        <label htmlFor="usuario-dev">Usuario</label>
        <select id="usuario-dev" value={sub} onChange={(e) => setSub(e.target.value)}>
          {USUARIOS_DEV.map((u) => <option key={u.sub} value={u.sub}>{u.etiqueta} ({u.sub})</option>)}
        </select>
        <button type="submit" className="btn btn-block">Entrar</button>
      </form>
    </div>
  );
}
