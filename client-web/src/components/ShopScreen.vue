<script setup lang="ts">
import { computed } from 'vue';
import { MAX_SHIPS_PER_MATCH, MIN_SHIPS_TO_PLAY, SHIP_CLASSES, SHIPS, STARTING_GOLD } from '@engine';
import { PLAYER_NAME, useGame } from '../store.ts';
import ShipIcon from './ShipIcon.vue';

const store = useGame();
const list = computed(() => store.purchases[store.shopPlayer]);
const left = computed(() => STARTING_GOLD - store.spent(store.shopPlayer));
</script>

<template>
  <div class="screen shop">
    <header>
      <h2>Fase de compra <span v-if="store.mode === 'hotseat'" :class="`p${store.shopPlayer}`">· {{ PLAYER_NAME(store.shopPlayer) }}</span></h2>
      <div v-if="store.online" class="shop-timer">Tiempo: {{ store.timeLeft }} s</div>
      <div class="gold"><i class="coin" /> {{ left }} <small>de {{ STARTING_GOLD }}</small></div>
    </header>
    <div class="catalog">
      <div v-for="c in SHIP_CLASSES" :key="c" class="ship-card" :class="{ off: left < SHIPS[c].cost || list.length >= MAX_SHIPS_PER_MATCH }" @click="store.buy(c)">
        <ShipIcon :cls="c" :owner="store.shopPlayer" :size="96" />
        <h3>{{ SHIPS[c].name }}</h3>
        <div class="price"><i class="coin" /> {{ SHIPS[c].cost }}</div>
        <table>
          <tr><td>Vida</td><td>{{ SHIPS[c].maxHp }} PV</td></tr>
          <tr><td>Movimiento</td><td>{{ SHIPS[c].basePa }} PA</td></tr>
          <tr><td>Cañones</td><td>{{ SHIPS[c].fireDmg }} · alcance {{ SHIPS[c].range }}</td></tr>
          <tr><td>Defensa</td><td>{{ SHIPS[c].defensePct }} %</td></tr>
          <tr><td>Abordaje</td><td>{{ SHIPS[c].boardingDmg }}</td></tr>
          <tr><td>Bodega</td><td>{{ SHIPS[c].hold }} lingotes</td></tr>
          <tr><td colspan="2" class="note">{{ SHIPS[c].doubleBroadside ? 'Doble andanada (2+1 PA)' : 'Un disparo por turno' }}</td></tr>
        </table>
      </div>
    </div>
    <div class="cart">
      <h3>Tu flota ({{ list.length }}/{{ MAX_SHIPS_PER_MATCH }})</h3>
      <div class="cart-list">
        <div v-for="(c, i) in list" :key="i" class="cart-item" title="Quitar" @click="store.unbuy(i)">
          <ShipIcon :cls="c" :owner="store.shopPlayer" :size="40" /> {{ SHIPS[c].name }} <span class="x">✕</span>
        </div>
        <div v-if="!list.length" class="hint">Pulsa una carta para comprar. Mínimo {{ MIN_SHIPS_TO_PLAY }} barcos: en el despliegue eliges los 3 que salen y el resto queda en reserva.</div>
      </div>
      <div class="cart-actions">
        <button @click="store.backToMenu()">{{ store.online ? 'Abandonar' : 'Volver' }}</button>
        <button class="big" :disabled="list.length < MIN_SHIPS_TO_PLAY" @click="store.confirmShop()">
          {{ store.mode === 'hotseat' && store.shopPlayer === 0 ? 'Listo: compra el Jugador 2' : 'Al despliegue' }}
        </button>
      </div>
    </div>
    <div v-if="store.waitingRival" class="wait-overlay"><div>Compra enviada. Esperando a que el rival termine la suya…</div></div>
  </div>
</template>
