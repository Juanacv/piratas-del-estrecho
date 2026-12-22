# Piratas del Estrecho

Juego de táctica naval por turnos para dos jugadores, sobre un tablero de hexágonos. Cada jugador compra una flota,
sale de su base y recorre las islas en busca de cofres de lingotes. Gana quien descargue en su base el botín de más
valor en 15 rondas.

> Estado: **alfa**. Las reglas están completas y se pueden jugar en el navegador, contra un bot, a dos jugadores en el
> mismo ordenador u online. Los modelos 3D son provisionales y los capitanes todavía no están activos.

## Cómo se juega

1. **Compra.** Cada jugador empieza con 1.600 monedas y compra barcos: 3 activos y hasta 3 de reserva. Hay cinco
   clases, del Balandro (rápido y barato) al Galeón (lento, resistente y con mucha bodega).
2. **Despliegue.** Cada jugador elige qué 3 barcos salen primero y los coloca en las aguas someras de su base.
3. **Rondas (15).** Los turnos se juegan **barco a barco**: los jugadores activan un barco por turno, alternándose, y
   tienen 20 segundos por activación. El jugador que abre la ronda también cambia de una ronda a otra. Con sus puntos
   de acción, cada barco puede:
   - **Navegar.** El viento ayuda o frena según el rumbo, y cambia en las rondas 1, 5, 9 y 13.
   - **Explorar** una isla y sacar un cofre de lingotes (de plata, oro o platino).
   - **Disparar** andanadas por babor o estribor, o **abordar** para saquear la bodega del rival.
   - **Descargar** el botín en su propia base, o **reparar** en aguas someras.
4. **Final.** Puntúa el valor de los lingotes. Hundir barcos no da puntos por sí mismo: el botín del barco hundido
   queda en el mar y hay que ir a recogerlo. El ganador cobra 600 monedas extra.

Las reglas completas están en [piratas_del_estrecho_manifest.md](piratas_del_estrecho_manifest.md).

## Estructura del repositorio

| Carpeta | Qué contiene |
| --- | --- |
| [shared-engine/](shared-engine/) | Motor de reglas en TypeScript puro (sin interfaz ni red), compartido por cliente y servidor. |
| [bots/](bots/) | Bots con distintos estilos de juego y simulaciones para comprobar el equilibrio. |
| [client-web/](client-web/) | Cliente para el navegador: Vue 3, Pinia, Three.js y GSAP. |
| [server/](server/) | Servidor online con Node y Socket.io. Él aplica las reglas, así que nadie puede hacer trampas desde su navegador. |

Cada carpeta tiene su propio README con más detalle.

## Requisitos

- **Node 22.18 o posterior** (probado con Node 26). Node ejecuta TypeScript directamente, así que el motor, los bots
  y el servidor no necesitan compilarse.

## Puesta en marcha

Instala las dependencias de cada paquete:

```bash
for p in shared-engine bots client-web server; do (cd $p && npm install); done
```

### Jugar en local (contra el bot o a dos en el mismo ordenador)

```bash
cd client-web
npm run dev          # abre http://localhost:5173
```

### Jugar online

```bash
cd server && npm start             # terminal 1: servidor en 127.0.0.1:8787
cd client-web && npm run dev       # terminal 2: cliente
```

En el menú, un jugador elige **Online → Crear partida** y comparte el código de 6 caracteres; el otro lo escribe y pulsa
**Unirse**.

Por defecto el servidor solo acepta conexiones desde el propio ordenador. Para jugar por Internet hay que publicarlo en
un alojamiento en la nube (Render, Railway, Fly.io…), no abriendo puertos en tu red. Los pasos y las variables de
entorno están en [server/README.md](server/README.md).

### Controles

| Acción | Control |
| --- | --- |
| Mover el mapa | Arrastrar con el ratón o usar las flechas |
| Zoom | Rueda del ratón |
| Recentrar la vista | Inicio |
| Virar | Q / E |
| Terminar el turno | Espacio |
| Cancelar | Esc o clic derecho |

## Pruebas

```bash
(cd shared-engine && npm test)   # reglas del motor
(cd bots && npm test)            # bots
(cd server && npm test)          # servidor: flujo completo y protección frente a abusos
(cd client-web && npm run build) # comprobación de tipos y compilación del cliente
```

Las simulaciones de equilibrio (`cd bots && npm run balance`) enfrentan bots con distintos estilos y presupuestos.
Los resultados están en [bots/resultados/](bots/resultados/).
