import test from 'node:test';
import assert from 'node:assert/strict';
import { STYLES } from '../src/bot.ts';
import { OPEN, STARTER } from '../src/league.ts';
import { playMatch } from '../src/sim.ts';

test('los bots juegan partidas completas y legales con todos los estilos y flotas', () => {
  const fleets = [...STARTER, ...OPEN]; const styles = Object.values(STYLES);
  for (let i = 0; i < 16; i++) {
    const { result, game } = playMatch(i, { fleet: fleets[i], style: styles[i % styles.length] }, { fleet: fleets[(i + 5) % fleets.length], style: styles[(i + 2) % styles.length] });
    assert.equal(game.phase, 'over');
    assert.ok(result.scores.every((s) => s >= 0));
    assert.ok(result.deposited[0] + result.deposited[1] > 0, 'nadie ha descargado nada');
  }
});

test('misma semilla, misma partida', () => {
  const a = { fleet: STARTER[0], style: STYLES.corsario }, b = { fleet: STARTER[7], style: STYLES.bloqueador };
  assert.deepEqual(playMatch(3, a, b).result, playMatch(3, a, b).result);
});
