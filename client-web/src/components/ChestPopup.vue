<script setup lang="ts">
import { computed } from 'vue';
import { type Ingot } from '@engine';
import { useGame } from '../store.ts';

// Popup en bocadillo sobre el cofre: matriz 4x2 (islas normales) o 4x3 (central) con los lingotes que quedan.
const store = useGame();
const ING: Record<Ingot, string> = { 50: 'plata', 100: 'oro', 150: 'platino' };
const data = computed(() => {
  store.rev; store.camRev;
  const g = store.game; const id = store.chestOpen;
  if (!g || id === null) return null;
  const isl = g.map.islands[id]; const pos = store.chestScreen(id); if (!pos) return null;
  const size = store.chestSize(isl);
  const items: (Ingot | null)[] = [...[...isl.chest].sort((a, b) => b - a), ...Array<null>(Math.max(0, size - isl.chest.length)).fill(null)];
  const s = store.actor;
  return { pos, items, central: isl.central, free: s ? s.stats.hold - s.hold.length : 0 };
});
</script>

<template>
  <div v-if="data" class="chest-pop" :style="{ left: `${data.pos.x}px`, top: `${data.pos.y}px` }">
    <div class="bubble">
      <div class="title">{{ data.central ? 'Isla central' : 'Cofre' }} · hueco en bodega: {{ data.free }}</div>
      <div class="ingots">
        <button v-for="(x, i) in data.items" :key="i" :class="x ? ING[x] : 'gone'" :disabled="!x || data.free === 0" :title="x ? `${ING[x]} (${x})` : ''" @click="x && store.loadIngot(x)">
          <span v-if="x">{{ x }}</span>
        </button>
      </div>
      <div class="foot">Cargar no cuesta PA · <a @click="store.closePopup()">cerrar</a></div>
    </div>
  </div>
</template>
