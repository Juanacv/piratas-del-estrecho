# Servidor online de Piratas del Estrecho

Servidor de partidas 1 contra 1 por Internet: Node + Socket.io (solo WebSocket). El servidor es la autoridad: guarda
cada partida, aplica las acciones con el mismo motor (`shared-engine`) y lleva los cronómetros. Los navegadores solo
envían peticiones ("mueve este barco") y animan los resultados.

```bash
npm install
npm start          # http://127.0.0.1:8787, solo accesible desde este ordenador
npm test           # 11 pruebas de extremo a extremo con clientes reales
```

Para jugar en local con dos pestañas: arranca el servidor, ejecuta `npm run dev` en `client-web`, abre
http://localhost:5173 en dos pestañas y, en cada una, elige **Online**: una pestaña crea la partida y la otra se une
con el código.

## Cómo funciona una partida

1. Un jugador crea la sala y recibe un código de 6 letras; el otro se une con ese código.
2. **Compra** (180 s): cada uno envía su flota. Si se acaba el tiempo, se le asignan 3 balandros.
3. **Despliegue** (180 s): los dos despliegues se aplican **a la vez**, así que nadie ve la colocación del otro
   antes de confirmar la suya. Si se acaba el tiempo, los barcos se colocan solos.
4. **Partida**: 20 s por turno, controlados por el servidor. Si se agotan, termina la activación en curso; si no
   había ninguna, el primer barco pendiente pasa su turno.
5. Se puede **recargar la página** o perder la conexión: el navegador guarda un pase secreto de la sala
   (sessionStorage) y «Volver a la partida» te devuelve a tu asiento. Mientras tanto, tu cronómetro sigue corriendo.
6. **Rendirse** da la victoria al rival. Abandonar en la compra o en el despliegue cierra la sala.

## Seguridad

- **Escucha en 127.0.0.1 por defecto**: nadie fuera de tu ordenador puede conectarse. No abre puertos en el router
  ni usa túneles.
- **Toda la lógica está en el servidor**: cada mensaje se valida (tipos, rangos, tamaños) antes de pasar al motor, y
  el motor trabaja sobre una copia del estado, de modo que una acción inválida no deja la partida a medias.
- **Sin información oculta en el cliente**: la semilla del azar (cofres, viento, reabastecimiento) nunca sale del
  servidor, y durante el despliegue la compra rival tampoco.
- **Límites**: mensajes de hasta 16 KB (más grandes cortan la conexión); 25 mensajes por segundo y conexión (a partir
  de 100, se cierra la conexión); como máximo 1000 salas y 2000 conexiones.
- **Origen comprobado**: solo acepta conexiones de navegador desde la propia web o desde `ALLOWED_ORIGINS`.
- **Pases secretos**: aleatorios (`crypto`), de 192 bits, y se comparan en tiempo constante.
- **Sin cuentas ni datos personales**: no hay nombres, correos ni contraseñas que proteger, y el cliente nunca
  muestra texto escrito por otros jugadores.
- **Limpieza automática**: las salas terminadas se borran a los 10 minutos, las vacías a los 10 minutos y las que
  esperan rival, a los 30.
- **Archivos estáticos** servidos sin poder salir de su carpeta, con cabeceras de seguridad (CSP estricta,
  `nosniff`, sin incrustar en otras webs).

## Variables de entorno

| Variable | Por defecto | Para qué |
|---|---|---|
| `HOST` | `127.0.0.1` | En un alojamiento en la nube, `0.0.0.0`. |
| `PORT` | `8787` | Los alojamientos suelen fijarlo ellos. |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Orígenes web extra (separados por comas). |
| `STATIC_DIR` | `../client-web/dist` | Cliente compilado que sirve el propio servidor. |

## Publicarlo en Internet (sin exponer tu ordenador)

El servidor tiene que vivir en un alojamiento en la nube (Render, Railway, Fly.io…), no en tu PC. El alojamiento da
una dirección `https://…` con cifrado incluido y el mismo servidor sirve el juego, así que los jugadores solo
necesitan abrir esa dirección.

- Versión de Node: **22.18 o superior** (ejecuta TypeScript directamente; aquí se ha probado con Node 26).
- Construcción: `cd shared-engine && npm ci && cd ../client-web && npm ci && npm run build && cd ../server && npm ci --omit=dev`
- Arranque: `node server/src/main.ts` con `HOST=0.0.0.0`.
- Comprobación de salud: `GET /salud` responde `ok`.

Las partidas se guardan en memoria: si el servicio se reinicia, se pierden las que estén en curso. Con cuentas y
monedero persistente harán falta Redis o PostgreSQL, como prevé el manifiesto.

## Por qué no NestJS (todavía)

El manifiesto propone NestJS, pero NestJS necesita decoradores, que Node no ejecuta sin un paso de compilación.
La lógica está en `RoomManager` (`src/rooms.ts`), sin framework, con un `Outbox` para enviar mensajes. Si se quiere
NestJS, basta con un gateway de Socket.io que llame a esos mismos métodos.
