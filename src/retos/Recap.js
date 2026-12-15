import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, Play, Pause, Maximize2, Minimize2, Trophy, Heart, Crown, Music, Volume2, VolumeX } from 'lucide-react';
import { Avatar } from '../community/ui';
import { estacion, fechaDia, fmtDia } from './util';

// Recap de la playlist: una diapositiva por día con el tema que más votos sacó, cuántos votos llevó y quién lo votó.
// ←/→ o deslizar para pasar, Espacio para el pase automático, F para pantalla completa, M para silenciar, Esc para salir.
// Como en Créditos Finales: al abrir cada día, tras un poco de suspense (una ruleta con los temas del día que se para
// en el ganador), empieza a sonar su canción subiendo el volumen poco a poco; al pasar de día se apaga suavemente.
const SEG = 9;        // segundos de la portada y el final en el pase automático
const SEG_DIA = 34;   // segundos de cada día en el pase automático (suspense + un buen trozo de la canción)
const SUSPENSE = 3200;
const VOLUMEN = 70;
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// La API de YouTube se carga una vez, al abrir el primer recap
let apiYT = null;
function cargarApiYT() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiYT) return apiYT;
  apiYT = new Promise(res => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { try { prev && prev(); } catch {} res(window.YT); };
    const sc = document.createElement('script');
    sc.src = 'https://www.youtube.com/iframe_api'; sc.async = true;
    sc.onerror = () => { apiYT = null; res(null); };
    document.head.appendChild(sc);
  });
  return apiYT;
}

// Reproductor del recap: prepara (carga sin sonar), suena con el volumen subiendo y se apaga bajándolo
function useMusica() {
  const host = useRef(null);
  const p = useRef(null);
  const listo = useRef(false);
  const pend = useRef(null);
  const fade = useRef(null);
  const tok = useRef(0);
  const apagando = useRef(false);      // mientras la canción anterior baja de volumen, lo siguiente espera
  const [suena, setSuena] = useState(null);      // { yt, titulo, quien }
  const [pausado, setPausado] = useState(false);
  const [mudo, setMudo] = useState(() => lsGet('gv-recap-mudo') === '1');
  const mudoRef = useRef(mudo);

  const fadeTo = useCallback((obj, ms, hecho) => {
    clearInterval(fade.current);
    const pl = p.current; if (!pl || !listo.current) { hecho && hecho(); return; }
    let v = Number(pl.getVolume ? pl.getVolume() : 0) || 0;
    const paso = (obj - v) / Math.max(1, ms / 50);
    if (!paso) { hecho && hecho(); return; }
    fade.current = setInterval(() => {
      v += paso;
      if ((paso > 0 && v >= obj) || (paso < 0 && v <= obj)) { v = obj; clearInterval(fade.current); try { pl.setVolume(v); } catch {} hecho && hecho(); return; }
      try { pl.setVolume(Math.max(0, Math.min(100, v))); } catch {}
    }, 50);
  }, []);

  const hacer = useCallback(orden => {
    const pl = p.current;
    if (!pl || !listo.current || (apagando.current && orden.tipo === 'preparar')) { pend.current = orden; return; }
    if (orden.tipo === 'sonar' && apagando.current) { clearInterval(fade.current); apagando.current = false; }
    try {
      if (orden.tipo === 'preparar') { pl.setVolume(0); pl.cueVideoById(orden.t.yt); }
      else if (orden.tipo === 'sonar') {
        const actual = pl.getVideoData ? pl.getVideoData()?.video_id : null;
        pl.setVolume(0);
        if (actual !== orden.t.yt) pl.loadVideoById(orden.t.yt); else pl.playVideo();
        if (mudoRef.current) pl.mute(); else { pl.unMute(); fadeTo(VOLUMEN, 1800); }
      }
    } catch {}
  }, [fadeTo]);

  useEffect(() => {
    let vivo = true;
    cargarApiYT().then(YT => {
      if (!vivo || !YT || !host.current) return;
      p.current = new YT.Player(host.current, {
        width: 200, height: 113,
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, modestbranding: 1, playsinline: 1, rel: 0, iv_load_policy: 3 },
        events: {
          onReady: () => { listo.current = true; if (pend.current) { const o = pend.current; pend.current = null; hacer(o); } },
          onStateChange: e => { if (e.data === 1) setPausado(false); else if (e.data === 2) setPausado(true); },
        },
      });
    });
    return () => { vivo = false; clearInterval(fade.current); try { p.current && p.current.destroy(); } catch {} p.current = null; listo.current = false; };
  }, [hacer]);

  const preparar = useCallback(t => { tok.current++; hacer({ tipo: 'preparar', t }); }, [hacer]);
  const sonar = useCallback(t => { tok.current++; setSuena(t); setPausado(false); hacer({ tipo: 'sonar', t }); }, [hacer]);
  const apagar = useCallback(() => {
    ++tok.current; pend.current = null; setSuena(null);
    const pl = p.current;
    if (!pl || !listo.current) return;
    let st = -1; try { st = pl.getPlayerState(); } catch {}
    if (st !== 1 && st !== 2 && st !== 3) { try { pl.stopVideo(); } catch {} return; }
    apagando.current = true;
    fadeTo(0, 700, () => {
      if (!apagando.current) return;          // mientras tanto empezó a sonar otra
      apagando.current = false;
      try { pl.stopVideo(); } catch {}
      if (pend.current) { const o = pend.current; pend.current = null; hacer(o); }
    });
  }, [fadeTo, hacer]);
  const pausa = useCallback(() => {
    const pl = p.current; if (!pl || !listo.current) return;
    try { if (pl.getPlayerState() === 1) { pl.pauseVideo(); setPausado(true); } else { pl.playVideo(); setPausado(false); } } catch {}
  }, []);
  const silencio = useCallback(() => {
    setMudo(m => {
      const n = !m; mudoRef.current = n; lsSet('gv-recap-mudo', n ? '1' : '0');
      const pl = p.current;
      if (pl && listo.current) try { if (n) pl.mute(); else { pl.unMute(); if ((pl.getVolume?.() || 0) < 5) fadeTo(VOLUMEN, 1200); } } catch {}
      return n;
    });
  }, [fadeTo]);
  return { host, suena, pausado, mudo, preparar, sonar, apagar, pausa, silencio };
}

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
  const m = useMusica();
  const [lleno, setLleno] = useState(false);
  const [revelado, setRevelado] = useState(-1);   // en qué diapositiva ya se ha visto el favorito
  const raiz = useRef(null);
  const toque = useRef(null);

  const apagar = m.apagar, silencio = m.silencio;
  const ir = useCallback(n => {
    setI(x => { const y = Math.max(0, Math.min(slides.length - 1, typeof n === 'function' ? n(x) : n)); if (y !== x) apagar(); return y; });
  }, [slides.length, apagar]);
  const cerrar = useCallback(() => { apagar(); onClose(); }, [apagar, onClose]);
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
      else if (e.key === 'Escape' && !document.fullscreenElement) cerrar();
      else if (e.key === 'm' || e.key === 'M') silencio();
      else if (e.key === 'Home') ir(0);
      else if (e.key === 'End') ir(slides.length - 1);
    };
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [sig, ant, ir, cerrar, pantalla, slides.length, silencio]);

  // pase automático (cada día dura lo bastante para oír un buen trozo; se para si pausas la canción o al llegar al final)
  const dur = i => (slides[i]?.tipo === 'dia' && slides[i].d.ganadores.length ? SEG_DIA : SEG);
  const esperaRevelar = slides[i]?.tipo === 'dia' && slides[i].d.ganadores.length > 0 && revelado !== i;
  useEffect(() => {
    if (!auto || m.pausado || esperaRevelar) return;
    if (i >= slides.length - 1) { setAuto(false); return; }
    const t = setTimeout(sig, dur(i) * 1000);
    return () => clearTimeout(t);
  }, [auto, i, m.pausado, esperaRevelar, sig, slides.length]); // eslint-disable-line react-hooks/exhaustive-deps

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
          <button className={'rc-btn' + (m.mudo ? ' off' : '')} onClick={m.silencio} title={m.mudo ? 'Activar el sonido (M)' : 'Silenciar (M)'} aria-label={m.mudo ? 'Activar el sonido' : 'Silenciar'}>{m.mudo ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button>
          <button className="rc-btn" onClick={cerrar} title="Salir (Esc)" aria-label="Cerrar el recap"><X size={20}/></button>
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

        {s.tipo === 'dia' && <DiaSlide d={s.d} pl={pl} m={m} onRevelado={() => setRevelado(i)}/>}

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
        {/* el reproductor de YouTube (pequeñito, abajo a la izquierda, como en Créditos Finales) */}
        <div className={'rc-mini' + (m.suena ? ' on' : '')} aria-hidden={!m.suena}>
          <div className="rc-mini-v"><div ref={m.host}/></div>
          <div className="rc-mini-t">
            <span className={'rc-eq' + (m.pausado || m.mudo ? ' quieto' : '')} aria-hidden="true"><i/><i/><i/><i/></span>
            <b>{m.suena?.titulo || ''}</b>
          </div>
          <button className="rc-mini-b" onClick={m.pausa} aria-label={m.pausado ? 'Seguir' : 'Pausa'} title={m.pausado ? 'Seguir' : 'Pausa'}>{m.pausado ? <Play size={16}/> : <Pause size={16}/>}</button>
        </div>
        <div className="rc-nav">
        <button className="rc-flecha" onClick={ant} disabled={i === 0} aria-label="Anterior"><ChevronLeft size={26}/></button>
        <div className="rc-puntos" role="tablist">
          {slides.map((x, k) => (
            <button key={k} role="tab" aria-selected={k === i} className={'rc-punto' + (k === i ? ' on' : '') + (k < i ? ' visto' : '')}
              onClick={() => ir(k)} title={x.tipo === 'dia' ? `Día ${x.d.dia}` : x.tipo === 'portada' ? 'Portada' : 'Final'}>
              {k === i && auto && !m.pausado && !esperaRevelar && <i style={{ animationDuration: dur(k) + 's' }}/>}
            </button>
          ))}
        </div>
        <button className="rc-flecha" onClick={sig} disabled={i === slides.length - 1} aria-label="Siguiente"><ChevronRight size={26}/></button>
        </div>
        <span className="rc-pie-hueco"/>
      </footer>
    </div>,
    document.body
  );
}

// Suspense: una ruleta que pasa por los temas del día, cada vez más despacio, hasta pararse en el ganador
function useRuleta(d, onFin) {
  const g = d.ganadores;
  const corta = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const secuencia = useMemo(() => {
    if (!g.length) return [];
    const otros = d.temas.filter(t => t.key !== g[0].key);
    const base = otros.length ? otros : [g[0]];
    const n = corta ? 2 : 16;
    const l = []; for (let k = 0; k < n; k++) l.push(base[k % base.length]);
    l.push(g[0]);
    return l;
  }, [d, g, corta]);
  const [k, setK] = useState(0);
  const [fase, setFase] = useState(g.length ? 'suspense' : 'revelado');
  const fin = useRef(onFin); fin.current = onFin;
  const revelar = useCallback(() => { setFase(f => { if (f !== 'revelado') setTimeout(() => fin.current && fin.current(), 0); return 'revelado'; }); }, []);
  useEffect(() => {
    if (fase !== 'suspense' || !secuencia.length) return;
    // retardos que van creciendo (de rápido a lento) y suman unos SUSPENSE ms
    const n = secuencia.length - 1;
    const pesos = Array.from({ length: n }, (_, j) => Math.pow(1.22, j));
    const total = pesos.reduce((a, b) => a + b, 0);
    const tiempos = pesos.map(w => (w / total) * (corta ? 600 : SUSPENSE - 500));
    let vivo = true, j = 0, t = null;
    const paso = () => {
      if (!vivo) return;
      if (j >= n) { t = setTimeout(() => vivo && revelar(), corta ? 100 : 500); return; }
      t = setTimeout(() => { if (!vivo) return; j++; setK(j); paso(); }, tiempos[j]);
    };
    paso();
    return () => { vivo = false; clearTimeout(t); };
  }, [fase, secuencia, corta, revelar]);
  return { fase, actual: secuencia[Math.min(k, secuencia.length - 1)], revelar };
}

function DiaSlide({ d, pl, m, onRevelado }) {
  const g = d.ganadores;
  const fecha = fechaDia(pl.inicio, d.dia);
  const resto = d.temas.filter(t => !g.some(x => x.key === t.key));
  const max = Math.max(1, ...d.temas.map(t => t.votos));
  const { preparar, sonar } = m;
  // mientras gira la ruleta, el tema ya se va cargando para que suene al instante
  useEffect(() => { if (g[0]) preparar(g[0]); }, [g, preparar]);
  const { fase, actual, revelar } = useRuleta(d, () => { if (g[0]) sonar({ yt: g[0].yt, titulo: g[0].titulo, quien: g[0].quien }); onRevelado && onRevelado(); });
  const sonando = m.suena && !m.pausado;
  return (
    <section className={'rc-slide rc-dia f-' + fase}>
      <div className="rc-dia-h">
        <span className="rc-dia-n"><small>Día</small>{d.dia}</span>
        <div>
          {fecha && <small className="rc-fecha">{fmtDia(fecha, { weekday: 'long', day: 'numeric', month: 'long' })}</small>}
          <p className="rc-frase">«{d.frase}»</p>
        </div>
      </div>

      {g.length === 0 ? (
        <div className="rc-sinvotos"><Music size={28}/><p>Nadie votó este día.</p></div>
      ) : fase === 'suspense' ? (
        <button type="button" className="rc-ruleta" onClick={revelar} aria-label="Ver ya el favorito">
          <small className="rc-kicker">Y el favorito del día es…</small>
          <span className="rc-ruleta-v">
            {actual && <img key={actual.key + actual.yt} src={thumbGrande(actual.yt)} alt=""/>}
            <span className="rc-ruleta-luz"/>
          </span>
          <span className="rc-ruleta-t">{actual?.titulo || '…'}</span>
          <span className="rc-redoble" aria-hidden="true"><i/><i/><i/></span>
        </button>
      ) : (
        <div className={'rc-ganas' + (g.length > 1 ? ' empate' : '')}>
          <span className="rc-flash" aria-hidden="true"/>
          {g.length > 1 && <b className="rc-empate">¡Empate!</b>}
          {g.map((t, k) => {
            const esEste = m.suena?.yt === t.yt;
            return (
              <article key={t.key} className="rc-gana">
                <div className="rc-video">
                  <button className="rc-thumb" onClick={() => (esEste ? m.pausa() : sonar({ yt: t.yt, titulo: t.titulo, quien: t.quien }))}
                    aria-label={esEste && sonando ? 'Pausar ' + t.titulo : 'Escuchar ' + t.titulo}>
                    <img src={thumbGrande(t.yt)} alt=""/>
                    <span className={'rc-play' + (esEste && sonando ? ' sonando' : '')}>{esEste && sonando ? <span className="rc-eq grande"><i/><i/><i/><i/></span> : <Play size={30}/>}</span>
                  </button>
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
                      {t.votantes.map((v, j) => <li key={j} style={{ animationDelay: `${0.5 + j * 0.08}s` }}><Avatar user={v} size={22}/>{v.display}</li>)}
                    </ul>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {resto.length > 0 && fase === 'revelado' && (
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
