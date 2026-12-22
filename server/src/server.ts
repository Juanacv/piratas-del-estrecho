// Servidor HTTP + Socket.io. Por defecto escucha SOLO en 127.0.0.1 (no accesible desde la red); para publicarlo en un
// alojamiento se indica HOST=0.0.0.0 alli. Sirve tambien el cliente compilado (client-web/dist) si existe.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server, type Socket } from 'socket.io';
import { CLIENT_EVENTS, type ClientEvent } from './protocol.ts';
import { RoomManager, type Timing } from './rooms.ts';

export interface ServerOptions {
  host: string;
  port: number;
  /** Origenes web permitidos ademas del propio servidor (p. ej. el Vite de desarrollo). */
  allowedOrigins: string[];
  staticDir: string | null;
  timing?: Partial<Timing>;
  sweepMs?: number;
}
export interface RunningServer { port: number; rooms: RoomManager; close(): Promise<void> }

const MAX_MESSAGE_BYTES = 16 * 1024;
const RATE_PER_SECOND = 25;     // mensajes por segundo y conexion; por encima se rechazan
const KICK_PER_SECOND = 100;    // por encima, se corta la conexion
const MAX_CONNECTIONS = 2000;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

/** Archivos estaticos con proteccion contra rutas que salgan de la carpeta; cualquier otra ruta devuelve index.html. */
const staticHandler = (root: string | null) => (req: http.IncomingMessage, res: http.ServerResponse): void => {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  const end = (code: number, text: string): void => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(text); };
  if (req.method !== 'GET' && req.method !== 'HEAD') { end(405, 'método no permitido'); return; }
  let pathname: string;
  try { pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname); } catch { end(400, 'ruta no válida'); return; }
  if (pathname === '/salud') { end(200, 'ok'); return; }
  if (!root) { end(404, 'Servidor de Piratas del Estrecho (sin cliente compilado)'); return; }
  if (pathname.includes('\0')) { end(400, 'ruta no válida'); return; }
  let file = path.resolve(root, `.${pathname}`);
  if (file !== root && !file.startsWith(root + path.sep)) { end(404, 'no encontrado'); return; }
  let st = fs.statSync(file, { throwIfNoEntry: false });
  if (!st || st.isDirectory()) { file = path.join(root, 'index.html'); st = fs.statSync(file, { throwIfNoEntry: false }); }
  if (!st || !st.isFile()) { end(404, 'no encontrado'); return; }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': st.size,
    'Cache-Control': file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(file).pipe(res);
};

export const startServer = async (opts: ServerOptions): Promise<RunningServer> => {
  const root = opts.staticDir && fs.existsSync(path.join(opts.staticDir, 'index.html')) ? fs.realpathSync(opts.staticDir) : null;
  const httpServer = http.createServer(staticHandler(root));
  httpServer.headersTimeout = 15_000; httpServer.requestTimeout = 30_000;
  const allowed = new Set(opts.allowedOrigins);
  const io = new Server(httpServer, {
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
    transports: ['websocket'],
    serveClient: false,
    cors: { origin: [...allowed] },
    // Navegadores: solo desde el propio servidor o los origenes permitidos (evita que otra web use la conexion del jugador)
    allowRequest: (req, cb) => {
      const origin = req.headers.origin;
      if (io.engine.clientsCount >= MAX_CONNECTIONS) { cb('servidor lleno', false); return; }
      if (!origin) { cb(null, true); return; }
      const host = req.headers.host;
      cb(null, allowed.has(origin) || origin === `http://${host}` || origin === `https://${host}`);
    },
  });
  const rooms = new RoomManager({
    state: (conn, info) => { io.to(conn).emit('room:state', info); },
    update: (conn, u) => { io.to(conn).emit('game:update', u); },
  }, opts.timing);
  const sweep = setInterval(() => rooms.sweep(), opts.sweepMs ?? 30_000); sweep.unref();

  io.on('connection', (socket: Socket) => {
    let windowStart = Date.now(), count = 0;
    const allow = (): boolean => {
      const t = Date.now();
      if (t - windowStart >= 1000) { windowStart = t; count = 0; }
      count++;
      if (count > KICK_PER_SECOND) { socket.disconnect(true); return false; }
      return count <= RATE_PER_SECOND;
    };
    const handlers: Record<ClientEvent, (p: unknown) => object> = {
      'room:create': () => rooms.create(socket.id),
      'room:join': (p) => rooms.join(socket.id, p),
      'room:resume': (p) => rooms.resume(socket.id, p),
      'room:leave': () => rooms.leave(socket.id),
      'room:resign': () => rooms.resign(socket.id),
      'shop:submit': (p) => rooms.submitShop(socket.id, p),
      'deploy:submit': (p) => rooms.submitDeploy(socket.id, p),
      'game:action': (p) => rooms.action(socket.id, p),
    };
    for (const ev of CLIENT_EVENTS) {
      socket.on(ev, (payload: unknown, ack: unknown) => {
        if (typeof ack !== 'function') return;
        if (!allow()) { ack({ ok: false, error: 'demasiados mensajes seguidos' }); return; }
        try { ack(handlers[ev](payload)); } catch (e) { console.error(`error en ${ev}`, e); ack({ ok: false, error: 'error interno del servidor' }); }
      });
    }
    socket.on('disconnect', () => rooms.disconnect(socket.id));
  });

  await new Promise<void>((resolve, reject) => { httpServer.once('error', reject); httpServer.listen(opts.port, opts.host, () => resolve()); });
  const addr = httpServer.address();
  return {
    port: typeof addr === 'object' && addr ? addr.port : opts.port,
    rooms,
    close: () => new Promise<void>((resolve) => { clearInterval(sweep); rooms.close(); io.close(() => resolve()); }),
  };
};
