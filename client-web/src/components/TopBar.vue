<script setup lang="ts">
import { computed } from 'vue';
import { scoreOf, MAX_ROUNDS } from '@engine';
import { PLAYER_NAME, useGame } from '../store.ts';
import Compass from './Compass.vue';

const store = useGame();
const info = computed(() => {
  store.rev;
  const g = store.game; if (!g) return null;
  return { round: g.round, last: g.lastRound, wind: g.wind, current: g.current, phase: g.phase, scores: [scoreOf(g, 0), scoreOf(g, 1)] };
});
const timer = computed(() => (store.screen === 'deploy' ? store.deployTime : store.online ? store.timeLeft : store.humanTurn && store.useTimer ? store.timeLeft : null));
const who = computed(() => {
  const i = info.value; if (!i) return '';
  if (store.screen === 'deploy') return `Despliegue · ${PLAYER_NAME(store.deployPlayer)}`;
  if (i.phase === 'over') return 'Partida terminada';
  if (store.online) return store.isHuman(i.current) ? 'Tu turno' : 'Turno del rival';
  if (!store.isHuman(i.current)) return store.botThinking ? 'El bot está pensando…' : 'Turno del bot';
  return store.mode === 'bot' ? 'Tu turno' : `Turno del ${PLAYER_NAME(i.current)}`;
});
</script>

<template>
  <div v-if="info" class="topbar">
    <div class="tb-left">
      <div v-if="store.screen === 'deploy'" class="round">Pre-fase de <b>despliegue</b></div>
      <div v-else class="round">Ronda <b>{{ Math.max(1, info.round) }}</b><small>/{{ MAX_ROUNDS }}</small><span v-if="info.last < MAX_ROUNDS" class="grace"> · última: {{ info.last }}</span></div>
      <div class="who" :class="`p${store.screen === 'deploy' ? store.deployPlayer : info.current}`">{{ who }}</div>
    </div>
    <div class="tb-center"><Compass :wind="info.wind" /></div>
    <div class="tb-right">
      <div class="timer" :class="{ low: timer !== null && timer <= 5 && store.screen !== 'deploy' }">
        <svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2" /><path d="M12 13V9M10 3h4M18 6l1.5-1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
        <span>{{ timer ?? '—' }}</span>
      </div>
      <div class="scores">
        <span class="p0" title="Puntuación del Jugador 1">{{ info.scores[0] }}</span>
        <span class="vs">·</span>
        <span class="p1" title="Puntuación del Jugador 2">{{ info.scores[1] }}</span>
      </div>
      <div class="warning">Zona roja (2 hex): cañones de base (-50% PV máx.)</div>
    </div>
  </div>
</template>
