import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { fechaDia, fmtDia, ytWatch } from './util';

/* Listado de todos los temas usados en todos los retos, para mirar antes de proponer uno.
 * Sale plegado, pero el Ctrl+F del navegador lo encuentra igualmente (hidden="until-found"): al buscar, se despliega solo.
 * Donde no hay Ctrl+F propio (app de escritorio) o el navegador no sabe hacer eso, Ctrl+F lo abre con su buscador.
 * Solo se enseña mientras el reto está en marcha: al terminar desaparece. */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const nativo = () => window.api?.platform !== 'electron' && !/Electron/i.test(navigator.userAgent) && 'onbeforematch' in document.body;

export function temasUsados(playlists) {
  const l = [];
  for (const p of playlists || []) {
    if (p.estado === 'borrador') continue;
    const tope = p.estado === 'terminado' ? Infinity : p.hoy;      // lo de mañana no se destripa
    for (const [d, ap] of Object.entries(p.aportes || {})) {
      const dia = Number(d); if (dia > tope) continue;
      for (const [k, a] of Object.entries(ap)) {
        l.push({ id: `${p.id}-${dia}-${k}`, yt: a.yt, titulo: a.titulo || 'Vídeo de YouTube sin título', evento: p.titulo, dia,
          fecha: p.inicio ? fmtDia(fechaDia(p.inicio, dia), { day: 'numeric', month: 'short', year: 'numeric' }) : '', quien: a.quien?.display || '' });
      }
    }
  }
  return l.sort((a, b) => a.titulo.localeCompare(b.titulo, 'es', { sensitivity: 'base', numeric: true }) || a.fecha.localeCompare(b.fecha));
}

export default function TemasUsados({ playlists }) {
  const temas = useMemo(() => temasUsados(playlists), [playlists]);
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const caja = useRef(null);
  const buscador = useRef(null);

  // React no sabe escribir hidden="until-found": se pone a mano
  useLayoutEffect(() => {
    const el = caja.current; if (!el) return;
    if (abierto) el.removeAttribute('hidden'); else el.setAttribute('hidden', 'until-found');
  }, [abierto]);
  // el navegador avisa justo antes de enseñar lo que ha encontrado dentro
  useEffect(() => {
    const el = caja.current; if (!el) return;
    const f = () => setAbierto(true);
    el.addEventListener('beforematch', f);
    return () => el.removeEventListener('beforematch', f);
  }, []);
  useEffect(() => {
    if (nativo()) return;
    const f = e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f') return;
      if (document.querySelector('.modal-overlay, .rc')) return;
      e.preventDefault(); setAbierto(true);
      setTimeout(() => { buscador.current?.scrollIntoView({ block: 'center' }); buscador.current?.focus(); buscador.current?.select(); }, 30);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);

  const palabras = norm(q).split(/\s+/).filter(Boolean);
  const casa = t => { if (!palabras.length) return true; const s = norm(`${t.titulo} ${t.quien} ${t.evento}`); return palabras.every(p => s.includes(p)); };
  const vistos = temas.filter(casa);
  if (!temas.length) return null;
  return (
    <section className={'tu-box' + (abierto ? ' abierto' : '')}>
      <button type="button" className="tu-cab" aria-expanded={abierto} aria-controls="temas-usados" onClick={() => { setAbierto(a => !a); setQ(''); }}>
        <Search size={17}/>
        <span><b>¿Ya se ha usado tu tema?</b><small>Los {temas.length} temas de todos los retos. Pulsa Ctrl+F y busca por nombre, o despliega la lista</small></span>
        <ChevronDown size={18} className="tu-flecha"/>
      </button>
      <div id="temas-usados" ref={caja} className="tu-cuerpo">
        <div className="tu-buscar">
          <Search size={14}/>
          <input ref={buscador} value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar tema, juego o persona…" aria-label="Buscar en los temas usados"/>
          {q && <button type="button" onClick={() => { setQ(''); buscador.current?.focus(); }} aria-label="Borrar la búsqueda"><X size={14}/></button>}
          <small>{q ? `${vistos.length} de ${temas.length}` : `${temas.length} temas`}</small>
        </div>
        <ul className="tu-lista">
          {vistos.map(t => (
            <li key={t.id}>
              <a href={ytWatch(t.yt)} target="_blank" rel="noreferrer">{t.titulo}</a>
              <span>{t.evento} · día {t.dia}{t.fecha && ` (${t.fecha})`}{t.quien && ` · ${t.quien}`}</span>
            </li>
          ))}
        </ul>
        {q && !vistos.length && <p className="tu-nada">Ningún tema usado coincide con «{q}».</p>}
      </div>
    </section>
  );
}
