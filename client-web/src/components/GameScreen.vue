<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { rivalOf } from '@engine';
import { useGame } from '../store.ts';
import GameBoard from './GameBoard.vue';
import TopBar from './TopBar.vue';
import FleetPanel from './FleetPanel.vue';
import ActionPanel from './ActionPanel.vue';
import DeployPanel from './DeployPanel.vue';
import ChestPopup from './ChestPopup.vue';
import EndOverlay from './EndOverlay.vue';

const store = useGame();
const me = computed(() => store.viewer);
const key = (e: KeyboardEvent): void => {
  if (e.target instanceof HTMLInputElement) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { store.aim = null; store.closePopup(); }
  else if (k === 'q' && store.can.turnPort) void store.turn('P');
  else if (k === 'e' && store.can.turnStarboard) void store.turn('S');
  else if (k === ' ' && store.can.end) { e.preventDefault(); void store.endActivation(); }
};
onMounted(() => window.addEventListener('keydown', key));
onBeforeUnmount(() => window.removeEventListener('keydown', key));
</script>

<template>
  <div class="screen game">
    <GameBoard />
    <TopBar />
    <DeployPanel v-if="store.screen === 'deploy'" />
    <FleetPanel v-else :player="me" :mine="true"><ActionPanel v-if="store.screen === 'play'" /></FleetPanel>
    <FleetPanel :player="rivalOf(me)" :mine="false" />
    <ChestPopup />
    <div class="log">
      <div v-for="l in store.log" :key="l.id" :class="l.p === null ? 'sys' : `p${l.p}`">{{ l.text }}</div>
    </div>
    <div v-if="store.screen === 'deploy' && store.waitingRival" class="wait-overlay"><div>Despliegue enviado. Esperando al rival…</div></div>
    <div v-if="store.online && !store.connected" class="net-banner">Conexión perdida. Reconectando…</div>
    <EndOverlay />
  </div>
</template>
