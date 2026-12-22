<script setup lang="ts">
import { computed } from 'vue';
import { SHIPS } from '@engine';
import { useGame } from '../store.ts';

const store = useGame();
const c = computed(() => store.can);
const head = computed(() => {
  const s = store.actor, i = store.paInfo;
  if (!store.myTurn) return store.humanTurn ? '…' : 'Espera tu turno';
  if (!s || !i) return store.can.reserve ? 'Elige un barco o despliega una reserva' : 'Elige un barco para activarlo';
  return `${SHIPS[s.cls].name}: ${i.pa} PA${i.active ? '' : ' al activarse'}`;
});
const confirmResign = (): void => { if (window.confirm('¿Rendirte? La victoria será para tu rival.')) void store.resign(); };
const confirmPass = (): void => { if (window.confirm('¿Pasar la ronda? Tus barcos sin activar no actuarán hasta la ronda siguiente.')) void store.pass(); };
</script>

<template>
  <div class="actions">
    <div class="act-head">{{ head }}</div>
    <div class="grid">
      <button :disabled="!c.turnPort" title="Virar 60° a babor (Q)" @click="store.turn('P')">⟲ Babor <small>{{ c.turnCost }} PA</small></button>
      <button :disabled="!c.turnStarboard" title="Virar 60° a estribor (E)" @click="store.turn('S')">Estribor ⟳ <small>{{ c.turnCost }} PA</small></button>
      <button :disabled="!c.port" :class="{ on: store.aim === 'port' }" @click="store.startAim('port')">Fuego babor</button>
      <button :disabled="!c.starboard" :class="{ on: store.aim === 'starboard' }" @click="store.startAim('starboard')">Fuego estribor</button>
      <button :disabled="!c.board" :class="{ on: store.aim === 'board' }" @click="store.startAim('board')">Abordar</button>
      <button :disabled="!c.explore" @click="store.explore()">Explorar <small>2 PA</small></button>
      <button :disabled="!c.chest" :class="{ on: store.chestOpen !== null }" @click="store.toggleChest()">Cofre</button>
      <button :disabled="!c.repair" title="Gasta la activación entera: +15 PV en una isla, +30 en tu base" @click="store.repair()">Reparar</button>
      <button v-if="c.reserve" class="wide" :class="{ on: store.aim === 'reserve' }" @click="store.startReserve(0)">Desplegar reserva</button>
      <button class="wide primary" :disabled="!c.end" title="Espacio" @click="store.endActivation()">Terminar turno</button>
      <button class="wide ghost" :disabled="!c.pass" @click="confirmPass">Pasar ronda</button>
      <button v-if="store.online" class="wide ghost danger" @click="confirmResign">Rendirse</button>
    </div>
    <div v-if="store.aim === 'port' || store.aim === 'starboard'" class="hint">Pulsa un barco enemigo dentro del abanico naranja.</div>
    <div v-else-if="store.aim === 'board'" class="hint">Pulsa un barco enemigo adyacente.</div>
    <div v-else-if="store.aim === 'reserve'" class="hint">Pulsa un hexágono verde de tu base.</div>
  </div>
</template>
