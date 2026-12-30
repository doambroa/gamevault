import React from 'react';
import { precioSalidaJuego, precioSalidaConsola, eur } from '../data/consolas';

/** Precio de salida de un juego en una tabla: exacto, o «≈ 60 €» (lo habitual en esa consola) si no se conoce */
export function PrecioSalida({ juego, plataforma }) {
  const p = precioSalidaJuego(juego, plataforma);
  if (!p) return <span className="ps-aprox">—</span>;
  if (p.aprox) return <span className="ps-aprox" title="No se conoce el precio exacto: es lo que solía costar una novedad de esa consola">≈ {p.precio} €</span>;
  return <span title={p.fuente ? `Precio oficial en ${p.fuente}` : 'Puesto a mano'}>{eur(p.precio)}</span>;
}
/** «Salió a 469,99 € · Yo pagué 300,00 €» en el detalle de una consola */
export function PreciosConsola({ plat }) {
  const s = precioSalidaConsola(plat);
  if (!s && !plat.precio) return null;
  return (
    <p className="pc-precios">
      {s && <span>Precio de salida: <b>{eur(s.precio)}</b>{s.pesetas ? ` (${s.pesetas.toLocaleString('es-ES')} pesetas)` : ''}</span>}
      {plat.precio ? <span>Pagado: <b className="pc-pagado">{eur(plat.precio)}</b></span> : null}
    </p>
  );
}
