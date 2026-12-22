// Arranque: node src/main.ts
//   HOST            127.0.0.1 por defecto (solo este ordenador). En un alojamiento en la nube: 0.0.0.0.
//   PORT            8787 por defecto (los alojamientos suelen fijarlo ellos).
//   ALLOWED_ORIGINS origenes web extra permitidos, separados por comas (por defecto, el Vite de desarrollo).
//   STATIC_DIR      carpeta del cliente compilado (por defecto ../client-web/dist si existe).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 8787);
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((s) => s.trim()).filter(Boolean);
const staticDir = process.env.STATIC_DIR ?? path.resolve(here, '../../client-web/dist');

const s = await startServer({ host, port, allowedOrigins, staticDir });
console.log(`Piratas del Estrecho: servidor en http://${host}:${s.port}${host === '127.0.0.1' ? ' (solo accesible desde este ordenador)' : ''}`);
const stop = (): void => { void s.close().then(() => process.exit(0)); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
