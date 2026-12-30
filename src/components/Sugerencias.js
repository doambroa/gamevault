import React from 'react';
import { thumb } from '../utils/imgSrc';
import { fuenteDe } from '../utils/buscador';

const fecha = f => { const m = String(f || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

/** Lista de juegos encontrados mientras se escribe el nombre (Nuevo juego y Lista de deseos) */
export default function Sugerencias({ juegos, avisoTodas, onElegir }) {
  if (!juegos.length) return null;
  return (
    <div className="sug-dropdown">
      {avisoTodas && <div className="sug-aviso">No hay nada de {avisoTodas} con ese nombre: te enseño de todas las consolas</div>}
      {juegos.map(g => (
        <div key={g.id} className="sug-item" onMouseDown={e => { e.preventDefault(); onElegir(g); }}>
          {g.background_image && <img className={'sug-img' + (/\/t_cover_/.test(g.background_image) ? ' vertical' : '')} src={thumb(g.background_image, 200)} alt=""/>}
          <div className="sug-info">
            <p className="sug-name">{g.name}</p>
            <p className="sug-meta">{[fecha(g.released), g.genres?.[0]?.name, g.developers?.[0]?.name].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="sug-hint">↵ autorellenar</div>
        </div>
      ))}
      <div className="sug-fuente">Datos de {fuenteDe(juegos)}</div>
    </div>
  );
}
