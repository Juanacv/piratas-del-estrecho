export const sumIngots = (ingots: readonly number[]): number => ingots.reduce((s, v) => s + v, 0);

export interface ScoreInput {
  readonly depositedInBase: readonly number[];   // valores de los lingotes descargados en la base
  readonly onSurvivingShips: readonly number[];  // lingotes en bodegas de barcos propios a flote
  readonly fleetValueAfloat?: number;            // suma de costes de los barcos vivos en el mar (desempate)
}
export const HOLD_VALUE_PCT = 50;

/** 100 % de lo descargado en base + 50 % de lo que siga en bodegas a flote. Hundir barcos NO da puntos. */
export const finalScore = (s: ScoreInput): number =>
  sumIngots(s.depositedInBase) + Math.floor((sumIngots(s.onSurvivingShips) * HOLD_VALUE_PCT) / 100);

/** >0 gana A, <0 gana B, 0 victoria compartida. Desempate: 1) mas oro descargado en base, 2) mayor valor de flota viva. */
export const compareScores = (a: ScoreInput, b: ScoreInput): number => {
  const d = finalScore(a) - finalScore(b);
  if (d !== 0) return d;
  const base = sumIngots(a.depositedInBase) - sumIngots(b.depositedInBase);
  if (base !== 0) return base;
  return (a.fleetValueAfloat ?? 0) - (b.fleetValueAfloat ?? 0);
};
