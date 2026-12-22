import { useEffect } from 'react';
import { MapPin } from 'lucide-react';
import { IMG, MAPS_URL } from '../lib/sitio';
import { DestinationCard } from '../components/DestinationCard';
import ScrollExpand from '../components/ScrollExpand';
import MapaTours from '../components/mapa/MapaTours';
import { campo, useLang } from '../lib/i18n';
import { api } from '../lib/api/cliente';
import { useConsulta } from '../lib/api/hooks';
import { mensajeError } from '../lib/api/errores';
import { whatsappLink } from '../lib/formato';
import { aTour, desenvolver } from '../lib/reserva/catalogo';

export default function Home() {
  const { t, lang } = useLang();
  const catalogo = useConsulta(async (signal) => {
    const r = desenvolver(await api.GET('/api/v1/tours', { signal }));
    return r.map(aTour);
  }, []);
  const promociones = useConsulta(async (signal) => desenvolver(await api.GET('/api/v1/promociones', { signal })), []);
  useEffect(() => { document.title = t('doc.home'); }, [t]);
  const tours = catalogo.data;
  const promos = promociones.data ?? [];

  return (
    <>
      <section className="hero-expand">
        <ScrollExpand
          src={`${IMG}/hero/hero-volcan-agua.jpg`}
          alt={t('home.heroAlt')}
          title={<>{t('home.heroTitle1')}<br />{t('home.heroTitle2')}</>}
          scrollHint={t('home.scrollHint')}
          startWidth={56}
          startHeight={62}
          startRadius={28}
          mediaZoom={1.05}
          scrollDistance={1}
          holdDistance={0.25}
          useWindowScroll
        >
          <p className="eyebrow">{t('home.eyebrow')}</p>
          <h1>{t('home.h1')}</h1>
          <p className="lead">{t('home.lead')}</p>
          <a href="#tours" className="btn btn-lg">{t('home.cta')}</a>
        </ScrollExpand>
      </section>

      <section id="tours" className="section container">
        <div className="section-head">
          <p className="eyebrow eyebrow-dark">{t('home.toursEyebrow')}</p>
          <h2>{t('home.toursTitle')}</h2>
          <p>{t('home.toursText')}</p>
        </div>

        {catalogo.error && (
          <div className="alert alert-error" role="alert">
            <p>{t('home.loadError', { error: mensajeError(catalogo.error, lang) })}</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={catalogo.recargar}>{t('common.retry')}</button>
          </div>
        )}
        {catalogo.cargando && !catalogo.error && <div className="card skeleton tall" aria-busy="true" />}
        {tours && tours.length === 0 && <p className="muted">{t('home.noTours')}</p>}
        {tours && tours.length > 0 && <MapaTours tours={tours} />}
      </section>

      {(promos.length > 0 || promociones.error) && (
        <section id="promociones" className="section">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow eyebrow-dark">{t('home.promosEyebrow')}</p>
              <h2>{t('home.promosTitle')}</h2>
            </div>
            {promociones.error && (
              <div className="alert alert-error" role="alert">
                <p>{mensajeError(promociones.error, lang)}</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={promociones.recargar}>{t('common.retry')}</button>
              </div>
            )}
            <div className="grid">
              {promos.map((p) => {
                const tour = p.tour ? tours?.find((x) => x.slug === p.tour!.slug) : undefined;
                const href = p.tour ? `/tour/${p.tour.slug}${p.codigo ? `?promo=${encodeURIComponent(p.codigo)}` : ''}` : '/#tours';
                const detalle = [
                  p.descuento_pct > 0 ? t('promo.off', { n: Number(p.descuento_pct) }) : null,
                  p.codigo ? t('promo.code', { code: p.codigo }) : null,
                ].filter(Boolean).join(' · ');
                const descripcion = campo(p, 'descripcion', lang);
                return (
                  <DestinationCard
                    key={p.id}
                    href={href}
                    imageUrl={p.imagen_url ?? tour?.imagen_url}
                    fallback="linear-gradient(160deg,#7a4127,#c0703f)"
                    themeColor="22 38% 20%"
                    location={campo(p, 'titulo', lang)}
                    badge={p.tour ? (tour ? campo(tour, 'nombre', lang) : p.tour.nombre) : t('promo.allTours')}
                    stats={descripcion ? `${descripcion}${detalle ? ` — ${detalle}` : ''}` : detalle}
                    cta={p.tour ? t('promo.bookWith') : t('promo.seeTours')}
                  />
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section id="como-funciona" className="section section-alt">
        <div className="container">
          <div className="section-head">
            <h2>{t('home.howTitle')}</h2>
          </div>
          <ol className="steps">
            <li><b>1</b><h3>{t('home.step1')}</h3><p>{t('home.step1Text')}</p></li>
            <li><b>2</b><h3>{t('home.step2')}</h3><p>{t('home.step2Text')}</p></li>
            <li><b>3</b><h3>{t('home.step3')}</h3><p>{t('home.step3Text')}</p></li>
          </ol>
          <div className="basecamp">
            <img src={`${IMG}/campamento_y_oficina/campamento_y_oficina_22_DbCBb5kFjVe.jpg`} alt={t('home.officeAlt')} loading="lazy" />
            <div>
              <h3>{t('home.visitTitle')}</h3>
              <p className="muted">{t('home.visitText')}</p>
              <div className="row-actions start basecamp-actions">
                <a className="btn" href={MAPS_URL} target="_blank" rel="noreferrer"><MapPin size={17} /> {t('home.directions')}</a>
                <a className="btn btn-ghost" href={whatsappLink(t('wa.visit'))} target="_blank" rel="noreferrer">{t('home.writeFirst')}</a>
              </div>
              <img src={`${IMG}/volcan/volcan_34_DX-t9hfl4nh.jpg`} alt={t('home.campAlt')} loading="lazy" className="basecamp-mini" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
