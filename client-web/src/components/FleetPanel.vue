<script setup lang="ts">
import { computed } from 'vue';
import { type Ingot, type PlayerId, SHIPS, sumIngots } from '@engine';
import { PLAYER_NAME, useGame } from '../store.ts';
import ShipIcon from './ShipIcon.vue';

// Panel de flota: 3 huecos (barco + hueco de capitan a su lado, de momento vacio), reservas y lo descargado.
const props = defineProps<{ player: PlayerId; mine: boolean }>();
const store = useGame();
const ING: Record<Ingot, string> = { 50: 'plata', 100: 'oro', 150: 'platino' };
const data = computed(() => {
  store.rev;
  const g = store.game; if (!g) return null;
  const pl = g.players[props.player];
  const slots = pl.slots.map((id) => {
    if (id === null) return null;
    const s = g.ships[id];
    const active = g.activation?.ship === id;
    return {
      id, cls: s.cls, name: SHIPS[s.cls].name, hp: s.hp, maxHp: s.stats.maxHp, hold: [...s.hold].sort((a, b) => b - a), cap: s.stats.hold,
      active, pa: active ? g.activation!.pa : null, used: g.phase === 'play' && s.activatedRound === g.round && !active,
    };
  });
  return { slots, reserve: pl.reserve, deposited: sumIngots(pl.deposited), lost: pl.lost.length, passed: g.passedRound[props.player] === g.round && g.phase === 'play' };
});
const pick = (id: number): void => { void store.clickCell(store.game!.ships[id].cell, 0); };
</script>

<template>
  <div v-if="data" class="panel fleet" :class="[`p${player}`, mine ? 'left' : 'right']">
    <h3>{{ mine ? (store.mode === 'hotseat' ? `Flota del ${PLAYER_NAME(player)}` : 'Tu flota') : store.mode === 'bot' ? 'Flota enemiga (bot)' : store.online ? 'Flota rival' : `Flota del ${PLAYER_NAME(player)}` }}</h3>
    <div v-if="!mine && store.online && store.room && !store.room.rivalConnected" class="passed">Rival desconectado: su cronómetro sigue corriendo</div>
    <div v-if="data.passed" class="passed">Ha pasado esta ronda</div>
    <div v-for="(s, i) in data.slots" :key="i" class="pair">
      <div v-if="s" class="card" :class="{ active: s.active, used: s.used, sel: store.selected === s.id }" @click="pick(s.id)">
        <ShipIcon :cls="s.cls" :owner="player" :size="44" :dim="s.used" />
        <div class="card-body">
          <div class="name">{{ s.name }} <span v-if="s.active" class="pa">{{ s.pa }} PA</span><span v-else-if="s.used" class="done">✓</span></div>
          <div class="hpbar"><i :style="{ width: `${(100 * s.hp) / s.maxHp}%` }" :class="{ low: s.hp * 2 <= s.maxHp }" /><span>{{ s.hp }}/{{ s.maxHp }}</span></div>
          <div class="holdrow"><b v-for="(x, k) in s.hold" :key="k" :class="ING[x]" /><em v-for="k in s.cap - s.hold.length" :key="`e${k}`" /></div>
        </div>
      </div>
      <div v-else class="card empty">Hueco libre</div>
      <div class="captain-slot" title="Capitanes: próximamente" />
    </div>
    <div class="reserve">
      <span>Reserva</span>
      <template v-if="data.reserve.length">
        <span v-for="(c, i) in data.reserve" :key="i" class="res-ship" :title="SHIPS[c].name"><ShipIcon :cls="c" :owner="player" :size="30" /></span>
      </template>
      <em v-else>vacía</em>
    </div>
    <div class="deposit">Descargado en base: <b>{{ data.deposited }}</b><span v-if="data.lost"> · hundidos: {{ data.lost }}</span></div>
    <slot />
  </div>
</template>
