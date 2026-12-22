// Aparejo y casco de cada clase: lo usan el modelo 3D (models.ts) y la silueta 2D (ShipIcon.vue), para que cada barco
// se reconozca por su forma y no solo por el tamano.
//  - Balandro: un palo con vela cangreja (longitudinal) y foque.
//  - Goleta: dos palos, ambos con velas cangrejas; casco estrecho y raso, sin castillos.
//  - Bergantin: trinquete con velas cuadras y mayor con cangreja; una fila corta de portas.
//  - Fragata: tres palos con tres velas cuadras cada uno; casco largo y bajo con una fila larga de portas.
//  - Galeon: casco ancho, castillo de popa alto y dorado, castillo de proa, dos filas de portas y mesana latina.
import type { ShipClass } from '@engine';

export type SailKind = 'square' | 'gaff' | 'lateen';
export interface Mast { x: number; h: number; sail: SailKind; tiers: number }
export interface Rig {
  width: number;   // manga relativa a la eslora
  hullH: number;   // altura del casco relativa a la eslora
  masts: Mast[];   // x relativa a la eslora (+ proa), h relativa a la altura maxima del palo
  jib: boolean;    // foque y botalon
  stern: number;   // altura del castillo de popa (en alturas de casco; 0 = sin castillo)
  fore: number;    // altura del castillo de proa
  gunRows: number; // filas de portas
  ports: number;   // portas por fila y costado
  gilt: boolean;   // dorados (galeon)
}

export const RIGS: Record<ShipClass, Rig> = {
  sloop: { width: 0.32, hullH: 0.15, masts: [{ x: 0.1, h: 0.82, sail: 'gaff', tiers: 1 }], jib: true, stern: 0, fore: 0, gunRows: 0, ports: 0, gilt: false },
  schooner: {
    width: 0.26, hullH: 0.13,
    masts: [{ x: 0.2, h: 0.78, sail: 'gaff', tiers: 1 }, { x: -0.1, h: 0.88, sail: 'gaff', tiers: 1 }],
    jib: true, stern: 0, fore: 0, gunRows: 0, ports: 0, gilt: false,
  },
  brigantine: {
    width: 0.32, hullH: 0.16,
    masts: [{ x: 0.2, h: 0.86, sail: 'square', tiers: 2 }, { x: -0.12, h: 0.92, sail: 'gaff', tiers: 1 }],
    jib: true, stern: 0.6, fore: 0, gunRows: 1, ports: 3, gilt: false,
  },
  frigate: {
    width: 0.29, hullH: 0.16,
    masts: [{ x: 0.27, h: 0.86, sail: 'square', tiers: 3 }, { x: 0.03, h: 1, sail: 'square', tiers: 3 }, { x: -0.21, h: 0.8, sail: 'square', tiers: 2 }],
    jib: true, stern: 0.6, fore: 0.3, gunRows: 1, ports: 6, gilt: false,
  },
  galleon: {
    width: 0.4, hullH: 0.21,
    masts: [{ x: 0.22, h: 0.78, sail: 'square', tiers: 2 }, { x: -0.02, h: 0.9, sail: 'square', tiers: 2 }, { x: -0.25, h: 0.66, sail: 'lateen', tiers: 1 }],
    jib: false, stern: 1.4, fore: 0.9, gunRows: 2, ports: 4, gilt: true,
  },
};

/** Puntos (x hacia proa, y hacia arriba) de una vela longitudinal, relativos al pie del palo; `L` eslora, `h` altura del palo. */
export const foreAftSail = (m: Mast, L: number, h: number): [number, number][] => {
  if (m.sail === 'lateen') return [[L * 0.14, h * 0.28], [-L * 0.3, h * 1.02], [-L * 0.2, h * 0.22]];
  const a = Math.min(L * 0.3, (m.x + 0.47) * L); // la botavara no pasa de la popa
  return [[0, h * 0.14], [0, h * 0.86], [-a, h * 0.98], [-a * 1.04, h * 0.16]];
};

/** Puntos del foque: del tope del primer palo al extremo del botalon. */
export const jibSail = (firstX: number, L: number, h: number): [number, number][] =>
  [[firstX, h * 0.84], [L * 0.62, h * 0.06], [firstX + L * 0.03, h * 0.16]];

/** Velas cuadras de un palo: centro vertical, ancho (en mangas) y alto, de abajo arriba. */
export const squareSails = (m: Mast, h: number): { y: number; w: number; sh: number }[] => {
  const span = h * 0.68; const sh = (span / m.tiers) * 0.92;
  return Array.from({ length: m.tiers }, (_, i) => ({ y: h * 0.28 + (span / m.tiers) * (i + 0.5), w: 1.55 * (1 - 0.14 * i), sh }));
};
