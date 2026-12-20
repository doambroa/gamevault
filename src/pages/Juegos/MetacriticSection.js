import React, { useState } from 'react';
import { RefreshCw, ExternalLink } from 'lucide-react';
import Metacritic from '../../components/Metacritic';

const api = window.api;

/* Nota de Metacritic en el detalle del juego, con «Actualizar» (la busca en RAWG) */
export default function MetacriticSection({ juego, onUpdated }) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [nota, setNota] = useState(undefined);       // la recién buscada (si no, la del juego)
  const n = nota !== undefined ? nota : juego.metacritic;
  const actualizar = async () => {
    if (!api?.juegos?.metacriticFetch) return;
    setCargando(true); setError('');
    try {
      const r = await api.juegos.metacriticFetch({ id: juego.id });
      if (r?.ok) { setNota(r.metacritic); onUpdated?.(); }
      else { setNota(null); setError(r?.error || 'Sin nota'); onUpdated?.(); }
    } catch { setError('No se pudo conectar con RAWG'); }
    finally { setCargando(false); }
  };
  const buscarEn = 'https://www.metacritic.com/search/' + encodeURIComponent(juego.metacriticNombre || juego.nombre) + '/?category=13';
  return (
    <div className="jp-data jp-meta" key={juego.id}>
      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:10 }}>
        <p className="jp-section-title" style={{ margin:0 }}>Metacritic</p>
        <button className="jp-mini-btn" onClick={actualizar} disabled={cargando} title="Buscar la nota de Metacritic (vía RAWG)">
          <RefreshCw size={11} className={cargando ? 'spin' : ''}/>{cargando ? 'Buscando…' : 'Actualizar'}
        </button>
      </div>
      {n != null ? (
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <Metacritic nota={n} size="lg"/>
          <div style={{ fontSize:12, color:'var(--text-2)', lineHeight:1.5 }}>
            {juego.metacriticNombre && juego.metacriticNombre !== juego.nombre && <div>Para «{juego.metacriticNombre}»</div>}
            <a href={buscarEn} target="_blank" rel="noreferrer" style={{ color:'var(--text-2)', display:'inline-flex', alignItems:'center', gap:4 }}>Ver en Metacritic <ExternalLink size={11}/></a>
          </div>
        </div>
      ) : (
        <p style={{ fontSize:12, color:'var(--text-3)', margin:0 }}>
          {cargando ? 'Buscando la nota…' : error || (juego.metacriticFetched ? 'Metacritic no tiene nota para este juego (o no se encontró con seguridad). Puedes ponerla a mano en «Editar».' : 'Aún sin buscar: se busca sola en segundo plano, o pulsa Actualizar.')}
        </p>
      )}
    </div>
  );
}
