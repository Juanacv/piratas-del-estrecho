<script setup lang="ts">
import { WIN_BONUS } from '@engine';
import { PLAYER_NAME, useGame } from '../store.ts';
const store = useGame();
</script>

<template>
  <div v-if="store.results" class="end-overlay">
    <div class="end-card">
      <h2>{{ store.game?.winner === 'draw' ? 'Empate' : store.mode !== 'hotseat' ? (store.game?.winner === store.viewer ? '¡Victoria!' : 'Derrota') : `¡Gana el ${PLAYER_NAME(store.game?.winner as 0 | 1)}!` }}</h2>
      <table>
        <thead><tr><th /><th class="p0">{{ store.mode === 'bot' ? 'Tú' : store.online ? (store.viewer === 0 ? 'Tú' : 'Rival') : 'Jugador 1' }}</th><th class="p1">{{ store.mode === 'bot' ? 'Bot' : store.online ? (store.viewer === 1 ? 'Tú' : 'Rival') : 'Jugador 2' }}</th></tr></thead>
        <tbody>
          <tr><td>Puntuación</td><td v-for="r in store.results" :key="r.p"><b>{{ r.score }}</b></td></tr>
          <tr><td>Descargado en base (100 %)</td><td v-for="r in store.results" :key="r.p">{{ r.deposited }}</td></tr>
          <tr><td>En bodegas a flote (50 %)</td><td v-for="r in store.results" :key="r.p">{{ r.onBoard }}</td></tr>
          <tr><td>Barcos hundidos</td><td v-for="r in store.results" :key="r.p">{{ r.lost.join(', ') || '—' }}</td></tr>
          <tr><td>Monedero tras cobrar</td><td v-for="r in store.results" :key="r.p"><template v-if="r.known">{{ r.gold0 }} + {{ r.deposited }}<span v-if="r.winner"> + {{ WIN_BONUS }}</span> = <b>{{ r.gold }}</b></template><template v-else>—</template></td></tr>
        </tbody>
      </table>
      <p class="hint">Se cobra el 100 % del oro descargado y el ganador recibe {{ WIN_BONUS }} monedas. Los barcos hundidos se pierden.</p>
      <div class="end-actions"><button @click="store.backToMenu()">Menú</button><button v-if="!store.online" class="big" @click="store.newMatch()">Otra partida</button></div>
    </div>
  </div>
</template>
