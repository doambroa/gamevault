import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Loader } from 'lucide-react';
import { searchGames, getGameDetails, getGameScreenshots, rawgToJuego, fuenteDe } from '../utils/buscador';
import { claveConsola, consolaPorClave } from '../data/consolas';
import Sugerencias from './Sugerencias';

/* Campo «Nombre» que busca en IGDB (o RAWG) mientras escribes (como el de Nuevo juego).
 * Si se le pasa la consola, busca solo juegos de esa consola (si no hay ninguno, en todas).
 * Al elegir una sugerencia llama a onPick({ nombre, genero, desarrolladora, fechaLanzamiento, imagenes, descripcion, rawgId }). */
export default function RawgNombre({ value, onChange, onPick, plataforma = '', error, label = 'Nombre *', placeholder = 'Escribe el nombre del juego…' }) {
  const [sug, setSug] = useState([]);
  const [ver, setVer] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [todas, setTodas] = useState(false);
  const ref = useRef(null);
  const deb = useRef(null);
  const turno = useRef(0);      // las respuestas pueden llegar desordenadas: solo vale la de la última búsqueda
  const plat = plataforma && consolaPorClave(claveConsola(plataforma)) ? claveConsola(plataforma) : null;

  useEffect(() => {
    const fn = e => { if (ref.current && !ref.current.contains(e.target)) setVer(false); };
    document.addEventListener('mousedown', fn);
    return () => { document.removeEventListener('mousedown', fn); clearTimeout(deb.current); };
  }, []);

  const buscar = useCallback(async (q, p) => {
    const yo = ++turno.current;
    setCargando(true);
    try {
      let r = (await searchGames(q, 8, p)).filter(g => g.background_image);
      let t = false;
      if (p && !r.length) { r = (await searchGames(q, 8)).filter(g => g.background_image); t = true; }
      if (yo !== turno.current) return;
      setSug(r); setTodas(t); setVer(true);
    } catch { if (yo === turno.current) setSug([]); }
    if (yo === turno.current) setCargando(false);
  }, []);

  const cambiar = e => {
    const v = e.target.value;
    onChange(v);
    setVer(false);
    clearTimeout(deb.current); turno.current++;
    if (v.trim().length < 2) { setSug([]); setCargando(false); return; }
    setCargando(true);
    deb.current = setTimeout(() => buscar(v, plat), 400);
  };

  const elegir = async g => {
    setVer(false); setCargando(true);
    onChange(g.name);
    try {
      const [d, shots] = await Promise.all([getGameDetails(g.id), getGameScreenshots(g.id)]);
      const data = rawgToJuego(d);
      onPick?.({ fuente: fuenteDe([g]),
        nombre: d.name || g.name,
        genero: data.genero, desarrolladora: data.desarrolladora, fechaLanzamiento: data.fechaLanzamiento,
        imagenes: [...(d.background_image ? [d.background_image] : []), ...shots.slice(0, 3)],
        descripcion: (d.description_raw || '').slice(0, 200),
        rawgId: String(d.id || g.id),
      });
    } catch (e) { console.error('Ficha del juego', e); }
    setCargando(false);
  };

  return (
    <div className="field" style={{ position: 'relative' }} ref={ref}>
      <label className="field-label">
        {label}
        {cargando && <Loader size={12} className="spin" style={{ marginLeft: 6, color: 'var(--cyan)' }}/>}
        {!cargando && (value || '').length >= 2 &&
          <span style={{ fontSize: 10, color: 'var(--text-3)', marginLeft: 6 }}>
            {plat ? `Buscando solo juegos de ${plataforma}…` : 'Buscando mientras escribes…'}
          </span>}
      </label>
      <div style={{ position: 'relative' }}>
        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', pointerEvents: 'none' }}/>
        <input className="field-input" style={{ paddingLeft: 32 }} placeholder={placeholder} value={value} autoComplete="off"
          onChange={cambiar} onFocus={() => sug.length > 0 && setVer(true)} aria-label="Nombre del juego"/>
      </div>
      {error && <span className="field-error">{error}</span>}
      {ver && <Sugerencias juegos={sug} avisoTodas={todas ? plataforma : null} onElegir={elegir}/>}
    </div>
  );
}
