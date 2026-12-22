// Mensajes entre cliente y servidor (Socket.io). El cliente importa solo estos tipos.
import type { Action, GameEvent, GameState, PlayerId, ShipClass } from '../../shared-engine/src/index.ts';

export type RoomPhase = 'waiting' | 'shop' | 'deploy' | 'play' | 'over';

/** Estado de la sala visto por un jugador. `state` va sin la semilla del azar y, en el despliegue, sin la flota rival. */
export interface RoomInfo {
  code: string;
  seat: PlayerId;
  phase: RoomPhase;
  rivalConnected: boolean;
  shopDone: [boolean, boolean];
  deployDone: [boolean, boolean];
  /** Milisegundos que quedan del plazo en curso (compra, despliegue o turno). */
  msLeft: number | null;
  seq: number;
  state: GameState | null;
  myFleet: ShipClass[] | null;
  /** Compras de los dos jugadores, solo al terminar (para el cobro). */
  fleets: [ShipClass[], ShipClass[]] | null;
  /** Jugador que abandono antes de empezar la partida, si fue asi. */
  abandonedBy: PlayerId | null;
}

/** Resultado de una accion aplicada (de un jugador o del cronometro). `action` es null si alguien se rinde. */
export interface GameUpdate {
  seq: number;
  seat: PlayerId;
  action: Action | null;
  events: GameEvent[];
  state: GameState;
  msLeft: number | null;
}

export type Ack<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };
export interface Joined { code: string; token: string; seat: PlayerId }

/** Eventos que envia el cliente; todos responden con un Ack. */
export const CLIENT_EVENTS = ['room:create', 'room:join', 'room:resume', 'room:leave', 'room:resign', 'shop:submit', 'deploy:submit', 'game:action'] as const;
export type ClientEvent = (typeof CLIENT_EVENTS)[number];
