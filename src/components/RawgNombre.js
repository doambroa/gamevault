import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Loader } from 'lucide-react';
import { searchGames, getGameDetails, getGameScreenshots, rawgToJuego, PLATAFORMA_RAWG } from '../utils/rawg';
import { claveConsola } from '../data/consolas';

/* Campo «Nombre» que busca en RAWG mientras escribes (como el de Nuevo juego).
 * Si se le pasa la consola, busca solo juegos de esa consola (si no hay ninguno, en todas).
 * Al elegir una sugerencia llama a onPick({ nombre, genero, desarrolladora, fechaLanzamiento, imagenes, descripcion, rawgId }). */
export default function RawgNombre({ value, onChange, onPick, plataforma = '', error, label = 'Nombre *', placeholder = 'Escribe el nombre del juego…' }) {
  const [sug, setSug] = useState([]);
  const [ver, setVer] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [todas, setTodas] = useState(false);
  const ref = useRef(null);
  const deb = useRef(null);
  const plat = plataforma ? PLATAFORMA_RAWG[claveConsola(plataforma)] || null : null;

  useEffect(() => {
    const fn = e => { if (ref.current && !ref.current.contains(e.target)) setVer(false); };
    document.addEventListener('mousedown', fn);
    return () => { document.removeEventListener('mousedown', fn); clearTimeout(deb.current); };
  }, []);

  const buscar = useCallback(async (q, p) => {
    setCargando(true);
    try {
      let r = (await searchGames(q, 8, p)).filter(g => g.background_image);
      let t = false;
      if (p && !r.length) { r = (await searchGames(q, 8)).filter(g => g.background_image); t = true; }
      setSug(r); setTodas(t); setVer(true);
    } catch { setSug([]); }
    setCargando(false);
  }, []);

  const cambiar = e => {
    const v = e.target.value;
    onChange(v);
    setVer(false);
    clearTimeout(deb.current);
    if (v.trim().length < 2) { setSug([]); return; }
    setCargando(true);
    deb.current = setTimeout(() => buscar(v, plat), 400);
  };

  const elegir = async g => {
    setVer(false); setCargando(true);
    onChange(g.name);
    try {
      const [d, shots] = await Promise.all([getGameDetails(g.id), getGameScreenshots(g.id)]);
      const data = rawgToJuego(d);
      onPick?.({
        nombre: d.name || g.name,
        genero: data.genero, desarrolladora: data.desarrolladora, fechaLanzamiento: data.fechaLanzamiento,
        imagenes: [...(d.background_image ? [d.background_image] : []), ...shots.slice(0, 3)],
        descripcion: (d.description_raw || '').slice(0, 200),
        rawgId: String(d.id || g.id),
      });
    } catch (e) { console.error('RAWG', e); }
    setCargando(false);
  };

  return (
    <div className="field" style={{ position: 'relative' }} ref={ref}>
      <label className="field-label">
        {label}
        {cargando && <Loader size={12} className="spin" style={{ marginLeft: 6, color: 'var(--cyan)' }}/>}
        {!cargando && (value || '').length >= 2 &&
          <span style={{ fontSize: 10, color: 'var(--text-3)', marginLeft: 6 }}>
            {plat ? `Buscando en RAWG solo juegos de ${plataforma}…` : 'Buscando en RAWG mientras escribes…'}
          </span>}
      </label>
      <div style={{ position: 'relative' }}>
        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', pointerEvents: 'none' }}/>
        <input className="field-input" style={{ paddingLeft: 32 }} placeholder={placeholder} value={value} autoComplete="off"
          onChange={cambiar} onFocus={() => sug.length > 0 && setVer(true)} aria-label="Nombre del juego"/>
      </div>
      {error && <span className="field-error">{error}</span>}
      {ver && sug.length > 0 && (
        <div className="sug-dropdown">
          {todas && <div className="sug-aviso">No hay nada de {plataforma} con ese nombre en RAWG: te enseño de todas las consolas</div>}
          {sug.map(g => (
            <div key={g.id} className="sug-item" onMouseDown={e => { e.preventDefault(); elegir(g); }}>
              {g.background_image && <img className="sug-img" src={g.background_image} alt=""/>}
              <div className="sug-info">
                <p className="sug-name">{g.name}</p>
                <p className="sug-meta">{g.released || ''}{g.genres?.length ? ` · ${g.genres[0].name}` : ''}</p>
              </div>
              <div className="sug-hint">↵ autorellenar</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
