<script setup lang="ts">
import { computed } from 'vue';
import { SHIPS } from '@engine';
import { PLAYER_NAME, useGame } from '../store.ts';
import ShipIcon from './ShipIcon.vue';

// Pre-fase de despliegue: elegir los 3 barcos de los huecos, colocarlos en las someras de la base y orientarlos.
const store = useGame();
const fleet = computed(() => { store.rev; return store.game ? store.game.players[store.deployPlayer].fleet : []; });
const slotOf = (i: number): number => store.deployPlaced.findIndex((x) => x.fleetIndex === i);
</script>

<template>
  <div class="panel fleet left deploy" :class="`p${store.deployPlayer}`">
    <h3>Despliegue <span v-if="store.mode === 'hotseat'">· {{ PLAYER_NAME(store.deployPlayer) }}</span></h3>
    <p class="hint">Elige 3 barcos y pulsa los hexágonos verdes de tu base. Los demás quedan en la reserva.</p>
    <div v-for="(c, i) in fleet" :key="i" class="card" :class="{ placed: slotOf(i) >= 0, pick: store.deployPick === i, sel: slotOf(i) >= 0 && store.deploySel === slotOf(i) }" @click="store.pickDeployShip(i)">
      <ShipIcon :cls="c" :owner="store.deployPlayer" :size="40" />
      <div class="card-body">
        <div class="name">{{ SHIPS[c].name }}</div>
        <div class="sub">{{ slotOf(i) >= 0 ? `Hueco ${slotOf(i) + 1}` : store.deployPick === i ? 'Elige hexágono…' : 'Reserva' }}</div>
      </div>
    </div>
    <div class="grid">
      <button :disabled="store.deploySel === null" @click="store.rotateDeploy(-1)">⟲ Girar</button>
      <button :disabled="store.deploySel === null" @click="store.rotateDeploy(1)">Girar ⟳</button>
      <button class="wide ghost" :disabled="store.deploySel === null" @click="store.removeDeploy()">Quitar del hueco</button>
      <button class="wide ghost" @click="store.autoDeploy()">Colocar automáticamente</button>
      <button class="wide primary" :disabled="store.deployPlaced.length !== 3" @click="store.confirmDeploy()">Confirmar despliegue</button>
    </div>
    <p class="hint">El viento se sortea al empezar la ronda 1: a favor da +1 PA y en contra −1 PA.</p>
  </div>
</template>
