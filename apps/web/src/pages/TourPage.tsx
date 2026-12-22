import { FormEvent, KeyboardEvent as TeclaReact, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { asset, INSTAGRAM_DM } from '../lib/sitio';
import { formatFecha, formatHora, formatInstanteGT, formatQ, whatsappLink, WHATSAPP } from '../lib/formato';
import TourCover from '../components/TourCover';
import Turnstile from '../components/Turnstile';
import { campo, useLang } from '../lib/i18n';
import { api } from '../lib/api/cliente';
import { useConsulta } from '../lib/api/hooks';
import { aProblema, mensajeError, type Problema } from '../lib/api/errores';
import { aTour, desenvolver, type ReservaDto } from '../lib/reserva/catalogo';
import {
  agruparPorFecha, buscarSalida, salidaAutomatica, topePersonas, limitarAcompanantes, estimarTotal,
  claveParaEnvio, descartarClaveTras, huellaEnvio, type ClaveEnvio, type SalidaPublica,
  validarContacto, primerCampoConError, camposConErrorApi, primerNombre, type CampoContacto, type ClaveErrorCampo,
} from '../lib/reserva';

interface Confirmacion {
  reserva: ReservaDto;
  hora: string;
  nombre: string;
  vehiculos: boolean;
}

interface PromoAplicada { titulo: string; titulo_en: string | null; descuento_pct: number }

const CLAVE_CONFIRMACION = 'ga-confirmacion';

/** Recupera el comprobante tras recargar la página (solo de este tour). */
function leerConfirmacion(slug: string): Confirmacion | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(CLAVE_CONFIRMACION) ?? 'null') as { slug?: string; c?: Confirmacion } | null;
    return x && x.slug === slug && x.c?.reserva?.codigo ? x.c : null;
  } catch { return null; }
}
function guardarConfirmacion(slug: string, c: Confirmacion | null) {
  try {
    if (c) sessionStorage.setItem(CLAVE_CONFIRMACION, JSON.stringify({ slug, c }));
    else sessionStorage.removeItem(CLAVE_CONFIRMACION);
  } catch { /* almacenamiento no disponible */ }
}

const CODIGOS_RECARGAR_SALIDAS = new Set(['GA_CUPO_INSUFICIENTE', 'GA_CUPO_RETENIDO', 'GA_SALIDA_CERRADA', 'GA_SALIDA_PASADA', 'GA_FUERA_DE_PLAZO']);

export default function TourPage() {
  const { slug = '' } = useParams();
  const { t, lang, locale } = useLang();
  const fecha = (iso: string, opts?: Intl.DateTimeFormatOptions) => formatFecha(iso, opts, locale);

  const tourQ = useConsulta(async (signal) => {
    const dto = desenvolver(await api.GET('/api/v1/tours/{slug}', { params: { path: { slug } }, signal }));
    return aTour(dto, 0);
  }, [slug]);
  const salidasQ = useConsulta(async (signal) =>
    desenvolver(await api.GET('/api/v1/tours/{slug}/salidas', { params: { path: { slug } }, signal })) as SalidaPublica[], [slug]);
  const tour = tourQ.data;
  const dias = useMemo(() => agruparPorFecha(salidasQ.data ?? []), [salidasQ.data]);

  const [fechaSel, setFechaSel] = useState('');
  const [salidaId, setSalidaId] = useState('');
  const [personas, setPersonas] = useState(1);
  const [acompanantes, setAcompanantes] = useState(0);
  const [form, setForm] = useState({ nombre: '', email: '', telefono: '', notas: '' });
  const [aceptaPromos, setAceptaPromos] = useState(false);
  const [necesitaFactura, setNecesitaFactura] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ texto: string; problema: Problema | null } | null>(null);
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(() => leerConfirmacion(slug));
  const [errores, setErrores] = useState<Partial<Record<CampoContacto, ClaveErrorCampo>>>({});
  const refs = { nombre: useRef<HTMLInputElement>(null), email: useRef<HTMLInputElement>(null), telefono: useRef<HTMLInputElement>(null) };
  const promoRef = useRef<HTMLInputElement>(null);
  const paso2Ref = useRef<HTMLFieldSetElement>(null);
  const cerrarFotoRef = useRef<HTMLButtonElement>(null);
  const abridorFoto = useRef<HTMLElement | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [params] = useSearchParams();
  const [codigoPromo, setCodigoPromo] = useState(params.get('promo') ?? '');
  const [promo, setPromo] = useState<PromoAplicada | null>(null);
  const [promoMsg, setPromoMsg] = useState<string | null>(null);
  const [promoCargando, setPromoCargando] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [reiniciarTs, setReiniciarTs] = useState(0);
  const [tsFalla, setTsFalla] = useState(false);
  const clave = useRef<ClaveEnvio | null>(null);

  const dia = dias.find((d) => d.fecha === fechaSel);
  const salida = useMemo(() => buscarSalida(dias, salidaId), [dias, salidaId]);

  /** Devuelve true si la promo quedó validada. */
  async function aplicarPromo(codigo = codigoPromo): Promise<boolean> {
    if (!tour || !codigo.trim()) return false;
    setPromoCargando(true);
    setPromoMsg(null);
    try {
      const r = desenvolver(await api.POST('/api/v1/promociones/validar', { body: { codigo: codigo.trim(), tour_slug: tour.slug } }));
      if (r.valida) { setPromo({ titulo: r.titulo, titulo_en: r.titulo_en, descuento_pct: Number(r.descuento_pct) }); return true; }
      setPromo(null); setPromoMsg(t('tour.promoInvalid'));
      return false;
    } catch (e) {
      const p = aProblema(e);
      setPromo(null);
      setPromoMsg(p.code === 'GA_PROMO_INVALIDA' ? t('tour.promoInvalid') : mensajeError(p, lang));
      return false;
    } finally {
      setPromoCargando(false);
    }
  }

  useEffect(() => {
    if (tour && params.get('promo')) aplicarPromo(params.get('promo')!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour]);

  useEffect(() => {
    if (!foto) return;
    cerrarFotoRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cerrarFoto();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foto]);

  /** Cierra el visor y devuelve el foco a la miniatura que lo abrió. */
  function cerrarFoto() {
    setFoto(null);
    abridorFoto.current?.focus();
  }

  useEffect(() => {
    if (tour) document.title = t('doc.tour', { name: campo(tour, 'nombre', lang) });
  }, [tour, lang, t]);

  // El comprobante sobrevive a recargar; se borra al salir de la página.
  useEffect(() => {
    if (!confirmacion) return;
    guardarConfirmacion(slug, confirmacion);
    return () => guardarConfirmacion(slug, null);
  }, [confirmacion, slug]);

  const enfocarTitulo = useCallback((el: HTMLHeadingElement | null) => { el?.focus(); }, []);

  useEffect(() => {
    if (salidaId) paso2Ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [salidaId]);

  const unidadVehiculos = tour?.unidad_cupo === 'vehiculos';
  const maxWeb = tour?.max_personas_web ?? 30;
  const maxPersonas = topePersonas({ max_personas_web: maxWeb, disponibles: salida?.disponibles });
  const precio = salida?.precio_q ?? tour?.precio_q ?? 0;
  const precioAcomp = tour?.precio_acompanante_q ?? null;
  const acomp = limitarAcompanantes(acompanantes, personas);
  const subtotal = estimarTotal({ precio_q: precio, personas, acompanantes: acomp, precio_acompanante_q: precioAcomp });
  // Solo orientativo: el descuento y el total reales los calcula la API al reservar.
  const descuentoEst = promo ? Math.round(subtotal * promo.descuento_pct) / 100 : 0;
  const estimado = Math.round((subtotal - descuentoEst) * 100) / 100;
  const tsActivo = !!salida || Object.values(form).some(Boolean);

  useEffect(() => {
    if (personas > maxPersonas) setPersonas(Math.max(1, maxPersonas));
  }, [maxPersonas, personas]);
  useEffect(() => {
    if (acompanantes > personas) setAcompanantes(personas);
  }, [acompanantes, personas]);

  const actualizar = (campo: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [campo]: e.target.value }));
    if (campo in errores) setErrores((x) => ({ ...x, [campo]: undefined }));
  };

  function elegirFecha(f: string) {
    setFechaSel(f);
    setSalidaId(salidaAutomatica(dias.find((d) => d.fecha === f))?.id ?? '');
    setError(null);
  }

  const enlaceMasPersonas = (n: number) => {
    const d = salida ? fecha(salida.fecha, { day: 'numeric', month: 'long' }) : '';
    const h = salida ? formatHora(salida.hora, lang) : '';
    return whatsappLink(t('wa.morePeople', { tour: tour ? campo(tour, 'nombre', lang) : '', date: d, time: h, n }));
  };

  async function reservar(e: FormEvent) {
    e.preventDefault();
    if (!tour) return;
    if (!salida) return setError({ texto: dia?.requiereHorario ? t('tour.pickTime') : t('tour.errSelectDate'), problema: null });
    const malos = validarContacto(form);
    const primero = primerCampoConError(malos);
    setErrores(malos);
    if (primero) {
      setError({ texto: t('tour.errFix'), problema: null });
      return refs[primero].current?.focus();
    }
    // Código escrito pero sin aplicar: se valida ahora; si no sirve, se avisa y no se envía.
    if (codigoPromo.trim() && !promo) {
      const ok = await aplicarPromo();
      if (!ok) {
        setError({ texto: t('tour.promoUnapplied'), problema: null });
        return promoRef.current?.focus();
      }
    }
    if (!token) return setError({ texto: t('tour.verifying'), problema: null });
    setError(null);
    setEnviando(true);
    const datos = {
      salida_id: salida.id,
      nombre: form.nombre.trim(),
      email: form.email.trim(),
      telefono: form.telefono.trim(),
      personas,
      acompanantes: precioAcomp == null ? 0 : acomp,
      notas: form.notas.trim() || null,
      codigo_promo: codigoPromo.trim() || null,
      acepta_promos: aceptaPromos,
      necesita_factura: necesitaFactura,
      idioma: lang,
    };
    // Misma clave mientras los datos no cambien (reintentos); nueva si cambian.
    const k = claveParaEnvio(clave.current, huellaEnvio(datos));
    clave.current = k;
    try {
      const reserva = desenvolver(await api.POST('/api/v1/reservaciones', {
        body: { ...datos, turnstile_token: token },
        params: { header: { 'Idempotency-Key': k.clave } },
      }));
      if (descartarClaveTras({ ok: true })) clave.current = null;
      setConfirmacion({ reserva, hora: salida.hora, nombre: datos.nombre, vehiculos: unidadVehiculos });
      window.scrollTo({ top: 0 });
    } catch (err) {
      const p = aProblema(err);
      if (descartarClaveTras({ ok: false, code: p.code })) clave.current = null;
      let texto = mensajeError(p, lang);
      if (p.code === 'GA_IDEMPOTENCIA_CONFLICTO') texto = t('tour.idemConflict');
      else if (p.status === 0 || p.status >= 500) texto = `${texto} ${t('tour.retryHint')}`;
      if (p.code === 'GA_VALIDACION') {
        const campos = camposConErrorApi(p.errors);
        if (campos.length) {
          setErrores(Object.fromEntries(campos.map((c) => [c, 'tour.errField'])));
          refs[campos[0]].current?.focus();
          texto = t('tour.errFix');
        }
      }
      setError({ texto, problema: p });
      if (CODIGOS_RECARGAR_SALIDAS.has(p.code)) salidasQ.recargar();
      // El token de Turnstile es de un solo uso: pedir otro.
      setToken(null);
      setReiniciarTs((n) => n + 1);
    } finally {
      setEnviando(false);
    }
  }

  if (tourQ.cargando) return <div className="container section"><div className="card skeleton tall" aria-busy="true" /></div>;
  if (tourQ.error && (tourQ.error.status === 404 || tourQ.error.code === 'GA_NO_ENCONTRADO' || tourQ.error.code === 'GA_TOUR_NO_ENCONTRADO'))
    return (
      <div className="container section center">
        <h2>{t('tour.notFound')}</h2>
        <Link to="/" className="btn">{t('tour.seeAll')}</Link>
      </div>
    );
  if (tourQ.error || !tour)
    return (
      <div className="container section center">
        <div className="alert alert-error" role="alert">
          <p>{mensajeError(tourQ.error ?? aProblema(null), lang)}</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={tourQ.recargar}>{t('common.retry')}</button>
        </div>
      </div>
    );

  const nombre = campo(tour, 'nombre', lang);
  const incluye = campo(tour, 'incluye', lang);
  const horario = campo(tour, 'horario', lang);

  if (confirmacion) {
    const r = confirmacion.reserva;
    const nombreTour = campo(r.tour, 'nombre', lang);
    const conAnticipo = Number(r.pct_anticipo) > 0 && Number(r.anticipo_q) > 0;
    const datosWa = {
      tour: nombreTour,
      date: fecha(r.fecha, { day: 'numeric', month: 'long' }),
      time: formatHora(confirmacion.hora, lang),
      n: r.personas,
      code: r.codigo,
    };
    const texto = conAnticipo && r.expira_at
      ? t('wa.booked', { ...datosWa, amount: formatQ(Number(r.anticipo_q)), until: formatInstanteGT(r.expira_at, lang) })
      : t('wa.bookedBasic', datosWa);
    const primero = primerNombre(confirmacion.nombre);
    return (
      <div className="container section">
        <div className="confirm card">
          <div className="confirm-icon" aria-hidden>✓</div>
          <h2 ref={enfocarTitulo} tabIndex={-1}>{primero ? t('confirm.title', { name: primero }) : t('confirm.titleNoName')}</h2>
          <p className="muted">{t('confirm.keep')}</p>
          <p className="codigo">{r.codigo}</p>
          <dl className="resumen">
            <div><dt>{t('confirm.tour')}</dt><dd>{nombreTour}</dd></div>
            <div><dt>{t('confirm.date')}</dt><dd>{fecha(r.fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
            <div><dt>{t('confirm.time')}</dt><dd>{formatHora(confirmacion.hora, lang)}</dd></div>
            <div><dt>{t('confirm.meeting')}</dt><dd>{campo(tour, 'punto_salida', lang)}</dd></div>
            <div><dt>{confirmacion.vehiculos ? t('confirm.drivers') : t('confirm.people')}</dt><dd>{r.personas}</dd></div>
            {r.acompanantes > 0 && <div><dt>{t('confirm.companions')}</dt><dd>{r.acompanantes}</dd></div>}
            {r.necesita_factura && <div><dt>{t('confirm.invoice')}</dt><dd>{t('confirm.yes')}</dd></div>}
            {Number(r.descuento_q) > 0 && <div><dt>{t('confirm.subtotal')}</dt><dd>{formatQ(Number(r.subtotal_q))}</dd></div>}
            {Number(r.descuento_q) > 0 && <div><dt>{t('tour.discount')}</dt><dd>−{formatQ(Number(r.descuento_q))}</dd></div>}
            <div><dt>{t('tour.total')}</dt><dd><strong>{formatQ(Number(r.total_q))}</strong></dd></div>
            {conAnticipo && <div><dt>{t('confirm.deposit', { pct: Number(r.pct_anticipo) })}</dt><dd><strong>{formatQ(Number(r.anticipo_q))}</strong></dd></div>}
          </dl>
          {!conAnticipo && <p className="muted">{t('confirm.noDeposit')}</p>}
          {r.expira_at && (
            <p className="expira">
              {conAnticipo
                ? t('confirm.hold', { time: formatInstanteGT(r.expira_at, lang), amount: formatQ(Number(r.anticipo_q)), pct: Number(r.pct_anticipo) })
                : t('confirm.holdOnly', { time: formatInstanteGT(r.expira_at, lang) })}
            </p>
          )}
          <p className="muted">
            {t('confirm.pending1')}<b>{t('confirm.pendingStrong')}</b>{t('confirm.pending2')}
          </p>
          <p className="muted">{t('confirm.agencyConfirm')}</p>
          <p className="muted contacto">{t('confirm.contact', { phone: WHATSAPP })}</p>
          <div className="row-actions">
            <a className="btn btn-wa" href={whatsappLink(texto)} target="_blank" rel="noreferrer">{t('confirm.wa')}</a>
            <a className="btn btn-ghost" href={INSTAGRAM_DM} target="_blank" rel="noreferrer">Instagram</a>
            <Link className="btn btn-ghost" to="/">{t('confirm.more')}</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container section tour-layout">
      <article>
        <Link to="/" className="back">{t('tour.back')}</Link>
        <TourCover tour={tour} className="cover-lg" />
        <h1 className="tour-title">{nombre}</h1>
        <div className="chips">
          <span className="chip">📍 {campo(tour, 'destino', lang)}</span>
          <span className="chip">⏱ {campo(tour, 'duracion', lang)}</span>
          <span className="chip">🚐 {t('tour.departsFrom', { place: campo(tour, 'punto_salida', lang) })}</span>
        </div>
        {horario && <p className="horario">🕖 {horario}</p>}
        <p className="lead-dark">{campo(tour, 'descripcion', lang)}</p>
        {incluye.length > 0 && (
          <>
            <h3>{t('tour.includes')}</h3>
            <ul className="incluye">{incluye.map((i) => <li key={i}>{i}</li>)}</ul>
          </>
        )}
        {tour.galeria.length > 0 && (
          <>
            <h3>{t('tour.gallery')}</h3>
            <div className="galeria">
              {tour.galeria.map((src) => (
                <button type="button" key={src} onClick={(e) => { abridorFoto.current = e.currentTarget; setFoto(src); }}
                  aria-label={t('tour.photoOpen', { n: tour.galeria.indexOf(src) + 1, name: nombre })}>
                  <img
                    src={asset(src)}
                    alt=""
                    aria-hidden
                    loading="lazy"
                    onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = 'none'; }}
                  />
                </button>
              ))}
            </div>
          </>
        )}
        {foto && (
          <div
            className="lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={t('tour.photoDialog', { name: nombre })}
            onClick={cerrarFoto}
            onKeyDown={(e: TeclaReact) => { if (e.key === 'Tab') { e.preventDefault(); cerrarFotoRef.current?.focus(); } }}
          >
            <img src={asset(foto)} alt={t('tour.photoAlt', { name: nombre, n: tour.galeria.indexOf(foto) + 1 })} onClick={(e) => e.stopPropagation()} />
            <button ref={cerrarFotoRef} type="button" className="lightbox-close" aria-label={t('tour.close')}
              onClick={(e) => { e.stopPropagation(); cerrarFoto(); }}>✕</button>
          </div>
        )}
      </article>

      <aside>
        <form className="card booking" onSubmit={reservar} noValidate>
          <div className="booking-price">
            <span>
              <strong>{salida ? formatQ(precio) : t('tour.priceFrom', { price: formatQ(tour.precio_q) })}</strong>{' '}
              <small>{unidadVehiculos ? t('tour.driver') : t('tour.perPerson')}</small>
            </span>
          </div>

          <fieldset>
            <legend>{t('tour.step1')}</legend>
            {salidasQ.cargando ? (
              <div className="skeleton" style={{ height: 64 }} aria-busy="true" />
            ) : salidasQ.error ? (
              <div className="alert alert-error" role="alert">
                <p>{t('tour.datesError')} {mensajeError(salidasQ.error, lang)}</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={salidasQ.recargar}>{t('common.retry')}</button>
              </div>
            ) : dias.length === 0 ? (
              <p className="muted">
                {t('tour.noDates')}{' '}
                <a href={whatsappLink(t('wa.tourInfo', { tour: nombre }))} target="_blank" rel="noreferrer">{t('tour.messageUs')}</a> {t('tour.privateDates')}
              </p>
            ) : (
              <>
                <div className="fechas">
                  {dias.map((d) => (
                    <button
                      type="button"
                      key={d.fecha}
                      disabled={d.agotado}
                      aria-pressed={fechaSel === d.fecha}
                      className={`fecha ${fechaSel === d.fecha ? 'active' : ''}`}
                      onClick={() => elegirFecha(d.fecha)}
                    >
                      <span className="fecha-dia">{fecha(d.fecha)}</span>
                      <span className={`fecha-cupo ${d.disponibles <= 5 ? 'low' : ''}`}>
                        {d.agotado ? t('tour.soldOut') : t('tour.spots', { n: d.disponibles })}
                      </span>
                    </button>
                  ))}
                </div>
                {dia?.requiereHorario && (
                  <div className="horarios" role="group" aria-label={t('tour.time')}>
                    <p className="horarios-titulo">{t('tour.time')}</p>
                    <div className="chips-hora">
                      {dia.salidas.map((x) => (
                        <button
                          type="button"
                          key={x.id}
                          disabled={x.disponibles <= 0}
                          aria-pressed={salidaId === x.id}
                          className={`chip-hora ${salidaId === x.id ? 'active' : ''}`}
                          onClick={() => { setSalidaId(x.id); setError(null); }}
                        >
                          <span>{formatHora(x.hora, lang)}</span>
                          <small className={x.disponibles <= 5 ? 'low' : ''}>
                            {x.disponibles <= 0 ? t('tour.soldOut') : t('tour.spots', { n: x.disponibles })}
                          </small>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {salida && (
                  <p className="salida-elegida" aria-live="polite">
                    {fecha(salida.fecha, { weekday: 'long', day: 'numeric', month: 'long' })} · {formatHora(salida.hora, lang)}
                  </p>
                )}
              </>
            )}
          </fieldset>

          <fieldset disabled={!salida} ref={paso2Ref}>
            <legend>{unidadVehiculos ? t('tour.step2Vehicles') : t('tour.step2')}</legend>
            {!salida && <p className="paso-aviso">{t('tour.pickDateFirst')}</p>}
            <div className="stepper">
              <button type="button" onClick={() => setPersonas((p) => Math.max(1, p - 1))} disabled={personas <= 1} aria-label={t('tour.less')}>−</button>
              <span aria-live="polite">
                {personas} {unidadVehiculos ? (personas === 1 ? t('tour.driver') : t('tour.drivers')) : (personas === 1 ? t('tour.person') : t('tour.people'))}
              </span>
              <button type="button" onClick={() => setPersonas((p) => Math.min(maxPersonas, p + 1))} disabled={personas >= maxPersonas} aria-label={t('tour.more')}>+</button>
            </div>
            <a className="mas-personas" href={enlaceMasPersonas(maxWeb)} target="_blank" rel="noreferrer">
              {t('tour.moreWa', { n: maxWeb })}
            </a>
            {precioAcomp != null && (
              <div className="acompanantes">
                <p className="acompanantes-titulo" id="acomp-label">{t('tour.companions')}</p>
                <div className="stepper" role="group" aria-labelledby="acomp-label">
                  <button type="button" onClick={() => setAcompanantes((a) => Math.max(0, a - 1))} disabled={acomp <= 0} aria-label={t('tour.companionsLess')}>−</button>
                  <span aria-live="polite">{acomp}</span>
                  <button type="button" onClick={() => setAcompanantes((a) => Math.min(personas, a + 1))} disabled={acomp >= personas} aria-label={t('tour.companionsMore')}>+</button>
                </div>
                <p className="fine left">{t('tour.companionsHint', { price: formatQ(precioAcomp) })}</p>
              </div>
            )}
          </fieldset>

          <fieldset disabled={!salida}>
            <legend>{t('tour.step3')}</legend>
            {!salida && <p className="paso-aviso">{t('tour.pickDateFirst')}</p>}
            <div>
              <label htmlFor="f-nombre">{t('tour.name')}</label>
              <input id="f-nombre" ref={refs.nombre} required maxLength={120} value={form.nombre} onChange={actualizar('nombre')} autoComplete="name"
                aria-invalid={!!errores.nombre} aria-describedby={errores.nombre ? 'err-nombre' : undefined} />
              {errores.nombre && <p className="campo-error" id="err-nombre">{t(errores.nombre)}</p>}
            </div>
            <div>
              <label htmlFor="f-email">{t('tour.email')}</label>
              <input id="f-email" ref={refs.email} required type="email" value={form.email} onChange={actualizar('email')} autoComplete="email"
                aria-invalid={!!errores.email} aria-describedby={errores.email ? 'err-email' : undefined} />
              {errores.email && <p className="campo-error" id="err-email">{t(errores.email)}</p>}
            </div>
            <div>
              <label htmlFor="f-telefono">{t('tour.phone')}</label>
              <input id="f-telefono" ref={refs.telefono} required type="tel" maxLength={20} placeholder="+502 5555 5555" value={form.telefono} onChange={actualizar('telefono')} autoComplete="tel"
                aria-invalid={!!errores.telefono} aria-describedby={errores.telefono ? 'err-telefono' : undefined} />
              {errores.telefono && <p className="campo-error" id="err-telefono">{t(errores.telefono)}</p>}
            </div>
            <label>{t('tour.notes')}<textarea rows={2} maxLength={1000} placeholder={t('tour.notesPh')} value={form.notas} onChange={actualizar('notas')} /></label>
            <label className="consent">
              <input type="checkbox" checked={necesitaFactura} onChange={(e) => setNecesitaFactura(e.target.checked)} />
              {t('tour.invoice')}
            </label>
          </fieldset>

          <fieldset disabled={!salida} className="promo-field">
            <legend>{t('tour.promoQ')}</legend>
            <div className="promo-input">
              <input ref={promoRef} aria-label={t('tour.promoQ')} value={codigoPromo} placeholder={t('tour.promoPh')} maxLength={30}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void aplicarPromo(); } }}
                onChange={(e) => { setCodigoPromo(e.target.value.toUpperCase()); setPromo(null); setPromoMsg(null); }} />
              <button type="button" className="btn btn-ghost btn-sm" disabled={promoCargando} onClick={() => void aplicarPromo()}>{t('tour.apply')}</button>
            </div>
            <div aria-live="polite">
              {promo && <p className="promo-ok">✓ {campo(promo, 'titulo', lang)}: −{promo.descuento_pct}%</p>}
              {promoMsg && <p className="promo-bad">{promoMsg}</p>}
            </div>
          </fieldset>

          <label className="consent">
            <input type="checkbox" checked={aceptaPromos} onChange={(e) => setAceptaPromos(e.target.checked)} />
            {t('tour.consent')}
          </label>

          {tsActivo && (
            <div className="turnstile-wrap">
              <Turnstile lang={lang} onToken={setToken} reiniciar={reiniciarTs} onFalla={() => setTsFalla(true)} />
              {tsFalla && <p className="promo-bad" role="alert">{t('tour.captchaFail')}</p>}
              {!tsFalla && !token && <p className="ts-espera" role="status">{t('tour.verifying')}</p>}
            </div>
          )}

          <div aria-live="assertive">
            {error && (
              <div className="alert alert-error" role="alert">
                <p>{error.texto}</p>
                {error.problema?.code === 'GA_LIMITE_PERSONAS' && (
                  <a className="btn btn-wa btn-sm" href={enlaceMasPersonas(Number(error.problema.max_personas ?? maxWeb))} target="_blank" rel="noreferrer">{t('tour.limitWa', { n: Number(error.problema.max_personas ?? maxWeb) })}</a>
                )}
              </div>
            )}
          </div>

          {promo && (
            <div className="booking-desc">
              <span>{t('tour.discount')} ({promo.descuento_pct}%)</span>
              <span>−{formatQ(descuentoEst)}</span>
            </div>
          )}
          <div className="booking-total">
            <span>{t('tour.estimated')}</span>
            <strong aria-live="polite">{formatQ(estimado)}</strong>
          </div>
          <p className="fine left">{t('tour.estimatedNote')}</p>
          <button className="btn btn-lg btn-block" disabled={!salida || enviando || !token} aria-busy={enviando}>
            {enviando ? t('tour.booking') : salida ? t('tour.book') : dia?.requiereHorario ? t('tour.time') : t('tour.selectDate')}
          </button>
          <p className="fine">{t('tour.fine')}</p>
        </form>
      </aside>
    </div>
  );
}
