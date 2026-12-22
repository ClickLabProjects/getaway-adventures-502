import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import TourPage from './pages/TourPage';
import { LangProvider } from './lib/i18n';
import './styles.css';

const PanelApp = lazy(() => import('./features/panel/PanelApp'));

// Ruta que manda .github/pages/404.html al recargar una página interna (p. ej. /tour/acatenango)
const rutaGuardada = new URLSearchParams(window.location.search).get('p');
if (rutaGuardada !== null) {
  window.history.replaceState(null, '', import.meta.env.BASE_URL + rutaGuardada.replace(/^\//, '') + window.location.hash);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LangProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="tour/:slug" element={<TourPage />} />
            <Route path="admin/*" element={<Suspense fallback={<div className="container section"><div className="card skeleton tall" /></div>}><PanelApp /></Suspense>} />
            <Route path="*" element={<Home />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </LangProvider>
  </StrictMode>,
);
