// Pruebas de extremo a extremo con clientes Socket.io reales contra un servidor en 127.0.0.1 (puerto aleatorio).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import { neighborCells, type PlayerId } from '../../shared-engine/src/index.ts';
import type { Ack, GameUpdate, Joined, RoomInfo } from '../src/protocol.ts';
import { type RunningServer, startServer } from '../src/server.ts';

let srv: RunningServer;
let url = '';
const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'piratas-static-'));
const sockets: Socket[] = [];

before(async () => {
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!DOCTYPE html><title>Piratas</title>');
  srv = await startServer({ host: '127.0.0.1', port: 0, allowedOrigins: ['http://localhost:5173'], staticDir, timing: { turnMs: 400 } });
  url = `http://127.0.0.1:${srv.port}`;
});
after(async () => { for (const s of sockets) s.close(); await srv.close(); fs.rmSync(staticDir, { recursive: true, force: true }); });

const connect = (headers?: Record<string, string>): Promise<Socket> => new Promise((resolve, reject) => {
  const s = io(url, { transports: ['websocket'], reconnection: false, forceNew: true, extraHeaders: headers });
  sockets.push(s);
  s.once('connect', () => resolve(s));
  s.once('connect_error', (e) => reject(e));
});
const req = <T extends object = object>(s: Socket, ev: string, payload: unknown = {}): Promise<Ack<T>> => s.timeout(3000).emitWithAck(ev, payload);
/** Ultimo mensaje recibido de un tipo que cumpla la condicion (espera si aun no ha llegado). */
const track = (s: Socket) => {
  const states: RoomInfo[] = []; const updates: GameUpdate[] = [];
  s.on('room:state', (i: RoomInfo) => states.push(i)); s.on('game:update', (u: GameUpdate) => updates.push(u));
  const wait = async <T>(list: T[], ok: (x: T) => boolean, ms = 3000): Promise<T> => {
    const t0 = Date.now();
    for (;;) { const hit = [...list].reverse().find(ok); if (hit) return hit; if (Date.now() - t0 > ms) throw new Error('no llegó el mensaje esperado'); await new Promise((r) => setTimeout(r, 15)); }
  };
  return { states, updates, state: (ok: (i: RoomInfo) => boolean, ms?: number) => wait(states, ok, ms), update: (ok: (u: GameUpdate) => boolean, ms?: number) => wait(updates, ok, ms) };
};

/** Dos jugadores en una sala ya en juego. */
const playingRoom = async () => {
  const a = await connect(), b = await connect(); const ta = track(a), tb = track(b);
  const ja = await req<Joined>(a, 'room:create'); assert.ok(ja.ok);
  const jb = await req<Joined>(b, 'room:join', { code: ja.code.toLowerCase() }); assert.ok(jb.ok);
  assert.equal(jb.seat, 1);
  for (const s of [a, b]) assert.ok((await req(s, 'shop:submit', { ships: ['schooner', 'sloop', 'sloop', 'sloop'] })).ok);
  const da = await ta.state((i) => i.phase === 'deploy'); const db = await tb.state((i) => i.phase === 'deploy');
  const place = async (s: Socket, info: RoomInfo, seat: PlayerId) => {
    const cells = neighborCells(info.state!.map.bases[seat]);
    return req(s, 'deploy:submit', { placements: [0, 1, 2].map((k) => ({ fleetIndex: k, cell: cells[k], heading: 0 })) });
  };
  assert.ok((await place(a, da, 0)).ok); assert.ok((await place(b, db, 1)).ok);
  const pa = await ta.state((i) => i.phase === 'play'); await tb.state((i) => i.phase === 'play');
  return { a, b, ta, tb, ja, jb, pa };
};

test('crear, unirse con el codigo y rechazar codigos malos o salas llenas', async () => {
  const a = await connect(), b = await connect(), c = await connect();
  const ta = track(a);
  const ja = await req<Joined>(a, 'room:create');
  assert.ok(ja.ok); assert.match(ja.code, /^[A-Z2-9]{6}$/); assert.match(ja.token, /^[0-9a-f]{48}$/);
  assert.equal((await ta.state((i) => i.phase === 'waiting')).rivalConnected, false);
  assert.equal((await req(b, 'room:join', { code: 'ZZZZZZ' })).ok, false);
  assert.ok((await req(b, 'room:join', { code: ja.code })).ok);
  assert.equal((await ta.state((i) => i.phase === 'shop')).rivalConnected, true);
  const full = await req(c, 'room:join', { code: ja.code });
  assert.equal(full.ok, false);
  assert.equal((await req(a, 'room:create')).ok, false, 'no se puede estar en dos salas');
});

test('compra y despliegue validados; el despliegue rival no se ve y la semilla nunca sale del servidor', async () => {
  const a = await connect(), b = await connect(); const ta = track(a), tb = track(b);
  const ja = await req<Joined>(a, 'room:create'); assert.ok(ja.ok); await req(b, 'room:join', { code: ja.code });
  assert.equal((await req(a, 'shop:submit', { ships: ['galleon', 'frigate'] })).ok, false, 'menos de 3 barcos');
  assert.equal((await req(a, 'shop:submit', { ships: ['galleon', 'frigate', 'sloop'] })).ok, false, 'por encima de 1600');
  assert.equal((await req(a, 'shop:submit', { ships: ['sloop', 'sloop', 'yate'] })).ok, false, 'clase inventada');
  assert.ok((await req(a, 'shop:submit', { ships: ['brigantine', 'schooner', 'sloop', 'sloop', 'sloop'] })).ok);
  assert.equal((await req(a, 'shop:submit', { ships: ['sloop', 'sloop', 'sloop'] })).ok, false, 'solo una compra');
  assert.ok((await req(b, 'shop:submit', { ships: ['frigate', 'sloop', 'sloop', 'sloop'] })).ok);
  const da = await ta.state((i) => i.phase === 'deploy');
  assert.equal(da.state!.rng.s, 0, 'semilla oculta');
  assert.equal(da.state!.players[1].fleet.length, 0, 'compra rival oculta durante el despliegue');
  assert.equal(da.state!.players[0].fleet.length, 5);
  const cells = neighborCells(da.state!.map.bases[0]);
  assert.equal((await req(a, 'deploy:submit', { placements: [{ fleetIndex: 0, cell: 0, heading: 0 }] })).ok, false);
  const bad = await req(a, 'deploy:submit', { placements: [0, 1, 2].map((k) => ({ fleetIndex: k, cell: 120, heading: 0 })) });
  assert.equal(bad.ok, false, 'fuera de la base');
  assert.ok((await req(a, 'deploy:submit', { placements: [4, 0, 2].map((k, i) => ({ fleetIndex: k, cell: cells[i], heading: 1 })) })).ok);
  const db = await tb.state((i) => i.phase === 'deploy' && i.deployDone[0]);
  assert.equal(db.state!.ships.length, 0, 'B no ve los barcos de A hasta que despliega');
  const dbb = await tb.state((i) => i.phase === 'deploy');
  const cb = neighborCells(dbb.state!.map.bases[1]);
  assert.ok((await req(b, 'deploy:submit', { placements: [0, 1, 2].map((k) => ({ fleetIndex: k, cell: cb[k], heading: 0 })) })).ok);
  const p = await ta.state((i) => i.phase === 'play');
  assert.deepEqual(p.state!.ships.filter((s) => s.owner === 0).map((s) => s.cls), ['sloop', 'brigantine', 'sloop']);
  assert.deepEqual(p.state!.players[0].reserve, ['schooner', 'sloop']);
  assert.equal(p.state!.rng.s, 0);
});

test('acciones: solo en tu turno, las reglas las decide el motor y los dos reciben el resultado', async () => {
  const { a, b, ta, tb, pa } = await playingRoom();
  const g = pa.state!;
  assert.equal(g.current, 0);
  const mine = g.ships.find((s) => s.owner === 0)!, theirs = g.ships.find((s) => s.owner === 1)!;
  assert.match((await req(b, 'game:action', { action: { type: 'activate', ship: theirs.id } }) as { error: string }).error, /turno/);
  assert.equal((await req(a, 'game:action', { action: { type: 'activate', ship: theirs.id } })).ok, false, 'barco ajeno');
  const r = await req<{ seq: number }>(a, 'game:action', { action: { type: 'activate', ship: mine.id } });
  assert.ok(r.ok);
  const u = await tb.update((x) => x.seq === r.seq);
  assert.equal(u.seat, 0); assert.equal(u.state.activation?.ship, mine.id); assert.equal(u.state.rng.s, 0);
  assert.ok((await req(a, 'game:action', { action: { type: 'endActivation' } })).ok);
  const after = await ta.update((x) => x.action?.type === 'endActivation');
  assert.equal(after.state.current, 1, 'turno alterno barco a barco');
  assert.ok(after.msLeft! > 0);
});

test('mensajes malformados o enormes se rechazan sin romper nada', async () => {
  const { a, ta } = await playingRoom();
  const junk: unknown[] = [null, 'hola', 42, [], { action: null }, { action: { type: 'move', steps: 'FFF' } },
    { action: { type: 'move', steps: Array(500).fill('F') } }, { action: { type: 'load', ingots: [75] } },
    { action: { type: 'fire', side: 'proa', target: 1 } }, { action: { type: 'activate', ship: -1 } }, { action: { type: '__proto__' } },
    { action: { type: 'deployReserve', slot: 0, reserveIndex: 0, captain: 'lobo_de_mar', cell: 1e9, heading: 0 } }];
  for (const p of junk) assert.equal((await req(a, 'game:action', p)).ok, false, JSON.stringify(p)?.slice(0, 60));
  const huge = await new Promise<string>((resolve) => { a.once('disconnect', (why) => resolve(why)); a.emit('game:action', { action: { type: 'move', steps: 'x'.repeat(40_000) } }, () => resolve('respondido')); });
  assert.notEqual(huge, 'respondido', 'un mensaje de mas de 16 KB corta la conexion');
  assert.ok(ta.states.length > 0);
});

test('demasiados mensajes seguidos se frenan', async () => {
  const s = await connect();
  const res = await Promise.all(Array.from({ length: 40 }, () => req(s, 'room:leave')));
  assert.ok(res.some((r) => !r.ok && /demasiados/.test(r.error)));
});

test('el cronometro del servidor pasa el turno si nadie actua', async () => {
  const { tb } = await playingRoom();
  const u = await tb.update((x) => x.action?.type === 'endActivation' && x.seat === 0, 3000);
  assert.equal(u.state.current, 1);
  assert.equal(u.state.ships.filter((s) => s.owner === 0 && s.activatedRound === 1).length, 1);
});

test('reconexion con el token; un token falso no entra', async () => {
  const { a, ja } = await playingRoom();
  a.close();
  const c = await connect(); const tc = track(c);
  assert.equal((await req(c, 'room:resume', { code: ja.code, token: '0'.repeat(48) })).ok, false);
  const r = await req<Joined>(c, 'room:resume', { code: ja.code, token: ja.token });
  assert.ok(r.ok); assert.equal(r.seat, 0);
  const i = await tc.state((x) => x.phase === 'play');
  assert.equal(i.state!.rng.s, 0);
});

test('rendirse da la victoria al rival y muestra las compras para el cobro', async () => {
  const { b, ta } = await playingRoom();
  assert.ok((await req(b, 'room:resign')).ok);
  const u = await ta.update((x) => x.action === null);
  assert.equal(u.state.winner, 0);
  const over = await ta.state((x) => x.phase === 'over');
  assert.equal(over.fleets?.length, 2);
});

test('abandonar durante la compra cierra la partida para los dos', async () => {
  const a = await connect(), b = await connect(); const ta = track(a);
  const ja = await req<Joined>(a, 'room:create'); assert.ok(ja.ok); await req(b, 'room:join', { code: ja.code });
  assert.ok((await req(b, 'room:leave')).ok);
  const i = await ta.state((x) => x.phase === 'over');
  assert.equal(i.abandonedBy, 1); assert.equal(i.state, null);
});

test('origen ajeno rechazado; el permitido entra', async () => {
  await assert.rejects(connect({ Origin: 'https://web-maliciosa.example' }));
  const ok = await connect({ Origin: 'http://localhost:5173' });
  assert.ok(ok.connected);
});

const get = (p: string): Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }> => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port: srv.port, path: p }, (res) => {
    let body = ''; res.on('data', (d) => { body += d; }); res.on('end', () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
  }).on('error', reject);
});
test('archivos estaticos: sin salir de la carpeta y con cabeceras de seguridad', async () => {
  const home = await get('/');
  assert.equal(home.status, 200); assert.match(home.body, /Piratas/);
  assert.match(String(home.headers['content-security-policy']), /default-src 'self'/);
  assert.equal(home.headers['x-content-type-options'], 'nosniff');
  for (const p of ['/../package.json', '/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/etc/passwd', '/assets/../../package.json']) {
    const r = await get(p);
    assert.ok(!/"name"|root:/.test(r.body), `${p} no debe devolver archivos de fuera`);
  }
  assert.equal((await get('/%E0%A4%A')).status, 400);
  assert.equal((await get('/salud')).body, 'ok');
});
