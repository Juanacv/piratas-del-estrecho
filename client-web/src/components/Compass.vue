<script setup lang="ts">
import { DIR_NAMES } from '@engine';
// Rosa de los vientos: la flecha apunta hacia donde sopla el viento (D0 = E, sentido horario).
defineProps<{ wind: number }>();
</script>

<template>
  <div class="compass-holder" :title="`El viento sopla hacia el ${DIR_NAMES[wind]}`">
    <svg width="128" height="80" viewBox="-64 -40 128 80">
      <defs>
        <radialGradient id="brass" cx="40%" cy="35%"><stop offset="0" stop-color="#fff2b8" /><stop offset="0.55" stop-color="#d9a62e" /><stop offset="1" stop-color="#7a4f0e" /></radialGradient>
      </defs>
      <circle r="31" fill="url(#brass)" stroke="#3a1f0c" stroke-width="1.5" />
      <circle r="25" fill="#2e170a" stroke="#ffe7a0" stroke-width="1" />
      <circle r="21" fill="none" stroke="#e8b93a" stroke-opacity="0.4" stroke-dasharray="2 3" />
      <g v-for="(n, i) in DIR_NAMES" :key="n" :transform="`rotate(${i * 60})`">
        <line x1="21" y1="0" x2="25" y2="0" stroke="#ffe7a0" stroke-width="2" />
        <text :transform="`translate(41 0) rotate(${-i * 60})`" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="bold" fill="#ffe7a0" stroke="#2e170a" stroke-width="2.5" paint-order="stroke">{{ n }}</text>
      </g>
      <g class="needle" :style="{ transform: `rotate(${wind * 60}deg)` }">
        <path d="M-17 0 L10 -5 L20 0 L10 5 Z" fill="#fbeec9" stroke="#3a1f0c" stroke-width="1" />
        <path d="M10 -5 L20 0 L10 5 Z" fill="#c33040" />
        <path d="M-17 0 L-22 -4 M-17 0 L-22 4 M-12 0 L-17 -4 M-12 0 L-17 4" stroke="#fbeec9" stroke-width="2" />
      </g>
      <circle r="3.2" fill="url(#brass)" stroke="#3a1f0c" stroke-width="0.8" />
    </svg>
  </div>
</template>
