# bots: simulador de equilibrio de Piratas del Estrecho

Bots que juegan partidas completas con `shared-engine` (mismas reglas que el servidor, sin atajos) y torneos para medir el equilibrio.

- `src/bot.ts`: bot por utilidad. Para cada barco prueba ruta + accion (disparo, doble andanada, abordaje, explorar, cargar,
  descargar, reparar) + ruta, y valora economia (viajes isla-base con descuento por ronda), amenaza rival en el siguiente turno
  (abanicos reales, enfilada, linea de vision), caza y bloqueo de la base rival. Solo usa informacion publica.
  El `Style` (ataque, caza, prudencia, valor del barco, descuento, bloqueo) cambia su forma de jugar; hay 5 predefinidos.
- `src/sim.ts`: una partida bot contra bot. `src/pool.ts`: workers en paralelo (1 por nucleo fisico; `WORKERS=n` para cambiarlo).
- `src/league.ts`: flotas a comparar, ajuste de estilo por flota (cada flota busca su mejor estilo contra el campo) y matrices.

## Uso (cada orden tarda ~1 min)
```
node src/balance.ts tune   starter|open [mapas]   # una generacion de ajuste por llamada (repetir 3 veces)
node src/balance.ts matrix starter|open [mapas]   # % de victorias, oro y barcos perdidos
node src/balance.ts extra  starter|open [mapas]   # capitanes y estilos del Galeon
VARIANTS='{"K6": {"galleon": {"basePa": 6}}}' node src/balance.ts variants open [mapas]   # las 5 clases con variantes del catalogo
npm test
```
Las partidas usan siempre las reglas del manifiesto; las variantes solo cambian el catalogo.
Otros estudios:
```
PATCH='{"sloop":{"hold":5}}' PRICES='{"sloop":250}' node src/budget.ts tune|matrix   # todas las flotas que caben en 1600 monedas
VARIANTS='{"x": {"payout": 0.5, "winBonus": 400}}' node src/campaign.ts  # liga de 40 jugadores x 20 partidas con monedero
```
Cada cruce se juega en mapas nuevos y dos veces por mapa, cambiando quien empieza. Resultados en `resultados/`.
