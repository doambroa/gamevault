import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Check, Monitor } from 'lucide-react';
import { consolaPorClave, claveConsola, imagenDeConsola } from '../data/consolas';
import './PlataformaSelect.css';

/** Miniatura con fondo transparente de una consola (la del catálogo, no la foto que haya puesto cada uno) */
export function ConsolaMini({ nombre }) {
  const src = imagenDeConsola(consolaPorClave(claveConsola(nombre)));
  return <span className="ps-mini">{src ? <img src={src} alt="" loading="lazy" draggable="false"/> : <Monitor size={16} aria-hidden="true"/>}</span>;
}
const plano = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* Lista desplegable de plataformas con su miniatura (un <select> normal no admite imágenes).
 * grupos = [{ titulo?, opciones: [{ value, nombre }] }]. Con teclado: flechas, Inicio/Fin, Intro, Escape y escribir el nombre. */
export default function PlataformaSelect({ label, value, onChange, grupos, vacio = '-- Selecciona --', error }) {
  const id = useId();
  const [abierta, setAbierta] = useState(false);
  const [foco, setFoco] = useState(0);
  const caja = useRef(null), boton = useRef(null), lista = useRef(null), tecleo = useRef({ t: 0, s: '' });
  const planas = useMemo(() => [{ value: '', nombre: vacio, nada: true }, ...grupos.flatMap(g => g.opciones)], [grupos, vacio]);
  const idx = Math.max(0, planas.findIndex(o => String(o.value) === String(value ?? '')));
  const elegida = planas[idx];

  useEffect(() => {
    if (!abierta) return;
    const fuera = e => { if (!caja.current?.contains(e.target)) setAbierta(false); };
    document.addEventListener('pointerdown', fuera);
    return () => document.removeEventListener('pointerdown', fuera);
  }, [abierta]);
  useEffect(() => {      // se desplaza solo la lista (scrollIntoView movería también la ventana)
    const l = lista.current, o = abierta && l?.querySelector(`[data-i="${foco}"]`); if (!o) return;
    const a = l.getBoundingClientRect(), b = o.getBoundingClientRect();
    if (b.top < a.top + 5) l.scrollTop -= a.top + 5 - b.top; else if (b.bottom > a.bottom - 5) l.scrollTop += b.bottom - a.bottom + 5;
  }, [abierta, foco]);

  const abrir = () => { setFoco(idx); setAbierta(true); };
  const elegir = i => { onChange(planas[i].value); setAbierta(false); boton.current?.focus(); };
  const teclas = e => {
    if (e.key === 'Tab') { setAbierta(false); return; }
    if (e.key === 'Escape') { if (abierta) { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setAbierta(false); } return; }
    if (e.key === 'Enter' || (e.key === ' ' && Date.now() - tecleo.current.t > 800)) { e.preventDefault(); if (abierta) elegir(foco); else abrir(); return; }
    const mueve = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (mueve || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      if (!abierta) { abrir(); return; }
      setFoco(f => (e.key === 'Home' ? 0 : e.key === 'End' ? planas.length - 1 : Math.max(0, Math.min(planas.length - 1, f + mueve))));
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {      // escribir «swi» salta a Switch
      e.preventDefault();
      const t = tecleo.current, ahora = Date.now(); t.s = (ahora - t.t > 800 ? '' : t.s) + plano(e.key); t.t = ahora;
      const k = planas.findIndex(o => !o.nada && plano(o.nombre).startsWith(t.s));
      const m = k >= 0 ? k : planas.findIndex(o => !o.nada && plano(o.nombre).includes(t.s));
      if (m >= 0) { setFoco(m); if (!abierta) setAbierta(true); }
    }
  };

  let n = 0;
  const fila = o => {
    const i = n++, sel = i === idx;
    return (
      <div key={i} id={`${id}-${i}`} data-i={i} role="option" aria-selected={sel} className={'ps-op' + (i === foco ? ' foco' : '') + (sel ? ' sel' : '')}
        onPointerMove={() => foco !== i && setFoco(i)} onClick={() => elegir(i)}>
        {o.nada ? <span className="ps-mini"/> : <ConsolaMini nombre={o.nombre}/>}
        <span className="ps-nombre">{o.nombre}</span>
        {sel && !o.nada && <Check size={14} aria-hidden="true"/>}
      </div>
    );
  };
  return (
    <div className="field ps" ref={caja}>
      {label && <span className="field-label" id={`${id}-l`}>{label}</span>}
      <button type="button" ref={boton} role="combobox" aria-haspopup="listbox" aria-expanded={abierta} aria-controls={`${id}-lista`} aria-labelledby={`${id}-l ${id}-v`}
        aria-activedescendant={abierta ? `${id}-${foco}` : undefined} className={'field-input ps-btn' + (error ? ' ps-error' : '')}
        onClick={() => (abierta ? setAbierta(false) : abrir())} onKeyDown={teclas}>
        {!elegida.nada && <ConsolaMini nombre={elegida.nombre}/>}
        <span id={`${id}-v`} className={'ps-nombre' + (elegida.nada ? ' ps-vacio' : '')}>{elegida.nombre}</span>
        <ChevronDown size={14} aria-hidden="true" className="ps-flecha"/>
      </button>
      {abierta && (
        <div className="ps-lista" id={`${id}-lista`} role="listbox" aria-labelledby={`${id}-l`} ref={lista} onMouseDown={e => e.preventDefault()}>
          {fila(planas[0])}
          {grupos.map((g, k) => g.opciones.length > 0 && (
            <div key={k} role="group" aria-label={g.titulo}>
              {g.titulo && <div className="ps-grupo" aria-hidden="true">{g.titulo}</div>}
              {g.opciones.map(fila)}
            </div>
          ))}
        </div>
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}
