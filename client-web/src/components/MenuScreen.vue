<script setup lang="ts">
import { ref } from 'vue';
import { useGame, BOT_STYLE_NAMES } from '../store.ts';
const store = useGame();
const code = ref('');
</script>

<template>
  <div class="screen menu">
    <div class="menu-card">
      <h1>Piratas del Estrecho</h1>
      <p class="sub">Táctica naval por hexágonos · 1 contra 1 · 15 rondas</p>
      <div class="field">
        <label>Rival</label>
        <div class="seg">
          <button :class="{ on: store.mode === 'bot' }" @click="store.mode = 'bot'">Contra el bot</button>
          <button :class="{ on: store.mode === 'hotseat' }" @click="store.mode = 'hotseat'">Dos jugadores en este equipo</button>
          <button :class="{ on: store.mode === 'online' }" @click="store.mode = 'online'">Online</button>
        </div>
      </div>
      <div v-if="store.mode === 'bot'" class="field">
        <label>Carácter del bot</label>
        <select v-model="store.botStyle">
          <option v-for="(name, k) in BOT_STYLE_NAMES" :key="k" :value="k">{{ name }}</option>
        </select>
      </div>
      <div v-if="store.mode === 'online'" class="field online">
        <div v-if="store.savedSession" class="resume"><button class="big" @click="store.enterOnline('resume')">Volver a la partida {{ store.savedSession.code }}</button></div>
        <div class="online-row">
          <button class="big" @click="store.enterOnline('create')">Crear partida</button>
          <span class="or">o</span>
          <input v-model="code" maxlength="6" placeholder="CÓDIGO" @keyup.enter="code.length === 6 && store.enterOnline('join', code)" />
          <button class="big" :disabled="code.length !== 6" @click="store.enterOnline('join', code)">Unirse</button>
        </div>
        <label class="server">Servidor <input v-model="store.serverUrl" spellcheck="false" /></label>
        <p class="hint">Cronómetro de 20 s por turno obligatorio. Si se va la conexión, recarga y pulsa «Volver a la partida».</p>
      </div>
      <div v-if="store.mode !== 'online'" class="field row">
        <label><input v-model="store.useTimer" type="checkbox" /> Cronómetro de 20 s por turno</label>
        <label><input v-model="store.fast" type="checkbox" /> Animaciones rápidas</label>
      </div>
      <button v-if="store.mode !== 'online'" class="big" @click="store.newMatch()">Zarpar</button>
      <details class="rules">
        <summary>Cómo se juega</summary>
        <ul>
          <li>Compras de 3 a 6 barcos con 1600 monedas. En el despliegue eliges los 3 que salen al mar; el resto queda en la reserva para cubrir los huecos de los hundidos.</li>
          <li>Los turnos van barco a barco: activas un barco, lo mueves y actúas, y le toca al rival. Quien abre la ronda se alterna.</li>
          <li>Explora islas (2 PA) para sacar lingotes de plata (50), oro (100) y platino (150) y descárgalos en las aguas someras de tu base.</li>
          <li>Gana quien más puntúa: lo descargado vale el 100 % y lo que siga en bodegas a flote, el 50 %. Hundir barcos no da puntos.</li>
          <li>El viento da +1 PA navegando a favor y −1 PA en contra. Junto a la base rival (zona roja), sus cañones quitan media vida al terminar tu turno.</li>
          <li>Ratón: pasa por el mapa para ver la ruta y su coste, clic para navegar; clic derecho o Esc cancela. Arrastra el mapa con el ratón o muévelo con las flechas; la rueda hace zoom e Inicio recentra. Teclas: Q/E virar, Espacio terminar turno.</li>
        </ul>
      </details>
    </div>
  </div>
</template>
