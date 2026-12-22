<script setup lang="ts">
import { useGame } from '../store.ts';
const store = useGame();
const copy = (): void => { void navigator.clipboard?.writeText(store.roomCode); };
</script>

<template>
  <div class="screen menu">
    <div class="menu-card lobby">
      <h2>Partida online</h2>
      <p>Pasa este código a tu rival para que se una:</p>
      <div class="code" title="Copiar" @click="copy">{{ store.roomCode || '······' }}</div>
      <p class="hint">Esperando al segundo jugador… La sala se cierra sola si nadie entra en 30 minutos.</p>
      <div v-if="!store.connected" class="hint warn">Sin conexión con el servidor; reintentando…</div>
      <button @click="store.leaveOnline()">Cancelar</button>
    </div>
  </div>
</template>
