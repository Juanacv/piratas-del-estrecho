import { mod6 } from './hex.ts';

export const WIND_CHANGE_EVERY_ROUNDS = 4;
export const MIN_PA = 3;
/** Direccion aleatoria en la ronda 1 y cambio aleatorio al inicio de las rondas 1, 5, 9 y 13. */
export const windChangesAtRound = (round: number): boolean => (round - 1) % WIND_CHANGE_EVERY_ROUNDS === 0;

/** Diferencia angular minima (0..3 pasos de 60 grados) entre el rumbo inicial del barco y la direccion del viento. */
export const windDelta = (bow: number, wind: number): number => {
  const d = mod6(bow - wind);
  return Math.min(d, 6 - d);
};
/** 0 popa +1 | 1 aleta +1 | 2 traves 0 | 3 proa -1. */
export const windModifier = (delta: number): number => (delta <= 1 ? 1 : delta === 2 ? 0 : -1);

/** PA al activarse: max(3, paBase + modificador de viento), con el rumbo inicial de la activacion. */
export const activationPa = (basePa: number, bow: number, wind: number): number =>
  Math.max(MIN_PA, basePa + windModifier(windDelta(bow, wind)));
