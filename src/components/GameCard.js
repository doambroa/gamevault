import React, { useState } from 'react';
import { Gamepad2, BookOpen, Check, Clock, Star } from 'lucide-react';
import { firstImg } from '../utils/imgSrc';
import { fmtHours } from '../utils/hltb';
import { ESTADO_CF } from '../community/creditos';
import Metacritic from './Metacritic';
import { PrecioSalida } from './PrecioSalida';
import { precioSalidaJuego, eur } from '../data/consolas';

/* Tarjeta de juego con la carátula bien grande. La usan «Juegos», el detalle de consola
 * y las colecciones de otras personas (ahí sin acciones). */
export default function GameCard({ juego, showPlat = false, credito = null, active = false, onClick, actions = null, metric = null }) {
  const src = firstImg(juego.imagenes, 640);
  const vertical = /\/t_cover_|igdb.*\/co\w+\.jpg$/.test(src || '');      // carátula de IGDB: entera, sobre ella misma difuminada
  const [roto, setRoto] = useState(false);
  const anio = (juego.fechaLanzamiento || '').slice(0, 4);
  const horas = metric && juego[metric] > 0 ? juego[metric] : juego.hltbMain;
  return (
    <div className={'gcard' + (active ? ' active' : '')} onClick={onClick} role="button" tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter') onClick?.(); }}>
      <div className="gcard-img">
        {src && !roto
          ? <>{vertical && <span className="gcard-fondo" style={{ backgroundImage: `url("${src}")` }}/>}
              <img src={src} alt="" loading="lazy" className={vertical ? 'vertical' : undefined} onError={() => setRoto(true)}/></>
          : <div className="gcard-noimg"><Gamepad2 size={34}/><span>{juego.nombre}</span></div>}
        <div className="gcard-tags">
          {credito?.e === 'terminado' && <span className="gcard-tag gcard-tag-done" title={`Terminado${credito.y ? ' en ' + credito.y : ''} (Créditos Finales)`}><Check size={11}/> Terminado</span>}
          {credito && credito.e !== 'terminado' && <span className="gcard-tag" title="Créditos Finales">{ESTADO_CF[credito.e]?.txt}</span>}
          {juego.estado === 'Digital' && <span className="gcard-tag gcard-tag-dig">Digital</span>}
          {juego.unidades > 1 && <span className="gcard-tag">×{juego.unidades}</span>}
        </div>
        {juego.metacritic != null && <span className="gcard-mc"><Metacritic nota={juego.metacritic}/></span>}
        {juego.prestadoA && <div className="gcard-loan"><BookOpen size={12}/> Lo tiene {juego.prestadoA}</div>}
        {actions && <div className="gcard-actions" onClick={e => e.stopPropagation()}>{actions}</div>}
      </div>
      <div className="gcard-body">
        <div className="gcard-title" title={juego.nombre}>{juego.nombre}</div>
        <div className="gcard-meta">
          {showPlat && juego.plataformaNombre && <span className="gcard-plat">{juego.plataformaNombre}</span>}
          {anio && <span>{anio}</span>}
          {!showPlat && juego.genero && <span>{juego.genero}</span>}
          {horas > 0 && <span className="gcard-h"><Clock size={10}/> {fmtHours(horas)}</span>}
          {juego.valoracion ? <span className="gcard-nota"><Star size={10}/> {juego.valoracion}</span> : null}
        </div>
        {(precioSalidaJuego(juego) || (actions && juego.precio > 0)) && (
          <div className="gcard-precios">
            {precioSalidaJuego(juego) && <span>Salida <PrecioSalida juego={juego}/></span>}
            {actions && juego.precio > 0 && <span className="gcard-pagado">Pagado {eur(juego.precio)}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
