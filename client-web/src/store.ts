// Estado de la interfaz y controlador de la partida local (humano contra bot, o dos humanos en el mismo equipo).
// El motor es la unica fuente de verdad: toda accion pasa por `act` y despues se anima con los eventos que devuelve.
import { defineStore } from 'pinia';
import { computed, markRaw, ref, shallowRef, watch } from 'vue';
import {
  act, type Action, ACTIVATION_SECONDS, activationPa, arcHexes, canBoard, canRepair, cellDistance, cellOf, chestSize, createGame,
  cubeOf, deployFleet, DIR_NAMES, enterCosts, EXPLORE_PA, fastSearch, type FastSearch, fleetCost, freeBaseCells, type GameEvent,
  type GameState, inBoard, type Ingot, type MoveStep, isOwnBaseShallow, islandAtShallow, MAX_SHIPS_PER_MATCH, MIN_SHIPS_TO_PLAY, NEIGHBOR,
  neighborCells, nextShot, type PlayerId, PRE_GAME_SECONDS, rivalOf, RuleError, scoreOf, settle, type Ship, shipAt, type ShipClass,
  SHIPS, shipsOf, shotPreview, type Side, STARTING_GOLD, stepsTo, sumIngots, UNREACHED,
} from '@engine';
import { Bot, STYLES } from '@bots';
import type { GameUpdate, Joined, RoomInfo } from '@protocol';
import { type BoardView, NO_OVERLAYS, type Overlays } from './board/BoardView.ts';
import { clearSession, loadSession, Net, saveSession, SERVER_URL } from './net.ts';

export type Screen = 'menu' | 'lobby' | 'shop' | 'deploy' | 'play' | 'over';
export type Mode = 'bot' | 'hotseat' | 'online';
export type Aim = null | Side | 'board' | 'reserve';

/** Flotas del bot (1600 monedas). Los 3 primeros barcos van a los huecos y el resto a la reserva. */
export const BOT_FLEETS: readonly ShipClass[][] = [
  ['brigantine', 'schooner', 'sloop', 'sloop', 'sloop'],
  ['frigate', 'sloop', 'sloop', 'sloop'],
  ['schooner', 'schooner', 'sloop', 'sloop', 'sloop'],
  ['schooner', 'sloop', 'sloop', 'sloop', 'sloop', 'sloop'],
  ['brigantine', 'brigantine', 'sloop', 'sloop'],
  ['galleon', 'sloop', 'sloop'],
  ['frigate', 'schooner', 'sloop'],
];
if (BOT_FLEETS.some((f) => fleetCost(f) > STARTING_GOLD)) throw new Error('flota del bot por encima del presupuesto');
export const BOT_STYLE_NAMES: Record<string, string> = {
  mercader: 'Mercader (evita el combate)', equilibrado: 'Equilibrado', corsario: 'Corsario (oportunista)',
  cazador: 'Cazador (busca pelea)', bloqueador: 'Bloqueador (acosa tu base)',
};
export const PLAYER_NAME = (p: PlayerId): string => (p === 0 ? 'Jugador 1' : 'Jugador 2');
export const COLOR_NAME = (p: PlayerId): string => (p === 0 ? 'azul' : 'rojo');
export const INGOT_NAME: Record<Ingot, string> = { 50: 'plata', 100: 'oro', 150: 'platino' };

const BOARD_MIDDLE = 7 * 16 + 7;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export interface MovePlan { cell: number; cost: number; heading: number; steps: ReturnType<typeof stepsTo>; path: number[] }
export interface PaInfo { pa: number; straight: number; fired: Side[]; boarded: boolean; used: boolean; active: boolean }

export const useGame = defineStore('game', () => {
  // ---------- configuracion ----------
  const screen = ref<Screen>('menu');
  const mode = ref<Mode>('bot');
  const botStyle = ref('equilibrado');
  const useTimer = ref(true);
  const fast = ref(false);
  /** Multiplicador de velocidad de animaciones y pausas (1 normal, 2 rapidas; las pruebas automaticas lo suben). */
  const speed = ref(1);
  watch(fast, (f) => { speed.value = f ? 2 : 1; });
  const scale = ref(1);
  /** Cambia cuando se mueve la camara (para recolocar el popup del cofre). */
  const camRev = ref(0);

  // ---------- compra ----------
  const purchases = ref<[ShipClass[], ShipClass[]]>([[], []]);
  const shopPlayer = ref<PlayerId>(0);
  const spent = (p: PlayerId): number => fleetCost(purchases.value[p]);

  // ---------- partida ----------
  const game = shallowRef<GameState | null>(null);
  const rev = ref(0); // se incrementa tras cada cambio del estado del motor (GameState no es reactivo)
  const turnSeq = ref(0);
  const busy = ref(false);
  const botThinking = ref(false);
  let view: BoardView | null = null;
  let bot: Bot | null = null;
  // ---------- online ----------
  let net: Net | null = null;
  const serverUrl = ref(SERVER_URL);
  const onlineSeat = ref<PlayerId>(0);
  const roomCode = ref('');
  const room = shallowRef<RoomInfo | null>(null);
  const connected = ref(true);
  const waitingRival = ref(false); // compra o despliegue enviados, esperando al otro
  const savedSession = ref(loadSession());
  const online = computed(() => mode.value === 'online');
  const humans = computed<PlayerId[]>(() => (mode.value === 'bot' ? [0] : mode.value === 'online' ? [onlineSeat.value] : [0, 1]));
  const isHuman = (p: PlayerId): boolean => humans.value.includes(p);
  const G = (): GameState => game.value as GameState;
  const bump = (): void => { rev.value++; };

  // ---------- interfaz ----------
  const selected = ref<number | null>(null);
  const hover = ref<number | null>(null);
  const aim = ref<Aim>(null);
  const reservePick = ref(0);
  const chestOpen = ref<number | null>(null);
  const log = ref<{ id: number; text: string; p: PlayerId | null }[]>([]);
  const toast = ref('');
  const timeLeft = ref(ACTIVATION_SECONDS);
  let logId = 0; let toastTimer = 0;
  const say = (text: string, p: PlayerId | null = null): void => { log.value = [...log.value.slice(-7), { id: logId++, text, p }]; };
  const warn = (text: string): void => { toast.value = text; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { toast.value = ''; }, 3200); };

  // ---------- despliegue ----------
  const deployPlayer = ref<PlayerId>(0);
  const deployPlaced = ref<{ fleetIndex: number; cell: number; heading: number }[]>([]);
  const deployPick = ref<number | null>(0);
  const deploySel = ref<number | null>(null);
  const deployTime = ref(PRE_GAME_SECONDS);
  let deployTimer = 0; let turnTimer = 0;

  const viewer = computed<PlayerId>(() => {
    rev.value;
    if (mode.value === 'online') return onlineSeat.value;
    if (screen.value === 'deploy') return deployPlayer.value;
    const g = game.value;
    if (mode.value === 'hotseat' && g && g.phase === 'play') return g.current;
    return 0;
  });
  const humanTurn = computed(() => { rev.value; const g = game.value; return !!g && g.phase === 'play' && isHuman(g.current); });
  const myTurn = computed(() => humanTurn.value && !busy.value);

  // ---------- barco que puede actuar ----------
  const actor = computed<Ship | null>(() => {
    rev.value;
    const g = game.value;
    if (!g || g.phase !== 'play' || !isHuman(g.current)) return null;
    if (g.activation) return g.ships[g.activation.ship];
    const s = selected.value !== null ? g.ships[selected.value] : null;
    return s && !s.sunk && s.owner === g.current && s.activatedRound !== g.round ? s : null;
  });
  const paInfo = computed<PaInfo | null>(() => {
    const s = actor.value; if (!s) return null;
    const g = G(); const a = g.activation;
    if (a) return { pa: a.pa, straight: a.straight, fired: a.firedSides, boarded: a.boarded, used: a.moved || a.explored || a.boarded || a.firedSides.length > 0, active: true };
    return { pa: activationPa(s.stats.basePa, s.heading, g.wind), straight: 0, fired: [], boarded: false, used: false, active: false };
  });
  const search = computed<FastSearch | null>(() => {
    const s = actor.value, i = paInfo.value;
    if (!s || !i || busy.value) return null;
    return markRaw(fastSearch(s.cell, s.heading, i.straight, i.pa, enterCosts(G())));
  });
  const reach = computed<number[]>(() => {
    const S = search.value, s = actor.value; if (!S || !s) return [];
    const out = new Set<number>();
    for (const st of S.states) { const c = Math.floor(st / 18); if (c !== s.cell) out.add(c); }
    return [...out];
  });
  /** Ruta tipo Civilization V hasta la celda: la mas barata; si no se llega, recortada en la alcanzable mas cercana. */
  const planTo = (target: number): MovePlan | null => {
    const S = search.value, s = actor.value; if (!S || !s || target === s.cell) return null;
    let best = -1, bc = 1e9, bst = -1;
    for (let h = 0; h < 6; h++) for (let st = 0; st < 3; st++) {
      const k = target * 18 + h * 3 + st; const c = S.cost[k];
      if (c !== UNREACHED && (c < bc || (c === bc && st > bst))) { best = k; bc = c; bst = st; }
    }
    if (best < 0) {
      let bd = 1e9;
      for (const k of S.states) {
        const cell = Math.floor(k / 18); if (cell === s.cell) continue;
        const d = cellDistance(cell, target), c = S.cost[k], st = k % 3;
        if (d < bd || (d === bd && (c < bc || (c === bc && st > bst)))) { bd = d; bc = c; best = k; bst = st; }
      }
      if (best < 0 || bd >= cellDistance(s.cell, target)) return null;
    }
    const steps = stepsTo(S, best);
    const path = [s.cell]; let cell = s.cell, h = s.heading;
    for (const k of steps) { if (k === 'F') { cell = NEIGHBOR[cell * 6 + h]; path.push(cell); } else h = (h + (k === 'S' ? 1 : 5)) % 6; }
    return { cell: Math.floor(best / 18), cost: bc, heading: Math.floor((best % 18) / 3), steps, path };
  };
  const plan = computed<MovePlan | null>(() => (aim.value === null && hover.value !== null && myTurn.value ? planTo(hover.value) : null));

  const enemiesOf = (p: PlayerId): Ship[] => shipsOf(G(), rivalOf(p));
  const fireTargets = (side: Side): { ship: Ship; damage: number; enfilade: boolean }[] => {
    const s = actor.value; if (!s) return [];
    return enemiesOf(s.owner).flatMap((t) => { const r = shotPreview(G(), s, side, t); return r ? [{ ship: t, damage: r.damage, enfilade: r.enfilade }] : []; });
  };
  const boardTargets = (): Ship[] => { const s = actor.value; return s ? enemiesOf(s.owner).filter((t) => cellDistance(t.cell, s.cell) === 1) : []; };

  const can = computed(() => {
    rev.value;
    const none = { turnPort: false, turnStarboard: false, port: false, starboard: false, board: false, explore: false, chest: false, repair: false, end: false, reserve: false, pass: false, turnCost: 1 };
    const g = game.value; if (!g || !myTurn.value) return none;
    const p = g.current, pl = g.players[p];
    const reserve = !g.activation && pl.reserve.length > 0 && pl.slots.some((x) => x === null) && freeBaseCells(g, p).length > 0;
    const s = actor.value, i = paInfo.value;
    if (!s || !i) return { ...none, reserve, pass: true, end: !!g.activation };
    const turnCost = i.straight >= 2 ? 0 : 1;
    const isl = islandAtShallow(g, s.cell);
    const shot = (side: Side): boolean => nextShot(i.pa, s.stats.doubleBroadside, i.fired, side).allowed && fireTargets(side).length > 0;
    return {
      turnPort: i.pa >= turnCost, turnStarboard: i.pa >= turnCost, turnCost,
      port: shot('port'), starboard: shot('starboard'),
      board: canBoard(i.pa, 1, i.boarded) && boardTargets().length > 0,
      explore: !!isl && !isl.explored && i.pa >= EXPLORE_PA,
      chest: !!isl && isl.explored && isl.chest.length > 0,
      repair: canRepair(g.map.terrain[s.cell], i.used, s.hp, s.stats.maxHp) && (isOwnBaseShallow(g, p, s.cell) || !!isl),
      end: !!g.activation, reserve, pass: true,
    };
  });

  // ---------- resaltados del tablero ----------
  const overlays = computed<Overlays>(() => {
    rev.value;
    const g = game.value; if (!g) return NO_OVERLAYS;
    if (screen.value === 'deploy') {
      const p = deployPlayer.value; const placed = deployPlaced.value;
      const fleet = g.players[p].fleet;
      return {
        ...NO_OVERLAYS, hover: hover.value,
        zone: neighborCells(g.map.bases[p]).filter((c) => !placed.some((x) => x.cell === c) && !shipAt(g, c)),
        ghosts: placed.map((x, i) => ({ cls: fleet[x.fleetIndex], owner: p, cell: x.cell, heading: x.heading, selected: deploySel.value === i })),
      };
    }
    if (g.phase !== 'play') return NO_OVERLAYS;
    const o: Overlays = { ...NO_OVERLAYS, hover: hover.value, selected: selected.value !== null && !g.ships[selected.value]?.sunk ? selected.value : null };
    if (!myTurn.value) return o;
    const s = actor.value;
    if (aim.value === 'reserve') {
      const p = g.current; const cls = g.players[p].reserve[reservePick.value];
      o.zone = freeBaseCells(g, p);
      if (cls && hover.value !== null && o.zone.includes(hover.value)) o.ghosts = [{ cls, owner: p, cell: hover.value, heading: defaultHeading(g, hover.value), selected: false }];
      return o;
    }
    if (!s) return o;
    o.selected = s.id;
    if (aim.value === 'port' || aim.value === 'starboard') {
      o.arc = arcHexes(cubeOf(s.cell), s.heading, aim.value, s.stats.range).filter(inBoard).map(cellOf);
      o.targets = fireTargets(aim.value).map((t) => ({ cell: t.ship.cell, label: `-${t.damage}${t.enfilade ? ' ×1,5' : ''}` }));
      return o;
    }
    if (aim.value === 'board') { o.targets = boardTargets().map((t) => ({ cell: t.cell, label: `abordar (-${s.stats.boardingDmg})` })); return o; }
    o.reach = reach.value;
    const pl = plan.value;
    if (pl) { o.path = pl.path; o.pathEnd = { cell: pl.cell, cost: pl.cost, heading: pl.heading }; }
    return o;
  });

  // ---------- vista ----------
  const attachView = (v: BoardView | null): void => {
    view = v;
    if (v) v.speed = speed.value;
    if (v && game.value) { v.buildMap(G()); v.setOverlays(overlays.value); }
  };
  watch(overlays, (o) => view?.setOverlays(o));
  watch(speed, (s) => { if (view) view.speed = s; });

  // ---------- registro de eventos ----------
  const shipName = (g: GameState, id: number): string => { const s = g.ships[id]; return `${SHIPS[s.cls].name} ${COLOR_NAME(s.owner)}`; };
  const describe = (g: GameState, e: GameEvent): string | null => {
    switch (e.type) {
      case 'fired': return `${shipName(g, e.ship)} dispara a ${shipName(g, e.target)}: -${e.damage} PV${e.enfilade ? ' (enfilada)' : ''}`;
      case 'boarded': return `${shipName(g, e.ship)} aborda a ${shipName(g, e.target)} (-${e.damageDealt} / -${e.damageTaken})${e.looted ? `, saquea ${e.looted}` : ''}`;
      case 'sunk': return `¡${shipName(g, e.ship)} se hunde!`;
      case 'baseCannon': return `Los cañones de base castigan a ${shipName(g, e.ship)}: -${e.damage} PV`;
      case 'explored': return `${shipName(g, e.ship)} explora una isla: ${e.chest.length} lingotes`;
      case 'loaded': return `${shipName(g, e.ship)} carga ${e.ingots.map((i) => INGOT_NAME[i]).join(', ')}`;
      case 'unloaded': return `${shipName(g, e.ship)} descarga ${sumIngots(e.ingots)} en su base`;
      case 'pickedBarrel': return `${shipName(g, e.ship)} recoge un barril (${e.ingots.length})`;
      case 'barrel': return `Un barril con ${e.ingots.length} lingote${e.ingots.length > 1 ? 's' : ''} queda flotando`;
      case 'repaired': return `${shipName(g, e.ship)} repara: ${e.hp} PV`;
      case 'deployed': return g.phase === 'play' ? `${shipName(g, e.ship)} sale de la reserva` : null;
      case 'wind': return `Cambia el viento: sopla hacia el ${DIR_NAMES[e.wind]}`;
      case 'refill': return `Ronda ${g.round}: se regeneran los tesoros de ${e.islands.length} islas`;
      case 'over': return e.winner === 'draw' ? 'Fin de la partida: empate' : `Fin de la partida: gana el ${PLAYER_NAME(e.winner)}`;
      default: return null;
    }
  };

  // ---------- aplicar acciones ----------
  /** Aplica una accion al motor y anima sus eventos. Devuelve false si la regla la rechaza. */
  const perform = async (p: PlayerId, a: Action): Promise<boolean> => {
    if (mode.value === 'online') return performOnline(a);
    const g = G();
    const move = a.type === 'move' && g.activation ? { ship: g.activation.ship, steps: a.steps } : undefined;
    const before = { current: g.current, round: g.round, activation: g.activation };
    let ev: GameEvent[];
    try { ev = act(g, p, a); } catch (err) {
      if (err instanceof RuleError) { warn(err.message.charAt(0).toUpperCase() + err.message.slice(1)); return false; }
      throw err;
    }
    await present(g, ev, move, before, a);
    return true;
  };
  /** Anima el resultado de una accion (local o recibida del servidor) ya aplicado en `g`. */
  const present = async (g: GameState, ev: GameEvent[], move: { ship: number; steps: readonly MoveStep[] } | undefined,
    before: { current: PlayerId; round: number; activation: GameState['activation'] }, a: Action | null): Promise<void> => {
    for (const e of ev) { const t = describe(g, e); if (t) say(t, 'ship' in e ? g.ships[e.ship].owner : null); }
    if (before.round !== g.round && g.phase === 'play') say(`— Ronda ${g.round}: abre el ${PLAYER_NAME(g.current)} —`);
    busy.value = true;
    try { if (view) await view.play(g, ev, move); } finally { busy.value = false; }
    bump();
    if ((before.activation && !g.activation) || before.current !== g.current || before.round !== g.round || a?.type === 'pass') {
      turnSeq.value++;
      aim.value = null;
      if (g.phase === 'play' && selected.value !== null) { const s = g.ships[selected.value]; if (s.sunk || s.owner !== g.current || s.activatedRound === g.round) selected.value = null; }
    }
    if (g.phase === 'over') finishGame();
  };

  // ---------- partida online: el servidor aplica y todos animan lo que llega, en orden ----------
  let queue: Promise<void> = Promise.resolve();
  let lastSeq = 0;
  let turnDeadline = 0;
  const seqWaiters: { seq: number; done: () => void }[] = [];
  const reachSeq = (seq: number): void => {
    lastSeq = Math.max(lastSeq, seq);
    for (let i = seqWaiters.length - 1; i >= 0; i--) if (seqWaiters[i].seq <= lastSeq) { seqWaiters[i].done(); seqWaiters.splice(i, 1); }
  };
  const setDeadline = (ms: number | null): void => { turnDeadline = ms === null ? 0 : Date.now() + ms; };
  const performOnline = async (a: Action): Promise<boolean> => {
    if (!net) return false;
    const r = await net.request<{ seq: number }>('game:action', { action: a });
    if (!r.ok) { warn(r.error.charAt(0).toUpperCase() + r.error.slice(1)); return false; }
    if (r.seq > lastSeq) await new Promise<void>((done) => seqWaiters.push({ seq: r.seq, done }));
    return true;
  };
  const onUpdate = (u: GameUpdate): void => {
    queue = queue.then(async () => {
      const prev = game.value;
      if (!prev || u.seq <= lastSeq) return;
      const before = { current: prev.current, round: prev.round, activation: prev.activation };
      const move = u.action?.type === 'move' && prev.activation ? { ship: prev.activation.ship, steps: u.action.steps } : undefined;
      const next = markRaw(u.state);
      game.value = next;
      setDeadline(u.msLeft);
      await present(next, u.events, move, before, u.action);
      reachSeq(u.seq);
    }).catch((e) => console.error(e));
  };
  /** Adopta el estado completo de la sala (al empezar, al desplegar o tras reconectar). */
  const adopt = (i: RoomInfo): void => {
    if (!i.state) return;
    const g = markRaw(i.state);
    game.value = g; reachSeq(i.seq); lastSeq = i.seq;
    view?.buildMap(g);
    bump();
  };
  const onRoomState = (i: RoomInfo): void => {
    room.value = i; onlineSeat.value = i.seat; roomCode.value = i.code;
    if (i.myFleet) purchases.value[i.seat] = [...i.myFleet];
    if (i.fleets) purchases.value = [[...i.fleets[0]], [...i.fleets[1]]];
    switch (i.phase) {
      case 'waiting': screen.value = 'lobby'; break;
      case 'shop':
        if (screen.value !== 'shop') { screen.value = 'shop'; shopPlayer.value = i.seat; }
        waitingRival.value = i.shopDone[i.seat]; setDeadline(i.msLeft);
        break;
      case 'deploy':
        if (screen.value !== 'deploy') { adopt(i); beginDeployFor(i.seat); screen.value = 'deploy'; }
        waitingRival.value = i.deployDone[i.seat];
        deployTime.value = Math.ceil((i.msLeft ?? 0) / 1000);
        break;
      case 'play':
        queue = queue.then(() => {
          if (screen.value === 'play' && i.seq <= lastSeq) return;
          const first = screen.value !== 'play';
          clearInterval(deployTimer); waitingRival.value = false;
          adopt(i); setDeadline(i.msLeft);
          screen.value = 'play';
          if (first) { say(`— Ronda ${G().round}: abre el ${PLAYER_NAME(G().current)} —`); say(`Viento hacia el ${DIR_NAMES[G().wind]}: a favor +1 PA, en contra -1 PA`); }
          turnSeq.value++;
        });
        break;
      case 'over':
        if (!i.state) { warn(i.abandonedBy === i.seat ? 'Has abandonado la partida' : 'El rival ha abandonado la partida'); leaveOnline(); return; }
        queue = queue.then(() => { if (screen.value !== 'over') { if (i.seq > lastSeq) adopt(i); finishGame(); } bump(); });
        break;
    }
  };
  const connectNet = (url: string): Net => {
    net?.close();
    const n = new Net(url, {
      state: onRoomState, update: onUpdate,
      connection: (up) => {
        connected.value = up;
        const s = loadSession();
        if (up && s && roomCode.value === s.code) void n.request<Joined>('room:resume', { code: s.code, token: s.token });
      },
    });
    net = n; return n;
  };
  const enterOnline = async (how: 'create' | 'join' | 'resume', code = ''): Promise<void> => {
    const url = how === 'resume' && savedSession.value ? savedSession.value.url : serverUrl.value;
    newMatchState(); mode.value = 'online';
    const n = connectNet(url);
    if (!(await n.ready())) { warn('No se puede conectar con el servidor'); leaveOnline(); return; }
    const s = savedSession.value;
    const r = how === 'create' ? await n.request<Joined>('room:create')
      : how === 'join' ? await n.request<Joined>('room:join', { code })
        : await n.request<Joined>('room:resume', { code: s?.code, token: s?.token });
    if (!r.ok) { warn(r.error.charAt(0).toUpperCase() + r.error.slice(1)); if (how === 'resume') { clearSession(); savedSession.value = null; } leaveOnline(); return; }
    roomCode.value = r.code; onlineSeat.value = r.seat;
    saveSession({ url, code: r.code, token: r.token }); savedSession.value = loadSession();
  };
  const leaveOnline = (): void => {
    if (net) { const n = net; void n.request('room:leave').finally(() => n.close()); net = null; }
    clearSession(); savedSession.value = null; room.value = null; roomCode.value = ''; waitingRival.value = false;
    clearInterval(turnTimer); clearInterval(deployTimer); game.value = null; mode.value = 'bot'; screen.value = 'menu';
  };
  const resign = async (): Promise<void> => { if (net) await net.request('room:resign'); };
  // reloj de la barra superior en partidas online (el plazo real lo controla el servidor)
  window.setInterval(() => { if (mode.value === 'online' && turnDeadline) timeLeft.value = Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)); }, 250);

  const ensureActive = async (): Promise<boolean> => {
    const g = G(); const s = actor.value;
    if (!s) return false;
    if (g.activation) return true;
    return perform(g.current, { type: 'activate', ship: s.id });
  };
  const run = async (a: Action, activate = true): Promise<boolean> => {
    if (!myTurn.value) return false;
    if (activate && !(await ensureActive())) return false;
    return perform(G().current, a);
  };

  // ---------- acciones del jugador ----------
  const closePopup = (): void => { chestOpen.value = null; };
  const turn = async (k: 'P' | 'S'): Promise<void> => { closePopup(); aim.value = null; await run({ type: 'move', steps: [k] }); };
  const startAim = (a: Exclude<Aim, null>): void => { closePopup(); aim.value = aim.value === a ? null : a; };
  const explore = async (): Promise<void> => {
    closePopup(); aim.value = null;
    const s = actor.value; if (!s) return;
    if (await run({ type: 'explore' })) { const isl = islandAtShallow(G(), s.cell); if (isl && isl.chest.length) chestOpen.value = isl.id; }
  };
  const toggleChest = (): void => {
    const s = actor.value; const isl = s ? islandAtShallow(G(), s.cell) : null;
    chestOpen.value = chestOpen.value === null && isl ? isl.id : null; aim.value = null;
  };
  const loadIngot = async (ingot: Ingot): Promise<void> => {
    const s = actor.value; if (!s) return;
    if (s.hold.length >= s.stats.hold) { warn('La bodega está llena'); return; }
    await run({ type: 'load', ingots: [ingot] });
    const isl = chestOpen.value !== null ? G().map.islands[chestOpen.value] : null;
    if (!isl || isl.chest.length === 0) closePopup();
  };
  const repair = async (): Promise<void> => { closePopup(); aim.value = null; await run({ type: 'repair' }); };
  const endActivation = async (): Promise<void> => { closePopup(); aim.value = null; if (G().activation) await perform(G().current, { type: 'endActivation' }); };
  const pass = async (): Promise<void> => { closePopup(); aim.value = null; if (myTurn.value) await perform(G().current, { type: 'pass' }); };
  const startReserve = (i = 0): void => { closePopup(); reservePick.value = i; aim.value = 'reserve'; };

  const defaultHeading = (g: GameState, cell: number): number => {
    let best = 0, bd = 1e9;
    for (let h = 0; h < 6; h++) { const n = NEIGHBOR[cell * 6 + h]; if (n < 0) continue; const d = cellDistance(n, BOARD_MIDDLE); if (d < bd) { bd = d; best = h; } }
    return best;
  };

  const clickCell = async (cell: number | null, button: number): Promise<void> => {
    if (button === 2) { aim.value = null; if (screen.value === 'deploy') deploySel.value = null; return; }
    if (cell === null) return;
    if (screen.value === 'deploy') { deployClick(cell); return; }
    const g = game.value; if (!g || g.phase !== 'play' || busy.value) return;
    const ship = shipAt(g, cell);
    if (aim.value === 'port' || aim.value === 'starboard') {
      const side = aim.value;
      if (ship && fireTargets(side).some((t) => t.ship.id === ship.id)) { aim.value = null; await run({ type: 'fire', side, target: ship.id }); } else aim.value = null;
      return;
    }
    if (aim.value === 'board') {
      if (ship && boardTargets().some((t) => t.id === ship.id)) { aim.value = null; await run({ type: 'board', target: ship.id }); } else aim.value = null;
      return;
    }
    if (aim.value === 'reserve') {
      const p = g.current;
      if (freeBaseCells(g, p).includes(cell)) {
        aim.value = null;
        const slot = g.players[p].slots.findIndex((x) => x === null);
        await perform(p, { type: 'deployReserve', slot, reserveIndex: reservePick.value, captain: null, cell, heading: defaultHeading(g, cell) });
      } else aim.value = null;
      return;
    }
    if (ship) {
      if (g.activation && ship.owner === g.current && ship.id !== g.activation.ship && isHuman(g.current)) {
        warn(`Termina antes el turno del ${SHIPS[g.ships[g.activation.ship].cls].name}`); return;
      }
      selected.value = ship.id; closePopup();
      return;
    }
    const islId = g.map.islandOf[cell];
    if (g.map.terrain[cell] === 'land' && islId >= 0) {
      const s = actor.value;
      if (s && islandAtShallow(g, s.cell)?.id === islId && g.map.islands[islId].explored) chestOpen.value = chestOpen.value === islId ? null : islId;
      return;
    }
    const pl = myTurn.value ? planTo(cell) : null;
    if (pl) { closePopup(); await run({ type: 'move', steps: pl.steps }); }
  };

  // el popup del cofre se cierra si el barco ya no esta junto a esa isla
  watch([rev, actor], () => {
    if (chestOpen.value === null) return;
    const s = actor.value; const isl = game.value?.map.islands[chestOpen.value];
    if (!s || !isl || islandAtShallow(G(), s.cell)?.id !== isl.id || isl.chest.length === 0) chestOpen.value = null;
  });

  // ---------- cronometro de 20 s por activacion ----------
  const restartTurnTimer = (): void => {
    clearInterval(turnTimer);
    if (mode.value === 'online') return;
    timeLeft.value = ACTIVATION_SECONDS;
    if (!useTimer.value || !humanTurn.value) return;
    turnTimer = window.setInterval(() => {
      if (busy.value || !humanTurn.value) return;
      timeLeft.value = Math.max(0, timeLeft.value - 1);
      if (timeLeft.value === 0) { clearInterval(turnTimer); void timeout(); }
    }, 1000);
  };
  /** Se acaba el tiempo: termina la activacion en curso; si no habia, el primer barco sin activar pasa su turno. */
  const timeout = async (): Promise<void> => {
    const g = G(); const p = g.current; aim.value = null; closePopup();
    warn('Se acabó el tiempo del turno');
    if (g.activation) { await perform(p, { type: 'endActivation' }); return; }
    const s = (selected.value !== null && actor.value) || shipsOf(g, p).find((x) => x.activatedRound !== g.round);
    if (s) { await perform(p, { type: 'activate', ship: s.id }); await perform(p, { type: 'endActivation' }); } else await perform(p, { type: 'pass' });
  };
  watch(turnSeq, () => { restartTurnTimer(); void runBot(); });

  // ---------- bot ----------
  let botRunning = false;
  /** El bot decide sobre una copia del estado (grabando sus acciones) y despues se reproducen, animadas, sobre el real. */
  const runBot = async (): Promise<void> => {
    if (botRunning || !bot) return;
    botRunning = true;
    try {
      while (game.value && screen.value === 'play' && game.value.phase === 'play' && !isHuman(game.value.current)) {
        const g = G(); const p = g.current; const b = bot;
        botThinking.value = true;
        await wait(350 / speed.value);
        const copy = structuredClone(g) as GameState;
        const actions: Action[] = [];
        b.exec = (cg, a) => { act(cg, p, a); actions.push(a); };
        b.playTurn(copy);
        botThinking.value = false;
        if (actions.length === 0) break;
        for (const a of actions) { if (!(await perform(p, a))) return; if (a.type !== 'activate') await wait(180 / speed.value); }
      }
    } finally { botRunning = false; botThinking.value = false; }
  };

  // ---------- flujo de pantallas ----------
  const newMatchState = (): void => {
    clearInterval(turnTimer); clearInterval(deployTimer);
    purchases.value = [[], []]; shopPlayer.value = 0; game.value = null; log.value = [];
    selected.value = null; aim.value = null; chestOpen.value = null; waitingRival.value = false; lastSeq = 0; turnDeadline = 0;
  };
  const newMatch = (): void => {
    if (mode.value === 'online') { leaveOnline(); return; }
    newMatchState();
    screen.value = 'shop';
  };
  const buy = (cls: ShipClass): void => {
    const p = shopPlayer.value; const list = purchases.value[p];
    if (list.length >= MAX_SHIPS_PER_MATCH) { warn(`Máximo ${MAX_SHIPS_PER_MATCH} barcos por partida`); return; }
    if (spent(p) + SHIPS[cls].cost > STARTING_GOLD) { warn('No te llega el oro'); return; }
    list.push(cls);
  };
  const unbuy = (i: number): void => { purchases.value[shopPlayer.value].splice(i, 1); };
  const confirmShop = (): void => {
    const p = shopPlayer.value;
    if (purchases.value[p].length < MIN_SHIPS_TO_PLAY) { warn(`Hacen falta al menos ${MIN_SHIPS_TO_PLAY} barcos`); return; }
    if (mode.value === 'online') {
      void net?.request('shop:submit', { ships: purchases.value[p] }).then((r) => { if (r.ok) waitingRival.value = true; else warn(r.error); });
      return;
    }
    if (mode.value === 'hotseat' && p === 0) { shopPlayer.value = 1; return; }
    if (mode.value === 'bot') purchases.value[1] = [...BOT_FLEETS[Math.floor(Math.random() * BOT_FLEETS.length)]];
    startDeploy();
  };

  const startDeploy = (): void => {
    const seed = (Math.random() * 2 ** 31) | 0;
    const setup = (l: ShipClass[]) => ({ active: l.slice(0, 3), reserve: l.slice(3), captains: [] });
    const g = markRaw(createGame(seed, [setup(purchases.value[0]), setup(purchases.value[1])]));
    game.value = g;
    bot = mode.value === 'bot' ? new Bot(1, STYLES[botStyle.value], seed ^ 0x5bd1e995) : null;
    if (bot) bot.deploy(g);
    beginDeployFor(0);
    screen.value = 'deploy';
    if (view) view.buildMap(g);
    bump();
  };
  const beginDeployFor = (p: PlayerId): void => {
    deployPlayer.value = p; deployPlaced.value = []; deployPick.value = 0; deploySel.value = null; deployTime.value = PRE_GAME_SECONDS;
    clearInterval(deployTimer);
    deployTimer = window.setInterval(() => {
      deployTime.value = Math.max(0, deployTime.value - 1);
      if (deployTime.value === 0) { clearInterval(deployTimer); if (!waitingRival.value) { autoDeploy(); confirmDeploy(); } }
    }, 1000);
  };
  const nextUnplaced = (): number | null => {
    const fleet = G().players[deployPlayer.value].fleet;
    const i = fleet.findIndex((_, k) => !deployPlaced.value.some((x) => x.fleetIndex === k));
    return deployPlaced.value.length >= 3 || i < 0 ? null : i;
  };
  const deployClick = (cell: number): void => {
    const g = G(); const p = deployPlayer.value;
    const idx = deployPlaced.value.findIndex((x) => x.cell === cell);
    if (idx >= 0) { deploySel.value = deploySel.value === idx ? null : idx; return; }
    if (!isOwnBaseShallow(g, p, cell) || shipAt(g, cell)) return;
    if (deploySel.value !== null) { deployPlaced.value[deploySel.value].cell = cell; bump(); return; }
    if (deployPlaced.value.length >= 3) { warn('Ya has colocado 3 barcos: quita uno para cambiarlo'); return; }
    if (deployPick.value === null) { warn('Elige primero un barco de tu flota'); return; }
    deployPlaced.value.push({ fleetIndex: deployPick.value, cell, heading: defaultHeading(g, cell) });
    deployPick.value = nextUnplaced();
    bump();
  };
  const pickDeployShip = (i: number): void => {
    const k = deployPlaced.value.findIndex((x) => x.fleetIndex === i);
    if (k >= 0) { deploySel.value = deploySel.value === k ? null : k; deployPick.value = null; } else { deployPick.value = i; deploySel.value = null; }
  };
  const rotateDeploy = (d: number): void => { const k = deploySel.value; if (k === null) return; const x = deployPlaced.value[k]; x.heading = (x.heading + d + 6) % 6; bump(); };
  const removeDeploy = (): void => { const k = deploySel.value; if (k === null) return; deployPlaced.value.splice(k, 1); deploySel.value = null; deployPick.value = nextUnplaced(); bump(); };
  const autoDeploy = (): void => {
    const g = G(); const p = deployPlayer.value;
    while (deployPlaced.value.length < 3) {
      const i = nextUnplaced(); const cell = neighborCells(g.map.bases[p]).find((c) => !shipAt(g, c) && !deployPlaced.value.some((x) => x.cell === c));
      if (i === null || cell === undefined) break;
      deployPlaced.value.push({ fleetIndex: i, cell, heading: defaultHeading(g, cell) });
    }
    bump();
  };
  const confirmDeploy = (): void => {
    const g = G(); const p = deployPlayer.value;
    if (deployPlaced.value.length !== 3) { warn('Coloca 3 barcos en las aguas someras de tu base'); return; }
    if (mode.value === 'online') {
      const placements = deployPlaced.value.map((x) => ({ ...x }));
      void net?.request('deploy:submit', { placements }).then((r) => { if (r.ok) { waitingRival.value = true; deploySel.value = null; } else warn(r.error); });
      return;
    }
    try { deployFleet(g, p, deployPlaced.value.map((x) => ({ ...x, captain: null }))); } catch (err) { if (err instanceof RuleError) { warn(err.message); return; } throw err; }
    clearInterval(deployTimer);
    deploySel.value = null;
    if (mode.value === 'hotseat' && p === 0) { beginDeployFor(1); bump(); view?.sync(g); return; }
    screen.value = 'play';
    say('— Ronda 1: abre el Jugador 1 —');
    say(`Viento hacia el ${DIR_NAMES[g.wind]}: navegar a favor da +1 PA y contra él -1 PA`);
    view?.sync(g); bump(); turnSeq.value++;
  };

  const results = computed(() => {
    rev.value; const g = game.value; if (!g || g.phase !== 'over') return null;
    return ([0, 1] as PlayerId[]).map((p) => {
      const deposited = sumIngots(g.players[p].deposited);
      const onBoard = shipsOf(g, p).reduce((s, x) => s + sumIngots(x.hold), 0);
      const known = purchases.value[p].length > 0; // online, la compra rival llega al terminar
      const gold0 = STARTING_GOLD - spent(p);
      const after = settle(g, p, { ships: purchases.value[p], captains: [] }, gold0);
      return { p, score: scoreOf(g, p), deposited, onBoard, lost: g.players[p].lost.map((c) => SHIPS[c].name), gold0, gold: after.gold, known, shipsLeft: after.inventory.ships.length, winner: g.winner === p };
    });
  });
  const finishGame = (): void => { clearInterval(turnTimer); aim.value = null; closePopup(); screen.value = 'over'; };

  return {
    screen, mode, botStyle, useTimer, fast, speed, scale, camRev, purchases, shopPlayer, spent, game, rev, busy, botThinking, humans, isHuman,
    selected, hover, aim, reservePick, chestOpen, log, toast, timeLeft, deployPlayer, deployPlaced, deployPick, deploySel, deployTime,
    viewer, humanTurn, myTurn, actor, paInfo, plan, can, overlays, results, chestSize,
    chestScreen: (island: number): { x: number; y: number } | null => view?.chestScreen(island) ?? null,
    attachView, clickCell, turn, startAim, explore, toggleChest, loadIngot, repair, endActivation, pass, startReserve, closePopup,
    newMatch, buy, unbuy, confirmShop, pickDeployShip, rotateDeploy, removeDeploy, autoDeploy, confirmDeploy, warn,
    serverUrl, onlineSeat, roomCode, room, connected, waitingRival, savedSession, online, enterOnline, leaveOnline, resign,
    backToMenu: (): void => { if (mode.value === 'online') { leaveOnline(); return; } clearInterval(turnTimer); clearInterval(deployTimer); game.value = null; screen.value = 'menu'; },
  };
});
