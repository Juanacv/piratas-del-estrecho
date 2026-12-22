# shared-engine v0.6 (alineado con el manifiesto 1.0.23)

Modulo TypeScript puro (sin DOM, Three.js ni red) compartido por cliente y servidor.

- `hex.ts`: odd-r <-> cubicas, distancia, vecinos, `cubeLine`, limites 16x16.
- `los.ts`: linea de vision (solo la tierra bloquea; empate en arista).
- `arcs.ts`: abanicos de babor/estribor y enfilada (3 hex por proa y 3 por popa).
- `movement.ts`: Dijkstra (hexagono, rumbo, min(rectoAcum, 2)). Coste por terreno (1 profundo, 2 someras, null = infranqueable), giro libre con rectoAcum >= 2, giro de pago de 1 PA que reinicia el contador.
- `catalog.ts`: 5 barcos (precios 250/350/500/800/1100, PA 8/7/6/5/5, PV 50/60/80/100/120, defensa, bodega 5/5/6/8/10), oro inicial 1.600, capitan 100, 3 activos + hasta 3 de reserva (6 por partida), presupuesto ilimitado, escala del modelo 3D (alcance 0.90 x semiancho x escala), colores de equipo y variante intacto/danado.
- `captains.ts`: rasgos (Lobo de Mar, Maestro Artillero, Casco Reforzado, Blindaje de Roble, Contrabandista).
- `wind.ts`: popa/aleta +1, traves 0, proa -1, suelo 3 PA; cambia en las rondas 1, 5, 9 y 13.
- `combat.ts`: dano = round(ataque x 100/66/33 % x enfilada 1,5 x (1 - defensa)), en enteros; doble andanada 2 + 1 PA (Fragata y Galeon); abordaje con dano mutuo (minimo 2 PA).
- `base.ts`: canones de base (radio 2, ceil(50 % de los PV max)), reparacion solo en aguas someras (+15 isla / +30 base).
- `boarding.ts`: saqueo (casos A, B y C), barril (mar profundo libre, a mas de 2 de las bases, rng inyectado), recogida a distancia <= 1.
- `exploration.ts`: explorar (2 PA, desde aguas someras), cofre de 8 lingotes (12 en la isla central).
- `scoring.ts`: 100 % base + 50 % bodegas; hundir barcos NO puntua; desempates.
- `rng.ts`: generador determinista (mulberry32) con estado serializable: misma semilla, misma partida.
- `grid.ts`: celdas 0..255, tablas de vecinos y distancias, `fastSearch` (mismos costes que `search`, con enteros) y `stepsTo`.
- `map.ts`: generador de mapas (bases en 2 esquinas al azar, isla central de 3 tierras y 6 normales de 2-3, canales de mar
  profundo garantizados, someras de islas fuera de la zona roja, distancia media base-islas igualada entre jugadores).
- `game.ts`: partida completa. `createGame` -> `deployFleet` (los dos jugadores) -> `act` hasta `phase === 'over'` -> `settle`.
  Turnos barco a barco: cada turno es una activacion (`ACTIVATION_SECONDS` = 20); los jugadores se alternan y el que abre la
  ronda tambien (`firstPlayer`). `pendingTurns` dice cuantos turnos le quedan a cada uno en la ronda.
  Acciones: deployReserve, activate, move (pasos F/S/P), fire, board, explore, load, repair, endActivation (fin del turno), pass
  (no activar mas barcos en la ronda).
  `act` valida y, si la accion no es legal, lanza `RuleError` sin cambiar el estado. `Rules` solo permite cambiar el catalogo
  (para probar equilibrio con bots) y la generacion del mapa; el resto son las reglas del manifiesto 1.0.21.

## Pruebas
Node 22.18+ ejecuta TypeScript directamente: `npm test` (45 pruebas: vectores del manifiesto, mapas, partida y 150 partidas
aleatorias con invariantes). `npm run typecheck` pasa sin errores.

## Supuestos al implementar (confirmar)
1. Probabilidades de lingote 50/35/15 % (del GDD; el manifiesto 1.0.13 no las recoge).
2. Barril: se cargan primero los lingotes de mayor valor (el manifiesto no fija el orden).
3. Abordaje: dano = valor `boardingDmg` del catalogo (50 % del ataque base), sin tener en cuenta capitanes.
4. Maestro Artillero y Casco Reforzado redondean medio hacia arriba.
5. Perdida permanente: `removeSunkShips` quita un barco por cada hundido y conserva los capitanes (red de seguridad: `isBankrupt`).
6. Cofres: tras explorar, los lingotes que no caben se quedan en el cofre y cualquier barco (de los dos jugadores) puede cargarlos
   despues por 0 PA desde las someras de esa isla.
7. Canones de base: un barco que no se activa en su turno tambien recibe el disparo al terminar el turno (si no, bastaria con no activarlo).
8. Reparar exige no haber movido, disparado, abordado ni explorado en esa activacion.
9. Hundimiento: los 2 lingotes mas valiosos del hundido quedan en un tonel en su hexagono
   (tambien en someras o cerca de una base) y el resto se pierde. Si un abordaje hunde al atacado, no hay saqueo.
10. Linea de vision: el penon de una base bloquea como la tierra.
11. Reserva: se despliega al empezar uno de tus turnos, antes de activar un barco, y puede activarse en ese mismo turno.
12. Aniquilacion: el rival juega las 2 rondas siguientes completas (o hasta la 15) y la partida acaba.
13. Oro al monedero (`settle`): 100 % de lo descargado en la base (no el 50 % de las bodegas) y 600 extra para el ganador
    de la partida (`WIN_BONUS`; con empate, nadie).
14. Reabastecimiento en la ronda 8 (`REFILL_ROUND`): 3 de las 7 islas, al azar entre las combinaciones a la
    misma distancia media de las dos bases, vuelven a estar sin explorar; lo que quedara en sus cofres se pierde.
