import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './style.css';

createApp(App).use(createPinia()).mount('#app');

// En desarrollo, el store queda accesible desde la consola (y para las pruebas automaticas con navegador).
import { useGame } from './store.ts';
if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = useGame();
