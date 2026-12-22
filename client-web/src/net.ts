// Conexion con el servidor online (Socket.io, solo WebSocket). El servidor decide las reglas; aqui solo se envian
// peticiones y se reciben estados.
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientEvent, GameUpdate, RoomInfo } from '@protocol';

/** En desarrollo, el servidor local (solo este ordenador); en produccion, el mismo sitio que sirve el cliente. */
export const SERVER_URL: string = import.meta.env.VITE_SERVER_URL ?? (import.meta.env.DEV ? 'http://127.0.0.1:8787' : window.location.origin);

export interface OnlineSession { url: string; code: string; token: string }
const KEY = 'piratas-online';
export const loadSession = (): OnlineSession | null => {
  try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as OnlineSession | null; return s && typeof s.code === 'string' && typeof s.token === 'string' ? s : null; } catch { return null; }
};
export const saveSession = (s: OnlineSession): void => sessionStorage.setItem(KEY, JSON.stringify(s));
export const clearSession = (): void => sessionStorage.removeItem(KEY);

export interface NetHandlers {
  state(i: RoomInfo): void;
  update(u: GameUpdate): void;
  connection(up: boolean): void;
}
export class Net {
  readonly url: string;
  private socket: Socket;
  constructor(url: string, h: NetHandlers) {
    this.url = url;
    this.socket = io(url, { transports: ['websocket'], reconnectionDelayMax: 4000, timeout: 8000 });
    this.socket.on('room:state', (i: RoomInfo) => h.state(i));
    this.socket.on('game:update', (u: GameUpdate) => h.update(u));
    this.socket.on('connect', () => h.connection(true));
    this.socket.on('disconnect', () => h.connection(false));
    this.socket.on('connect_error', () => h.connection(false));
  }
  get connected(): boolean { return this.socket.connected; }
  /** Espera a estar conectado (o falla tras unos segundos). */
  ready(ms = 8000): Promise<boolean> {
    if (this.socket.connected) return Promise.resolve(true);
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.socket.off('connect', ok); resolve(false); }, ms);
      const ok = (): void => { clearTimeout(t); resolve(true); };
      this.socket.once('connect', ok);
    });
  }
  async request<T extends object = object>(ev: ClientEvent, payload: object = {}): Promise<Ack<T>> {
    try { return await this.socket.timeout(8000).emitWithAck(ev, payload); } catch { return { ok: false, error: 'el servidor no responde' }; }
  }
  close(): void { this.socket.removeAllListeners(); this.socket.close(); }
}
