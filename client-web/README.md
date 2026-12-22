# Cliente web de Piratas del Estrecho

Primer cliente jugable en el navegador (Vue 3 + Pinia + Three.js + GSAP, como pide el manifiesto). Usa directamente
las fuentes del motor (`../shared-engine/src`) y del bot (`../bots/src/bot.ts`): las reglas son exactamente las mismas
que las de las simulaciones.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # comprobación de tipos (vue-tsc) + build de producción en dist/
```

## Qué incluye

- **Modos**: contra el bot (elige su carácter: mercader, equilibrado, corsario, cazador o bloqueador), dos jugadores
  en el mismo equipo, por turnos, u **online** contra otra persona a través del servidor (`../server`, ver su README):
  creas una partida, pasas el código de 6 letras y tu rival se une.
- **Fase de compra**: 1600 monedas, de 3 a 6 barcos.
- **Pre-fase de despliegue** (180 s): eliges qué 3 barcos comprados van a los huecos, los colocas en las aguas
  someras de tu base y los orientas. El resto queda en la reserva.
- **Partida**: turnos barco a barco con 20 s por activación (se puede desactivar en el menú); ruta tipo Civilization V
  con insignia de coste en PA; virar; disparo por babor o estribor con abanico y daño previsto; abordaje; explorar
  (la palmera se hunde, sale el cofre y la tapa sale volando) con el popup de lingotes 4x2 / 4x3; reparar; desplegar
  reserva; pasar la ronda.
- **Final**: puntuación, cobro del oro descargado y premio al ganador.

Ratón: arrastra el mapa para mover la vista, rueda para el zoom (hacia el cursor). Teclas: flechas mueven la vista,
Inicio la recentra, Q / E viran a babor / estribor, Espacio termina el turno, Esc o clic derecho cancelan.

## Provisional

- Barcos, cofre, barril, palmera y peñón son geometría simple hasta que estén los GLB de `[Models3D]`.
- Capitanes fuera de la interfaz (el hueco de capitán del panel está vacío).
- Online sin cuentas ni emparejamiento automático: las salas se crean y se comparten con un código.
- Si se agota el cronómetro sin activar ningún barco, el primer barco pendiente pasa su turno. El manifiesto no lo
  define.

## Desarrollo

En modo desarrollo, `window.__game` (store) y `window.__view` (vista 3D) quedan accesibles desde la consola.
`store.speed` acelera animaciones y pausas (las pruebas automáticas lo suben a 40).
