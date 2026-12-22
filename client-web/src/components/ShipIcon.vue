<script setup lang="ts">
import { computed } from 'vue';
import { SHIPS, TEAM_COLORS, type PlayerId, type ShipClass } from '@engine';
// Silueta 2D del barco para paneles y tienda (numero de palos y tamano segun la clase).
const props = defineProps<{ cls: ShipClass; owner: PlayerId; size?: number; dim?: boolean }>();
const spec = computed(() => SHIPS[props.cls]);
const team = computed(() => TEAM_COLORS[(props.owner + 1) as 1 | 2]);
const masts = computed(() => (spec.value.masts === 1 ? [50] : spec.value.masts === 2 ? [40, 62] : [32, 50, 68]));
const k = computed(() => 0.55 + 0.45 * spec.value.modelScale);
</script>

<template>
  <svg :width="size ?? 48" :height="size ?? 48" viewBox="0 0 100 100" :style="{ opacity: dim ? 0.35 : 1 }">
    <g :transform="`translate(50 58) scale(${k}) translate(-50 -58)`">
      <template v-for="(x, i) in masts" :key="i">
        <line :x1="x" y1="70" :x2="x" y2="14" stroke="#4a3320" stroke-width="2.5" />
        <path :d="`M${x - 14} 22 Q${x} 18 ${x + 14} 22 L${x + 12} 40 Q${x} 37 ${x - 12} 40 Z`" fill="#f1e8d2" stroke="#b9ab8a" />
        <path :d="`M${x - 16} 44 Q${x} 40 ${x + 16} 44 L${x + 14} 62 Q${x} 59 ${x - 14} 62 Z`" fill="#f1e8d2" stroke="#b9ab8a" />
        <rect :x="x - 14" y="59" width="28" height="3" :fill="team" />
      </template>
      <path :d="`M${masts[Math.floor(masts.length / 2)]} 14 l12 4 l-12 4 z`" :fill="team" />
      <path d="M12 68 L88 68 Q84 84 70 86 L26 86 Q16 82 12 68 Z" fill="#7a4e2b" stroke="#4a2e18" stroke-width="1.5" />
      <rect x="15" y="68" width="71" height="4" :fill="team" />
    </g>
  </svg>
</template>
