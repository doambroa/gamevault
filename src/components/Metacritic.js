import React from 'react';
import { colorMetacritic } from '../core/metacritic';

/* Nota de Metacritic con sus colores (verde ≥ 75, amarillo 50–74, rojo < 50) */
export default function Metacritic({ nota, size = 'sm', title }) {
  if (nota == null || nota === '') return null;
  const n = Number(nota);
  return (
    <span className={`mc mc-${colorMetacritic(n)} mc-${size}`} title={title || `Metacritic: ${n}`} aria-label={`Metacritic ${n}`}>{n}</span>
  );
}
