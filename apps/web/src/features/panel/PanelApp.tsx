import { lazy, Suspense, type ReactNode } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { BarChart3, CalendarCheck, Map, Megaphone, Settings, UserCog, Users, type LucideIcon } from 'lucide-react';
import { SesionProvider, useSesion, type Usuario } from '../../lib/auth/SesionProvider';
import type { Rol } from '../../lib/auth/roles';
import { rolTiene } from '../../lib/auth/roles';
import ConRol from './comunes/ConRol';
import MensajeError from './comunes/MensajeError';
import { ES, tp } from './i18n';
import './panel.css';

// El selector del modo dev solo existe en `vite dev`; en el build la condición es falsa y Vite lo elimina.
const SelectorDev = import.meta.env.DEV && import.meta.env.VITE_AUTH_MODO === 'dev' ? lazy(() => import('../../lib/auth/SelectorDev')) : null;

const ListaReservas = lazy(() => import('./reservas/ListaReservas'));
const DetalleReserva = lazy(() => import('./reservas/DetalleReserva'));
const ViajerosSalida = lazy(() => import('./reservas/ViajerosSalida'));
const ListaTours = lazy(() => import('./tours/ListaTours'));
const EditorTour = lazy(() => import('./tours/EditorTour'));
const SalidasTour = lazy(() => import('./tours/SalidasTour'));
const Promociones = lazy(() => import('./promociones/Promociones'));
const Clientes = lazy(() => import('./clientes/Clientes'));
const Dashboard = lazy(() => import('./dashboard/Dashboard'));
const Usuarios = lazy(() => import('./usuarios/Usuarios'));
const Configuracion = lazy(() => import('./config/Configuracion'));

interface ItemMenu { ruta: string; etiqueta: string; Icon: LucideIcon; minimo: Rol }

const MENU: ItemMenu[] = [
  { ruta: 'reservas', etiqueta: ES.secciones.reservas, Icon: CalendarCheck, minimo: 'personal' },
  { ruta: 'tours', etiqueta: ES.secciones.tours, Icon: Map, minimo: 'personal' },
  { ruta: 'promociones', etiqueta: ES.secciones.promociones, Icon: Megaphone, minimo: 'personal' },
  { ruta: 'clientes', etiqueta: ES.secciones.clientes, Icon: Users, minimo: 'personal' },
  { ruta: 'dashboard', etiqueta: ES.secciones.dashboard, Icon: BarChart3, minimo: 'personal' },
  { ruta: 'usuarios', etiqueta: ES.secciones.usuarios, Icon: UserCog, minimo: 'dueno' },
  { ruta: 'configuracion', etiqueta: ES.secciones.configuracion, Icon: Settings, minimo: 'admin' },
];
// Salidas se alcanza desde un tour (/admin/tours/:id/salidas); no tiene entrada propia en el menú.

export default function PanelApp() {
  return (
    <SesionProvider>
      <Contenido />
    </SesionProvider>
  );
}

function Pantalla({ children }: { children: ReactNode }) {
  return <div className="container section panel-centro"><div className="card panel-tarjeta">{children}</div></div>;
}

function Contenido() {
  const { sesion, iniciarSesion, reintentar } = useSesion();
  switch (sesion.estado) {
    case 'cargando':
      return <Pantalla><p role="status">{tp('cargando')}</p></Pantalla>;
    case 'anonimo':
      if (sesion.modoDev && SelectorDev) return <Suspense fallback={<Pantalla><p role="status">{tp('cargando')}</p></Pantalla>}><SelectorDev /></Suspense>;
      return (
        <Pantalla>
          <h2>{tp('iniciarSesion')}</h2>
          {sesion.error
            ? <div className="alert alert-error" role="alert">{tp('errorSesion')}: {sesion.error}</div>
            : <p role="status">{tp('redirigiendo')}</p>}
          <button type="button" className="btn" onClick={() => void iniciarSesion('/admin')}>{tp('iniciarSesion')}</button>
        </Pantalla>
      );
    case 'error':
      return <Pantalla><MensajeError error={sesion.problema} onReintentar={reintentar} /></Pantalla>;
    case 'sin_acceso':
      return <SinAcceso correo={sesion.correo} />;
    case 'autenticado':
      return sesion.usuario.rol === 'guia' ? <SinAcceso correo={sesion.usuario.correo} /> : <Shell usuario={sesion.usuario} />;
  }
}

function SinAcceso({ correo }: { correo?: string }) {
  const { cerrarSesion } = useSesion();
  return (
    <Pantalla>
      <h2>{tp('sinAcceso')}</h2>
      <p className="muted">{correo ? `${correo}. ` : ''}{tp('sinAccesoTexto')}</p>
      <button type="button" className="btn btn-ghost" onClick={() => void cerrarSesion()}>{tp('cerrarSesion')}</button>
    </Pantalla>
  );
}

function Shell({ usuario }: { usuario: Usuario }) {
  const { cerrarSesion } = useSesion();
  return (
    <div className="admin">
      <aside className="admin-side">
        <nav aria-label={tp('menu')}>
          {MENU.filter((m) => rolTiene(usuario.rol, m.minimo)).map(({ ruta, etiqueta, Icon }) => (
            <NavLink key={ruta} to={`/admin/${ruta}`} className="admin-tab"><Icon size={18} aria-hidden="true" /><span>{etiqueta}</span></NavLink>
          ))}
        </nav>
        <div className="admin-user">
          <small>{usuario.nombre ?? usuario.correo ?? usuario.sub} · {ES.roles[usuario.rol]}</small>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void cerrarSesion()}>{tp('cerrarSesion')}</button>
        </div>
      </aside>
      <main className="admin-main">
        <Suspense fallback={<p role="status">{tp('cargando')}</p>}>
        <Routes>
          <Route index element={<Inicio rol={usuario.rol} />} />
          <Route path="callback" element={<Inicio rol={usuario.rol} />} />
          <Route path="reservas" element={<ListaReservas />} />
          <Route path="reservas/:id" element={<DetalleReserva />} />
          <Route path="salidas/:id/viajeros" element={<ViajerosSalida />} />
          <Route path="tours" element={<ListaTours />} />
          <Route path="tours/:id" element={<EditorTour />} />
          <Route path="tours/:id/salidas" element={<SalidasTour />} />
          <Route path="promociones" element={<Promociones />} />
          <Route path="clientes" element={<Clientes />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="usuarios" element={<Protegida minimo="dueno"><Usuarios /></Protegida>} />
          <Route path="configuracion" element={<Protegida minimo="admin"><Configuracion /></Protegida>} />
          <Route path="*" element={<Inicio rol={usuario.rol} />} />
        </Routes>
        </Suspense>
      </main>
    </div>
  );
}

function Protegida({ minimo, children }: { minimo: Rol; children: ReactNode }) {
  return <ConRol minimo={minimo} fallback={<p className="alert alert-error" role="alert">{tp('sinPermiso')}</p>}>{children}</ConRol>;
}

function Inicio({ rol }: { rol: Rol }) {
  return (
    <div className="admin-title">
      <div><h2>Panel</h2><p className="muted">Sesión como {ES.roles[rol]}. Elige una sección del menú.</p>
        <p><Link to="/admin/reservas?vista=por_confirmar" className="btn">Reservas por confirmar</Link></p>
      </div>
    </div>
  );
}
