<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useGame } from './store.ts';
import MenuScreen from './components/MenuScreen.vue';
import ShopScreen from './components/ShopScreen.vue';
import LobbyScreen from './components/LobbyScreen.vue';
import GameScreen from './components/GameScreen.vue';

// Escenario fijo de 1600x900 escalado proporcionalmente a la ventana (manifiesto [UI] stage_resolution).
const store = useGame();
const s = ref(1);
const fit = (): void => { s.value = Math.min(window.innerWidth / 1600, window.innerHeight / 900); store.scale = s.value; };
onMounted(() => { fit(); window.addEventListener('resize', fit); });
onBeforeUnmount(() => window.removeEventListener('resize', fit));
</script>

<template>
  <div class="stage" :style="{ transform: `translate(-50%, -50%) scale(${s})` }">
    <MenuScreen v-if="store.screen === 'menu'" />
    <LobbyScreen v-else-if="store.screen === 'lobby'" />
    <ShopScreen v-else-if="store.screen === 'shop'" />
    <GameScreen v-else />
    <transition name="fade"><div v-if="store.toast" class="toast">{{ store.toast }}</div></transition>
  </div>
</template>
