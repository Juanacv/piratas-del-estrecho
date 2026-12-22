<script setup lang="ts">
import { computed } from 'vue';
import { SHIPS, TEAM_COLORS, type PlayerId, type ShipClass } from '@engine';
import { foreAftSail, jibSail, RIGS, squareSails } from '../board/rigs.ts';
// Silueta 2D del barco de perfil (proa a la derecha) para paneles y tienda: el mismo aparejo que el modelo 3D (rigs.ts).
const props = defineProps<{ cls: ShipClass; owner: PlayerId; size?: number; dim?: boolean }>();
const team = computed(() => TEAM_COLORS[(props.owner + 1) as 1 | 2]);
const k = computed(() => 0.55 + 0.45 * SHIPS[props.cls].modelScale);

const L = 72; const X0 = 50; const DECK = 66; const MAST = 56;
const pts = (p: [number, number][], x: number): string => p.map(([px, py]) => `${X0 + x + px},${DECK - py}`).join(' ');

const art = computed(() => {
  const rig = RIGS[props.cls];
  const hullD = 13 + (rig.hullH - 0.13) * 110; // calado del dibujo
  const hull = `M${X0 - L / 2} ${DECK} L${X0 + L / 2 + 4} ${DECK - 2} Q${X0 + L / 2 - 2} ${DECK + hullD} ${X0 + L / 2 - 16} ${DECK + hullD} L${X0 - L / 2 + 8} ${DECK + hullD} Q${X0 - L / 2} ${DECK + hullD * 0.6} ${X0 - L / 2} ${DECK} Z`;
  const masts = rig.masts.map((m) => {
    const x = m.x * L; const h = MAST * m.h;
    const square = m.sail === 'square'
      ? squareSails(m, h).map((s) => {
        const w = 9 * s.w * (rig.width / 0.3); const y = DECK - s.y; const hh = s.sh / 2;
        return `M${X0 + x - w} ${y - hh} Q${X0 + x} ${y - hh - 3} ${X0 + x + w} ${y - hh} L${X0 + x + w * 0.9} ${y + hh} Q${X0 + x} ${y + hh - 3} ${X0 + x - w * 0.9} ${y + hh} Z`;
      })
      : [];
    const foreAft = m.sail === 'square' ? null : pts(foreAftSail(m, L, h), x);
    return { x: X0 + x, top: DECK - h, square, foreAft };
  });
  const first = rig.masts[0];
  const jib = rig.jib ? pts(jibSail(first.x * L, L, MAST * first.h), 0) : null;
  const ports: { x: number; y: number }[] = [];
  for (let r = 0; r < rig.gunRows; r++) for (let i = 0; i < rig.ports; i++) ports.push({ x: X0 + (rig.ports === 1 ? -0.1 : -0.32 + (0.46 * i) / (rig.ports - 1)) * L, y: DECK + 6 + r * 5 });
  const stern = rig.stern * 6; const fore = rig.fore * 6;
  const tall = rig.masts.reduce((a, b) => (b.h > a.h ? b : a));
  return { rig, hull, hullD, masts, jib, ports, stern, fore, flagX: X0 + tall.x * L, flagY: DECK - MAST * tall.h };
});
</script>

<template>
  <svg :width="size ?? 48" :height="size ?? 48" viewBox="0 0 100 100" :style="{ opacity: dim ? 0.35 : 1 }">
    <g :transform="`translate(50 60) scale(${k}) translate(-50 -60)`">
      <line v-if="art.jib" :x1="X0 + L / 2" :y1="DECK - 2" :x2="X0 + L / 2 + 10" :y2="DECK - 6" stroke="#4a3320" stroke-width="2" />
      <template v-for="(m, i) in art.masts" :key="i">
        <line :x1="m.x" :y1="DECK" :x2="m.x" :y2="m.top" stroke="#4a3320" stroke-width="2.2" />
        <path v-for="(d, j) in m.square" :key="j" :d="d" fill="#f1e8d2" stroke="#b9ab8a" />
        <polygon v-if="m.foreAft" :points="m.foreAft" fill="#f1e8d2" stroke="#b9ab8a" />
      </template>
      <polygon v-if="art.jib" :points="art.jib" fill="#f1e8d2" stroke="#b9ab8a" />
      <path :d="`M${art.flagX} ${art.flagY} l-12 3 l12 3 z`" :fill="team" />
      <rect v-if="art.stern" :x="X0 - L / 2" :y="DECK - art.stern" :width="L * 0.24" :height="art.stern" fill="#6b4325" stroke="#4a2e18" />
      <rect v-if="art.rig.gilt" :x="X0 - L / 2 - 1" :y="DECK - art.stern - 1.5" :width="L * 0.24 + 2" height="2.5" fill="#d9a92e" />
      <rect v-if="art.fore" :x="X0 + L * 0.14" :y="DECK - art.fore" :width="L * 0.16" :height="art.fore" fill="#6b4325" stroke="#4a2e18" />
      <rect v-if="art.rig.gilt && art.fore" :x="X0 + L * 0.14 - 1" :y="DECK - art.fore - 1.5" :width="L * 0.16 + 2" height="2.5" fill="#d9a92e" />
      <path :d="art.hull" fill="#7a4e2b" stroke="#4a2e18" stroke-width="1.5" />
      <rect :x="X0 - L / 2" :y="DECK" :width="L" height="3.5" :fill="team" />
      <rect v-if="art.rig.gilt" :x="X0 - L / 2 + 2" :y="DECK + 3.5" :width="L - 6" height="1.5" fill="#d9a92e" />
      <rect v-for="(p, i) in art.ports" :key="i" :x="p.x - 1.6" :y="p.y" width="3.2" height="2.6" fill="#1a1008" />
    </g>
  </svg>
</template>
