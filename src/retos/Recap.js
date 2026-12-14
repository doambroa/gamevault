import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, Play, Pause, Maximize2, Minimize2, Trophy, Heart, Crown, Music } from 'lucide-react';
import { Avatar } from '../community/ui';
import { estacion, fechaDia, fmtDia } from './util';

// Recap de la playlist: una diapositiva por día con el tema que más votos sacó, cuántos votos llevó y quién lo votó.
// ←/→ o deslizar para pasar, Espacio para el pase automático, F para pantalla completa, Esc para salir.
const SEG = 9;   // segundos por diapositiva en el pase automático

const thumbGrande = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const nVotos = n => `${n} voto${n === 1 ? '' : 's'}`;

export default function Recap({ pl, onClose }) {
  const E = estacion(pl.estacion);
  const r = pl.recap || { dias: [], copas: [] };
  const slides = useMemo(() => [
    { tipo: 'portada' },
    ...r.dias.map(d => ({ tipo: 'dia', d })),
    { tipo: 'final' },
  ], [r.dias]);
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  const [video, setVideo] = useState(null);       // id del vídeo que se está oyendo en la diapositiva
  const [lleno, setLleno] = useState(false);
  const raiz = useRef(null);
  const toque = useRef(null);

  const ir = useCallback(n => { setVideo(null); setI(x => Math.max(0, Math.min(slides.length - 1, typeof n === 'function' ? n(x) : n))); }, [slides.length]);
  const sig = useCallback(() => ir(x => x + 1), [ir]);
  const ant = useCallback(() => ir(x => x - 1), [ir]);

  const pantalla = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await raiz.current?.requestFullscreen?.();
    } catch {}
  }, []);
  useEffect(() => {
    const f = () => setLleno(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);

  useEffect(() => {
    const k = e => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); sig(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); ant(); }
      else if (e.key === ' ') { e.preventDefault(); setAuto(a => !a); }
      else if (e.key === 'f' || e.key === 'F') pantalla();
      else if (e.key === 'Escape' && !document.fullscreenElement) onClose();
      else if (e.key === 'Home') ir(0);
      else if (e.key === 'End') ir(slides.length - 1);
    };
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [sig, ant, ir, onClose, pantalla, slides.length]);

  // pase automático (se para con un vídeo sonando o al llegar al final)
  useEffect(() => {
    if (!auto || video) return;
    if (i >= slides.length - 1) { setAuto(false); return; }
    const t = setTimeout(sig, SEG * 1000);
    return () => clearTimeout(t);
  }, [auto, i, video, sig, slides.length]);

  const s = slides[i];
  const totalVotos = r.dias.reduce((a, d) => a + d.votos, 0);
  const votantes = pl.votacion?.votantes || 0;

  return createPortal(
    <div ref={raiz} className="rc" style={{ '--c1': E.c1, '--c2': E.c2 }} role="dialog" aria-label={`Recap de ${pl.titulo}`}
      onTouchStart={e => { toque.current = e.touches[0].clientX; }}
      onTouchEnd={e => { const dx = e.changedTouches[0].clientX - (toque.current ?? 0); if (Math.abs(dx) > 50) (dx < 0 ? sig : ant)(); toque.current = null; }}>
      <div className="rc-fondo" aria-hidden="true"><i/><i/><i/></div>

      <header className="rc-top">
        <span className="rc-marca"><E.Icon size={16}/> {pl.titulo}{pl.votacion?.abierta && <b className="rc-prev">Vista previa · la votación sigue abierta</b>}</span>
        <div className="rc-top-acc">
          <button className="rc-btn" onClick={() => setAuto(a => !a)} title={auto ? 'Parar el pase (Espacio)' : 'Pase automático (Espacio)'} aria-label={auto ? 'Parar el pase automático' : 'Pase automático'}>{auto ? <Pause size={18}/> : <Play size={18}/>}</button>
          <button className="rc-btn" onClick={pantalla} title="Pantalla completa (F)" aria-label="Pantalla completa">{lleno ? <Minimize2 size={18}/> : <Maximize2 size={18}/>}</button>
          <button className="rc-btn" onClick={onClose} title="Salir (Esc)" aria-label="Cerrar el recap"><X size={20}/></button>
        </div>
      </header>

      <main className="rc-escena" key={i}>
        {s.tipo === 'portada' && (
          <section className="rc-slide rc-portada">
            <div className="rc-ico"><E.Icon size={54}/></div>
            <small className="rc-kicker">El recap de</small>
            <h1>{pl.titulo}</h1>
            <p className="rc-sub">El tema favorito de cada día, elegido por vosotros</p>
            <div className="rc-stats">
              <span><b>{r.dias.length}</b> días</span>
              <span><b>{r.dias.reduce((a, d) => a + d.temas.length, 0)}</b> temas</span>
              <span><b>{totalVotos}</b> votos</span>
              <span><b>{votantes}</b> {votantes === 1 ? 'persona ha votado' : 'personas han votado'}</span>
            </div>
            <button className="rc-empezar" onClick={sig}>Empezar <ChevronRight size={18}/></button>
          </section>
        )}

        {s.tipo === 'dia' && <DiaSlide d={s.d} pl={pl} video={video} setVideo={setVideo}/>}

        {s.tipo === 'final' && (
          <section className="rc-slide rc-final">
            <Trophy size={46} className="rc-trofeo"/>
            <small className="rc-kicker">Y quien más días ha ganado…</small>
            {r.copas.length === 0 ? <p className="rc-sub">Todavía no hay votos.</p> : (
              <ol className="rc-podio">
                {r.copas.slice(0, 8).map((c, k) => (
                  <li key={k} className={'p' + (k + 1)} style={{ animationDelay: `${0.15 + k * 0.12}s` }}>
                    <span className="rc-pos">{k === 0 ? <Crown size={22}/> : k + 1}</span>
                    <Avatar user={c.quien} size={k === 0 ? 56 : 38}/>
                    <b>{c.quien?.display}</b>
                    <span className="rc-pod-n">{c.dias} {c.dias === 1 ? 'día' : 'días'} <small>· {nVotos(c.votos)}</small></span>
                  </li>
                ))}
              </ol>
            )}
            <p className="rc-gracias">¡Gracias por cada tema! <Heart size={16}/></p>
          </section>
        )}
      </main>

      <footer className="rc-pie">
        <button className="rc-flecha" onClick={ant} disabled={i === 0} aria-label="Anterior"><ChevronLeft size={26}/></button>
        <div className="rc-puntos" role="tablist">
          {slides.map((x, k) => (
            <button key={k} role="tab" aria-selected={k === i} className={'rc-punto' + (k === i ? ' on' : '') + (k < i ? ' visto' : '')}
              onClick={() => ir(k)} title={x.tipo === 'dia' ? `Día ${x.d.dia}` : x.tipo === 'portada' ? 'Portada' : 'Final'}>
              {k === i && auto && !video && <i style={{ animationDuration: SEG + 's' }}/>}
            </button>
          ))}
        </div>
        <button className="rc-flecha" onClick={sig} disabled={i === slides.length - 1} aria-label="Siguiente"><ChevronRight size={26}/></button>
      </footer>
    </div>,
    document.body
  );
}

function DiaSlide({ d, pl, video, setVideo }) {
  const g = d.ganadores;
  const fecha = fechaDia(pl.inicio, d.dia);
  const resto = d.temas.filter(t => !g.some(x => x.key === t.key));
  const max = Math.max(1, ...d.temas.map(t => t.votos));
  return (
    <section className="rc-slide rc-dia">
      <div className="rc-dia-h">
        <span className="rc-dia-n"><small>Día</small>{d.dia}</span>
        <div>
          {fecha && <small className="rc-fecha">{fmtDia(fecha, { weekday: 'long', day: 'numeric', month: 'long' })}</small>}
          <p className="rc-frase">«{d.frase}»</p>
        </div>
      </div>

      {g.length === 0 ? (
        <div className="rc-sinvotos"><Music size={28}/><p>Nadie votó este día.</p></div>
      ) : (
        <div className={'rc-ganas' + (g.length > 1 ? ' empate' : '')}>
          {g.length > 1 && <b className="rc-empate">¡Empate!</b>}
          {g.map(t => (
            <article key={t.key} className="rc-gana">
              <div className="rc-video">
                {video === t.yt
                  ? <iframe title={t.titulo} src={`https://www.youtube-nocookie.com/embed/${t.yt}?autoplay=1&rel=0`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>
                  : <button className="rc-thumb" onClick={() => setVideo(t.yt)} aria-label={'Escuchar ' + t.titulo}>
                      <img src={thumbGrande(t.yt)} alt=""/><span className="rc-play"><Play size={30}/></span>
                    </button>}
                <span className="rc-corona"><Crown size={16}/> El favorito</span>
              </div>
              <div className="rc-gana-txt">
                <h2>{t.titulo || 'Vídeo de YouTube'}</h2>
                <span className="rc-de"><Avatar user={t.quien} size={26}/> Lo puso <b>{t.quien?.display}</b></span>
                <div className="rc-votos">
                  <span className="rc-votos-n">{t.votos}</span>
                  <span className="rc-votos-t">{t.votos === 1 ? 'voto' : 'votos'}<small>de {d.votos} ese día</small></span>
                </div>
                <div className="rc-votantes">
                  <small>Lo votaron</small>
                  <ul>
                    {t.votantes.map((v, k) => <li key={k} style={{ animationDelay: `${0.5 + k * 0.08}s` }}><Avatar user={v} size={22}/>{v.display}</li>)}
                  </ul>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {resto.length > 0 && (
        <div className="rc-resto">
          <small>El resto del día</small>
          <ul>
            {resto.map(t => (
              <li key={t.key} title={t.votantes.length ? 'Lo votaron: ' + t.votantes.map(v => v.display).join(', ') : 'Sin votos'}>
                <span className="rc-resto-t"><b>{t.titulo || 'Vídeo de YouTube'}</b><small>{t.quien?.display}</small></span>
                <span className="rc-barra"><i style={{ width: `${(t.votos / max) * 100}%` }}/></span>
                <span className="rc-resto-n">{t.votos}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
