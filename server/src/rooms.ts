// Salas de partida online. El servidor es la autoridad: guarda el estado, aplica las acciones con el motor y cronometra.
// Sin framework ni red: recibe identificadores de conexion y envia mensajes a traves de `Outbox` (facil de probar y de
// envolver despues en otro transporte).
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  act, type Action, ACTIVATION_SECONDS, cellDistance, createGame, deployFleet, type GameEvent, type GameState, NEIGHBOR,
  neighborCells, type Placement, type PlayerId, PRE_GAME_SECONDS, rivalOf, RuleError, type ShipClass, shipAt, shipsOf,
} from '../../shared-engine/src/index.ts';
import type { Ack, GameUpdate, Joined, RoomInfo, RoomPhase } from './protocol.ts';
import { CODE_ALPHABET, CODE_LENGTH, parseAction, parseCode, parseFleet, parsePlacements, parseToken } from './validate.ts';

export interface Timing {
  shopMs: number; deployMs: number; turnMs: number;
  /** Sala sin nadie conectado. */
  idleRoomMs: number;
  /** Sala con la partida terminada. */
  finishedRoomMs: number;
  /** Sala esperando al segundo jugador. */
  waitingRoomMs: number;
}
export const DEFAULT_TIMING: Timing = {
  shopMs: 180_000, deployMs: PRE_GAME_SECONDS * 1000, turnMs: ACTIVATION_SECONDS * 1000,
  idleRoomMs: 10 * 60_000, finishedRoomMs: 10 * 60_000, waitingRoomMs: 30 * 60_000,
};
export const MAX_ROOMS = 1000;
/** Flota que se asigna si se agota el tiempo de compra sin elegir. */
export const DEFAULT_FLEET: readonly ShipClass[] = ['sloop', 'sloop', 'sloop'];
const BOARD_MIDDLE = 7 * 16 + 7;

export interface Outbox {
  state(conn: string, info: RoomInfo): void;
  update(conn: string, u: GameUpdate): void;
}
interface Seat { token: string; conn: string | null; fleet: ShipClass[] | null; placements: Placement[] | null; leftAt: number }
export interface Room {
  readonly code: string;
  phase: RoomPhase;
  seats: [Seat, Seat | null];
  game: GameState | null;
  seq: number;
  deadline: number | null;
  timer: ReturnType<typeof setTimeout> | null;
  touched: number;
  abandonedBy: PlayerId | null;
}
type R<T extends object = object> = Ack<T>;
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

const sameToken = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Copia del estado que puede ver un jugador: sin la semilla del azar (los cofres y el viento no se pueden predecir). */
export const redact = (g: GameState, seat: PlayerId): GameState => {
  const c = structuredClone(g);
  c.rng.s = 0;
  if (c.phase === 'deploy') c.players[rivalOf(seat)].fleet = []; // la compra rival no se ve hasta que sale al mar
  return c;
};
const defaultHeading = (cell: number): number => {
  let best = 0, bd = 1e9;
  for (let h = 0; h < 6; h++) { const n = NEIGHBOR[cell * 6 + h]; if (n >= 0 && cellDistance(n, BOARD_MIDDLE) < bd) { bd = cellDistance(n, BOARD_MIDDLE); best = h; } }
  return best;
};

export class RoomManager {
  readonly rooms = new Map<string, Room>();
  private byConn = new Map<string, { room: Room; seat: PlayerId }>();
  private timing: Timing;
  private out: Outbox;
  private now: () => number;
  constructor(out: Outbox, timing: Partial<Timing> = {}, now: () => number = Date.now) {
    this.out = out; this.now = now; this.timing = { ...DEFAULT_TIMING, ...timing };
  }

  // ---------- entrar y salir ----------
  create(conn: string): R<Joined> {
    if (this.byConn.has(conn)) return fail('ya estás en una sala');
    if (this.rooms.size >= MAX_ROOMS) return fail('el servidor está lleno, prueba dentro de un rato');
    let code = '';
    do code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    while (this.rooms.has(code));
    const token = randomBytes(24).toString('hex');
    const room: Room = {
      code, phase: 'waiting', seats: [{ token, conn, fleet: null, placements: null, leftAt: 0 }, null],
      game: null, seq: 0, deadline: null, timer: null, touched: this.now(), abandonedBy: null,
    };
    this.rooms.set(code, room); this.byConn.set(conn, { room, seat: 0 });
    this.broadcastState(room);
    return { ok: true, code, token, seat: 0 };
  }

  join(conn: string, payload: unknown): R<Joined> {
    if (this.byConn.has(conn)) return fail('ya estás en una sala');
    const code = parseCode((payload as { code?: unknown } | null)?.code);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room) return fail('no existe ninguna partida con ese código');
    if (room.seats[1] || room.phase !== 'waiting') return fail('esa partida ya está completa');
    const token = randomBytes(24).toString('hex');
    room.seats[1] = { token, conn, fleet: null, placements: null, leftAt: 0 };
    this.byConn.set(conn, { room, seat: 1 });
    room.phase = 'shop';
    this.setDeadline(room, this.timing.shopMs, () => this.shopTimeout(room));
    this.broadcastState(room);
    return { ok: true, code: room.code, token, seat: 1 };
  }

  /** Volver a una sala tras recargar la pagina o perder la conexion. */
  resume(conn: string, payload: unknown): R<Joined> {
    const p = payload as { code?: unknown; token?: unknown } | null;
    const code = parseCode(p?.code), token = parseToken(p?.token);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room || !token) return fail('la partida ya no existe');
    const seat = ([0, 1] as PlayerId[]).find((i) => { const s = room.seats[i]; return !!s && sameToken(s.token, token); });
    if (seat === undefined) return fail('la partida ya no existe');
    const prev = this.byConn.get(conn);
    if (prev && prev.room !== room) return fail('ya estás en otra sala');
    const s = room.seats[seat] as Seat;
    if (s.conn && s.conn !== conn) this.byConn.delete(s.conn); // la conexion anterior queda huerfana
    s.conn = conn; this.byConn.set(conn, { room, seat });
    this.broadcastState(room);
    return { ok: true, code: room.code, token, seat };
  }

  disconnect(conn: string): void {
    const at = this.byConn.get(conn); if (!at) return;
    this.byConn.delete(conn);
    const s = at.room.seats[at.seat];
    if (s && s.conn === conn) { s.conn = null; s.leftAt = this.now(); }
    this.broadcastState(at.room);
  }

  /** Salir voluntariamente. Antes de empezar a jugar, la sala se cierra; durante la partida sigue corriendo el cronometro. */
  leave(conn: string): R {
    const at = this.byConn.get(conn); if (!at) return { ok: true };
    const { room, seat } = at;
    if (room.phase === 'waiting') { this.disconnect(conn); this.remove(room); return { ok: true }; }
    if (room.phase === 'shop' || room.phase === 'deploy') this.abandon(room, seat);
    this.disconnect(conn);
    return { ok: true };
  }

  resign(conn: string): R {
    const at = this.byConn.get(conn); if (!at) return fail('no estás en ninguna sala');
    const { room, seat } = at;
    if (room.phase === 'play' && room.game) {
      const g = structuredClone(room.game);
      g.phase = 'over'; g.activation = null; g.winner = rivalOf(seat);
      room.game = g; room.seq++;
      const ev: GameEvent[] = [{ type: 'over', winner: g.winner }];
      this.broadcastUpdate(room, seat, null, ev);
      this.finish(room);
      return { ok: true };
    }
    if (room.phase === 'shop' || room.phase === 'deploy') { this.abandon(room, seat); return { ok: true }; }
    return fail('no hay ninguna partida en curso');
  }

  // ---------- compra y despliegue ----------
  submitShop(conn: string, payload: unknown): R {
    const at = this.byConn.get(conn); if (!at) return fail('no estás en ninguna sala');
    const { room, seat } = at;
    if (room.phase !== 'shop') return fail('no es la fase de compra');
    const fleet = parseFleet(payload);
    if (!fleet) return fail('compra no válida: de 3 a 6 barcos sin pasar de 1600 monedas');
    const s = room.seats[seat] as Seat;
    if (s.fleet) return fail('ya has hecho tu compra');
    s.fleet = fleet; room.touched = this.now();
    if (room.seats.every((x) => x?.fleet)) this.startDeploy(room); else this.broadcastState(room);
    return { ok: true };
  }

  submitDeploy(conn: string, payload: unknown): R {
    const at = this.byConn.get(conn); if (!at) return fail('no estás en ninguna sala');
    const { room, seat } = at;
    if (room.phase !== 'deploy' || !room.game) return fail('no es la fase de despliegue');
    const s = room.seats[seat] as Seat;
    if (s.placements) return fail('ya has desplegado');
    const pl = parsePlacements(payload);
    if (!pl) return fail('despliegue no válido');
    try { deployFleet(structuredClone(room.game), seat, pl); } catch (e) { if (e instanceof RuleError) return fail(e.message); throw e; }
    s.placements = pl; room.touched = this.now();
    if (room.seats.every((x) => x?.placements)) this.startPlay(room); else this.broadcastState(room);
    return { ok: true };
  }

  // ---------- partida ----------
  action(conn: string, payload: unknown): R<{ seq: number }> {
    const at = this.byConn.get(conn); if (!at) return fail('no estás en ninguna sala');
    const { room, seat } = at;
    if (room.phase !== 'play' || !room.game) return fail('la partida no está en juego');
    const a = parseAction((payload as { action?: unknown } | null)?.action);
    if (!a) return fail('acción no válida');
    return this.apply(room, seat, a);
  }

  /** Aplica una accion sobre una copia del estado: si algo falla, el estado de la sala no cambia. */
  private apply(room: Room, seat: PlayerId, a: Action): R<{ seq: number }> {
    const g = room.game as GameState;
    const before = { current: g.current, round: g.round, activation: g.activation };
    const next = structuredClone(g);
    let ev: GameEvent[];
    try { ev = act(next, seat, a); } catch (e) {
      if (e instanceof RuleError) return fail(e.message);
      console.error('error inesperado del motor', e);
      return fail('acción no válida');
    }
    room.game = next; room.seq++; room.touched = this.now();
    const boundary = (before.activation && !next.activation) || before.current !== next.current || before.round !== next.round || a.type === 'pass';
    if (next.phase === 'play' && boundary) this.setDeadline(room, this.timing.turnMs, () => this.turnTimeout(room));
    this.broadcastUpdate(room, seat, a, ev);
    if (next.phase === 'over') this.finish(room);
    return { ok: true, seq: room.seq };
  }

  /** Se acaba el tiempo: termina la activacion en curso; si no habia, el primer barco pendiente pasa su turno. */
  private turnTimeout(room: Room): void {
    const g = room.game; if (!g || g.phase !== 'play') return;
    const p = g.current;
    if (g.activation) { this.apply(room, p, { type: 'endActivation' }); return; }
    const s = shipsOf(g, p).find((x) => x.activatedRound !== g.round);
    if (s) { this.apply(room, p, { type: 'activate', ship: s.id }); this.apply(room, p, { type: 'endActivation' }); } else this.apply(room, p, { type: 'pass' });
  }

  private shopTimeout(room: Room): void {
    if (room.phase !== 'shop') return;
    for (const s of room.seats) if (s && !s.fleet) s.fleet = [...DEFAULT_FLEET];
    this.startDeploy(room);
  }
  private startDeploy(room: Room): void {
    const [a, b] = room.seats as [Seat, Seat];
    const setup = (f: ShipClass[]) => ({ active: f.slice(0, 3), reserve: f.slice(3), captains: [] });
    room.game = createGame(randomInt(2 ** 31 - 1), [setup(a.fleet as ShipClass[]), setup(b.fleet as ShipClass[])]);
    room.phase = 'deploy'; room.touched = this.now();
    this.setDeadline(room, this.timing.deployMs, () => this.deployTimeout(room));
    this.broadcastState(room);
  }
  private deployTimeout(room: Room): void {
    if (room.phase !== 'deploy' || !room.game) return;
    const g = room.game;
    room.seats.forEach((s, i) => {
      if (!s || s.placements) return;
      const cells = neighborCells(g.map.bases[i]).filter((c) => !shipAt(g, c));
      s.placements = [0, 1, 2].map((k) => ({ fleetIndex: k, captain: null, cell: cells[k], heading: defaultHeading(cells[k]) }));
    });
    this.startPlay(room);
  }
  /** Los dos despliegues se aplican a la vez: ninguno ve la colocacion del otro antes de confirmar la suya. */
  private startPlay(room: Room): void {
    const g = room.game as GameState;
    room.seats.forEach((s, i) => deployFleet(g, i as PlayerId, (s as Seat).placements as Placement[]));
    room.phase = 'play'; room.seq++; room.touched = this.now();
    this.setDeadline(room, this.timing.turnMs, () => this.turnTimeout(room));
    this.broadcastState(room);
  }
  private finish(room: Room): void {
    room.phase = 'over'; this.clearDeadline(room); room.touched = this.now();
    this.broadcastState(room);
  }
  private abandon(room: Room, seat: PlayerId): void {
    room.phase = 'over'; room.abandonedBy = seat; room.game = null; this.clearDeadline(room); room.touched = this.now();
    this.broadcastState(room);
  }

  // ---------- plazos y limpieza ----------
  private setDeadline(room: Room, ms: number, fn: () => void): void {
    this.clearDeadline(room);
    room.deadline = this.now() + ms;
    room.timer = setTimeout(() => { room.timer = null; room.deadline = null; fn(); }, ms);
    room.timer.unref?.();
  }
  private clearDeadline(room: Room): void { if (room.timer) clearTimeout(room.timer); room.timer = null; room.deadline = null; }
  private remove(room: Room): void {
    this.clearDeadline(room); this.rooms.delete(room.code);
    for (const s of room.seats) if (s?.conn) this.byConn.delete(s.conn);
  }
  /** Borra salas terminadas, abandonadas o que llevan demasiado esperando. */
  sweep(): void {
    const t = this.now();
    for (const room of [...this.rooms.values()]) {
      const seats = room.seats.filter((s): s is Seat => !!s);
      const nobody = seats.every((s) => !s.conn);
      const lastLeft = Math.max(...seats.map((s) => s.leftAt));
      if ((room.phase === 'over' && t - room.touched > this.timing.finishedRoomMs)
        || (room.phase === 'waiting' && t - room.touched > this.timing.waitingRoomMs)
        || (nobody && t - lastLeft > this.timing.idleRoomMs)) this.remove(room);
    }
  }
  close(): void { for (const r of [...this.rooms.values()]) this.remove(r); }

  // ---------- envios ----------
  private msLeft(room: Room): number | null { return room.deadline === null ? null : Math.max(0, room.deadline - this.now()); }
  info(room: Room, seat: PlayerId): RoomInfo {
    const s = room.seats[seat];
    return {
      code: room.code, seat, phase: room.phase, rivalConnected: !!room.seats[rivalOf(seat)]?.conn,
      shopDone: [!!room.seats[0].fleet, !!room.seats[1]?.fleet], deployDone: [!!room.seats[0].placements, !!room.seats[1]?.placements],
      msLeft: this.msLeft(room), seq: room.seq, state: room.game ? redact(room.game, seat) : null, myFleet: s?.fleet ?? null,
      fleets: room.phase === 'over' && room.seats[0].fleet && room.seats[1]?.fleet ? [room.seats[0].fleet, room.seats[1].fleet] : null,
      abandonedBy: room.abandonedBy,
    };
  }
  private broadcastState(room: Room): void {
    room.seats.forEach((s, i) => { if (s?.conn) this.out.state(s.conn, this.info(room, i as PlayerId)); });
  }
  private broadcastUpdate(room: Room, seat: PlayerId, action: Action | null, events: GameEvent[]): void {
    const g = room.game as GameState;
    room.seats.forEach((s, i) => {
      if (s?.conn) this.out.update(s.conn, { seq: room.seq, seat, action, events, state: redact(g, i as PlayerId), msLeft: this.msLeft(room) });
    });
  }
}
