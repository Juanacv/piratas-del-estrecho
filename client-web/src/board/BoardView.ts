// Vista 3D del tablero: dibuja el estado del motor, los resaltados de la interfaz y anima los eventos de cada accion.
// No conoce las reglas: recibe el estado (GameState) y listas de celdas ya calculadas por el store.
import * as THREE from 'three';
import gsap from 'gsap';
import {
  BASE_CANNON_RANGE, CELLS, cellDistance, type GameEvent, type GameState, type Ingot, type MoveStep, NEIGHBOR, type PlayerId,
  type ShipClass, modelVariant,
} from '@engine';
import { BOARD_CENTER, cellX, cellZ, headingToRot, hexCorners, pointToCell, R } from './geometry.ts';
import { makeBarrel, makeBase, makeChest, makePalm, makeShip, makeTable, mat, teamColor } from './models.ts';

export const STAGE_W = 1600, STAGE_H = 900;

export interface Ghost { cls: ShipClass; owner: PlayerId; cell: number; heading: number; selected: boolean }
export interface Overlays {
  hover: number | null;
  reach: number[];
  path: number[];
  pathEnd: { cell: number; cost: number; heading: number } | null;
  arc: number[];
  targets: { cell: number; label: string }[];
  zone: number[];
  selected: number | null;
  ghosts: Ghost[];
}
export const NO_OVERLAYS: Overlays = { hover: null, reach: [], path: [], pathEnd: null, arc: [], targets: [], zone: [], selected: null, ghosts: [] };

interface ShipRec { id: number; cls: ShipClass; owner: PlayerId; damaged: boolean; root: THREE.Group; body: THREE.Group; tag: HTMLElement; phase: number }
interface IslandDeco { palm: THREE.Group; chest: THREE.Group; tag: HTMLElement; at: THREE.Vector3 }

const INGOT_CLASS: Record<Ingot, string> = { 50: 'plata', 100: 'oro', 150: 'platino' };
const wait = (s: number): Promise<void> => new Promise((r) => setTimeout(r, s * 1000));
const tl = (): gsap.core.Timeline => gsap.timeline();
const done = (t: gsap.core.Timeline | gsap.core.Tween): Promise<void> => new Promise((r) => { t.eventCallback('onComplete', () => r()); });

const hexShape = (r: number): THREE.ShapeGeometry => {
  const s = new THREE.Shape(hexCorners(r).map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g;
};

export class BoardView {
  readonly el: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private labels: HTMLElement;
  private mapGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private barrelGroup = new THREE.Group();
  private ships = new Map<number, ShipRec>();
  private islands: IslandDeco[] = [];
  private barrels = new Map<number, { obj: THREE.Group; tag: HTMLElement }>();
  private badges: { el: HTMLElement; at: THREE.Vector3 }[] = [];
  private fillGeo = hexShape(R * 0.9);
  private ringGeo: THREE.BufferGeometry;
  private zoom = 1;
  /** Desplazamiento de la vista respecto al centro del tablero (arrastrar con el raton o flechas del teclado). */
  private pan = { x: 0, z: 0 };
  private drag: { id: number; x: number; y: number; ground: THREE.Vector3 | null; moved: boolean; button: number } | null = null;
  private keys = new Set<string>();
  private lastFrame = 0;
  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key.startsWith('Arrow')) { e.preventDefault(); this.keys.add(e.key); }
    if (e.key === 'Home') this.resetView();
  };
  private onKeyUp = (e: KeyboardEvent): void => { this.keys.delete(e.key); };
  private onBlur = (): void => { this.keys.clear(); };
  /** Se llama cuando la camara se mueve (para recolocar elementos HTML anclados al tablero). */
  onCamera: () => void = () => {};
  private bases: THREE.Group[] = [];
  onHover: (cell: number | null) => void = () => {};
  onClick: (cell: number | null, button: number) => void = () => {};
  /** Velocidad de las animaciones (1 normal). */
  speed = 1;

  constructor(el: HTMLElement) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(STAGE_W, STAGE_H, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'board-canvas';
    el.appendChild(this.renderer.domElement);
    this.labels = document.createElement('div'); this.labels.className = 'board-labels'; el.appendChild(this.labels);

    this.scene.background = new THREE.Color('#1e0f06');
    this.scene.fog = new THREE.Fog('#1e0f06', 70, 125);
    this.camera = new THREE.PerspectiveCamera(30, STAGE_W / STAGE_H, 0.5, 200);
    this.placeCamera();
    this.scene.add(new THREE.HemisphereLight('#ffe9c8', '#3a2412', 1.3));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.2);
    sun.position.set(BOARD_CENTER.x - 12, 30, BOARD_CENTER.z - 18);
    sun.target.position.set(BOARD_CENTER.x, 0, BOARD_CENTER.z);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
    this.scene.add(sun, sun.target);
    const ring = hexCorners(R * 0.93).map(([x, z]) => new THREE.Vector3(x, 0, z)); ring.push(ring[0]);
    this.ringGeo = new THREE.BufferGeometry().setFromPoints(ring);
    this.scene.add(this.mapGroup, this.overlayGroup, this.ghostGroup, this.barrelGroup);

    const cvs = this.renderer.domElement;
    // Clic = soltar sin haber movido el raton; si se arrastra (boton izquierdo o central), se desplaza el mapa.
    cvs.addEventListener('pointerdown', (e) => {
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ground: this.groundAt(e), moved: false, button: e.button };
      if (e.button === 1) e.preventDefault();
    });
    cvs.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (d && d.id === e.pointerId && d.button !== 2) {
        if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) { d.moved = true; cvs.setPointerCapture(e.pointerId); cvs.classList.add('dragging'); this.onHover(null); }
        if (d.moved) {
          const now = this.groundAt(e);
          if (d.ground && now) { this.pan.x += d.ground.x - now.x; this.pan.z += d.ground.z - now.z; this.placeCamera(); }
          return;
        }
      }
      this.onHover(this.cellAtEvent(e));
    });
    const release = (e: PointerEvent, click: boolean): void => {
      const d = this.drag; if (!d || d.id !== e.pointerId) return;
      this.drag = null; cvs.classList.remove('dragging');
      if (cvs.hasPointerCapture(e.pointerId)) cvs.releasePointerCapture(e.pointerId);
      if (click && !d.moved) this.onClick(this.cellAtEvent(e), d.button);
    };
    cvs.addEventListener('pointerup', (e) => release(e, true));
    cvs.addEventListener('pointercancel', (e) => release(e, false));
    cvs.addEventListener('pointerleave', () => { if (!this.drag) this.onHover(null); });
    cvs.addEventListener('contextmenu', (e) => e.preventDefault());
    // La rueda acerca o aleja manteniendo fijo el punto que hay bajo el cursor
    cvs.addEventListener('wheel', (e) => {
      e.preventDefault();
      const before = this.groundAt(e);
      this.zoom = Math.min(1.15, Math.max(0.4, this.zoom * (e.deltaY > 0 ? 1.08 : 0.93)));
      this.placeCamera();
      const after = this.groundAt(e);
      if (before && after) { this.pan.x += before.x - after.x; this.pan.z += before.z - after.z; this.placeCamera(); }
    }, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  /** Nitidez: el lienzo mide 1600x900 en CSS y el escenario se escala; se renderiza a la resolucion real. */
  setScale(s: number): void { this.renderer.setPixelRatio(Math.min(2.5, s * window.devicePixelRatio)); this.renderer.setSize(STAGE_W, STAGE_H, false); }

  private placeCamera(): void {
    // el centro de la vista no puede salir del tablero
    const lim = { x: BOARD_CENTER.x + 2, z: BOARD_CENTER.z + 2 };
    this.pan.x = Math.max(-lim.x, Math.min(lim.x, this.pan.x)); this.pan.z = Math.max(-lim.z, Math.min(lim.z, this.pan.z));
    const d = 54 * this.zoom; const cx = BOARD_CENTER.x + this.pan.x, cz = BOARD_CENTER.z + this.pan.z;
    this.camera.position.set(cx, d * 0.9, cz + d * 0.44);
    this.camera.lookAt(cx, 0, cz + 0.4);
    this.camera.setViewOffset(STAGE_W, STAGE_H, 0, -24, STAGE_W, STAGE_H); // baja el tablero bajo la barra superior
    this.camera.updateMatrixWorld();
    this.onCamera();
  }
  /** Vuelve a la vista inicial (tecla Inicio). */
  resetView(): void { this.pan = { x: 0, z: 0 }; this.zoom = 1; this.placeCamera(); }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown); window.removeEventListener('keyup', this.onKeyUp); window.removeEventListener('blur', this.onBlur);
    this.renderer.setAnimationLoop(null); this.renderer.dispose(); this.el.innerHTML = '';
  }

  // ---------- coordenadas ----------
  private cellAtEvent(e: PointerEvent | MouseEvent): number | null {
    const p = this.groundAt(e);
    return p ? pointToCell(p.x, p.z) : null;
  }
  /** Punto del plano del mar (y = 0) bajo el cursor. */
  private groundAt(e: PointerEvent | MouseEvent): THREE.Vector3 | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null;
  }
  /** Posicion en el escenario (px de 1600x900) de un punto del mundo. */
  project(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * STAGE_W, y: ((1 - p.y) / 2) * STAGE_H };
  }
  cellPoint(cell: number, y = 0): THREE.Vector3 { return new THREE.Vector3(cellX(cell), y, cellZ(cell)); }
  projectCell(cell: number, y = 0): { x: number; y: number } { return this.project(this.cellPoint(cell, y)); }

  // ---------- mapa ----------
  buildMap(g: GameState): void {
    this.mapGroup.clear(); this.islands.forEach((i) => i.tag.remove()); this.islands = []; this.bases = [];
    for (const s of this.ships.values()) { s.tag.remove(); s.root.removeFromParent(); }
    this.ships.clear();
    for (const b of this.barrels.values()) { b.tag.remove(); b.obj.removeFromParent(); }
    this.barrels.clear();
    // mesa de madera con el tablero enmarcado en oro
    const hw = (R * Math.sqrt(3)) / 2;
    this.mapGroup.add(makeTable(-hw, cellX(15 + 16) + hw, -R, cellZ(15 * 16) + R));
    const tile = new THREE.CylinderGeometry(R * 0.965, R * 0.965, 0.12, 6);
    const land = new THREE.CylinderGeometry(R * 0.9, R * 0.97, 0.38, 6);
    const zone = new Set<number>();
    for (let c = 0; c < CELLS; c++) if (g.map.bases.some((b) => b !== c && cellDistance(b, c) <= BASE_CANNON_RANGE)) zone.add(c);
    for (let c = 0; c < CELLS; c++) {
      const t = g.map.terrain[c]; const x = cellX(c), z = cellZ(c);
      const water = new THREE.Mesh(tile, mat(t === 'deep' ? '#1f63a3' : '#43b6ad'));
      water.position.set(x, t === 'deep' ? -0.07 : -0.05, z); water.receiveShadow = true;
      this.mapGroup.add(water);
      if (t === 'land') {
        const m = new THREE.Mesh(land, mat('#e2c98f')); m.position.set(x, 0.12, z); m.castShadow = m.receiveShadow = true; this.mapGroup.add(m);
      }
      if (zone.has(c)) {
        const f = new THREE.Mesh(this.fillGeo, mat('#ff3b30', { transparent: true, opacity: 0.2, depthWrite: false }));
        f.position.set(x, 0.005, z); this.mapGroup.add(f);
      }
    }
    g.map.bases.forEach((b, p) => {
      const base = makeBase(p as PlayerId, R); base.position.set(cellX(b), 0, cellZ(b)); this.mapGroup.add(base); this.bases.push(base);
    });
    for (const isl of g.map.islands) {
      // la palmera y el cofre van en la tierra mas cercana al centro de la isla
      const cx = isl.land.reduce((s, c) => s + cellX(c), 0) / isl.land.length, cz = isl.land.reduce((s, c) => s + cellZ(c), 0) / isl.land.length;
      const main = [...isl.land].sort((a, b) => Math.hypot(cellX(a) - cx, cellZ(a) - cz) - Math.hypot(cellX(b) - cx, cellZ(b) - cz))[0];
      for (const c of isl.land) if (c !== main) {
        const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), mat('#4f9a3c')); bush.position.set(cellX(c) + 0.2, 0.4, cellZ(c) - 0.1); bush.castShadow = true; this.mapGroup.add(bush);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), mat('#9c8f7a')); rock.position.set(cellX(c) - 0.3, 0.35, cellZ(c) + 0.25); this.mapGroup.add(rock);
      }
      const at = new THREE.Vector3(cellX(main), 0.31, cellZ(main));
      const palm = makePalm(isl.central); palm.position.copy(at); this.mapGroup.add(palm);
      const chest = makeChest(); chest.position.copy(at); chest.visible = false; this.mapGroup.add(chest);
      const tag = this.label('island-tag', ''); this.islands.push({ palm, chest, tag, at });
    }
    this.sync(g);
  }

  private label(cls: string, html: string): HTMLElement {
    const el = document.createElement('div'); el.className = cls; el.innerHTML = html; this.labels.appendChild(el); return el;
  }

  // ---------- estado ----------
  /** Coloca todo segun el estado (sin animar). */
  sync(g: GameState): void {
    const alive = new Set<number>();
    for (const s of g.ships) {
      if (s.sunk) continue;
      alive.add(s.id);
      const damaged = modelVariant(s.hp, s.stats.maxHp) === 'damaged';
      let r = this.ships.get(s.id);
      if (r && r.damaged !== damaged) { r.root.removeFromParent(); r.tag.remove(); this.ships.delete(s.id); r = undefined; }
      if (!r) {
        const m = makeShip(s.cls, s.owner, damaged);
        r = { id: s.id, cls: s.cls, owner: s.owner, damaged, ...m, tag: this.label('ship-tag', ''), phase: Math.random() * 6 };
        this.scene.add(r.root); this.ships.set(s.id, r);
      }
      gsap.killTweensOf(r.root.position); gsap.killTweensOf(r.root.rotation);
      r.root.position.set(cellX(s.cell), 0, cellZ(s.cell));
      r.root.rotation.set(0, headingToRot(s.heading), 0);
      r.root.scale.setScalar(1);
      const used = g.phase === 'play' && s.activatedRound === g.round;
      const pct = Math.round((100 * s.hp) / s.stats.maxHp);
      r.tag.className = `ship-tag p${s.owner}${used ? ' used' : ''}${g.activation?.ship === s.id ? ' active' : ''}`;
      r.tag.innerHTML = `<div class="hp"><i style="width:${pct}%"></i></div>`
        + (s.hold.length ? `<div class="hold">${[...s.hold].sort((a, b) => b - a).map((i) => `<b class="${INGOT_CLASS[i]}"></b>`).join('')}</div>` : '');
    }
    for (const [id, r] of this.ships) if (!alive.has(id)) { r.root.removeFromParent(); r.tag.remove(); this.ships.delete(id); }
    // islas
    g.map.islands.forEach((isl, i) => {
      const d = this.islands[i]; if (!d) return;
      gsap.killTweensOf(d.palm.position); gsap.killTweensOf(d.palm.scale);
      d.palm.visible = !isl.explored; d.palm.scale.setScalar(1); d.palm.position.copy(d.at);
      d.chest.visible = isl.explored; d.chest.position.copy(d.at);
      const lid = d.chest.userData.lid as THREE.Group; lid.visible = false;
      d.tag.style.display = isl.explored ? '' : 'none';
      d.tag.innerHTML = isl.explored ? `<span>${isl.chest.length}</span>` : '';
      d.tag.classList.toggle('empty', isl.chest.length === 0);
    });
    // barriles
    const live = new Set(g.barrels.map((b) => b.cell));
    for (const [cell, b] of this.barrels) if (!live.has(cell)) { b.obj.removeFromParent(); b.tag.remove(); this.barrels.delete(cell); }
    for (const b of g.barrels) {
      let rec = this.barrels.get(b.cell);
      if (!rec) { const obj = makeBarrel(); obj.position.set(cellX(b.cell), 0, cellZ(b.cell)); this.barrelGroup.add(obj); rec = { obj, tag: this.label('barrel-tag', '') }; this.barrels.set(b.cell, rec); }
      rec.tag.innerHTML = b.ingots.map((i) => `<b class="${INGOT_CLASS[i]}"></b>`).join('');
    }
  }

  // ---------- resaltados ----------
  setOverlays(o: Overlays): void {
    this.overlayGroup.clear(); this.ghostGroup.clear();
    this.badges.forEach((b) => b.el.remove()); this.badges = [];
    const fill = (cells: readonly number[], color: string, opacity: number, y = 0.02): void => {
      const m = mat(color, { transparent: true, opacity, depthWrite: false });
      for (const c of cells) { const f = new THREE.Mesh(this.fillGeo, m); f.position.set(cellX(c), y, cellZ(c)); this.overlayGroup.add(f); }
    };
    const ring = (c: number, color: string, y = 0.04, scale = 1): void => {
      const l = new THREE.Line(this.ringGeo, new THREE.LineBasicMaterial({ color, linewidth: 2 }));
      l.position.set(cellX(c), y, cellZ(c)); l.scale.setScalar(scale); this.overlayGroup.add(l);
    };
    fill(o.zone, '#39d353', 0.4);
    fill(o.reach, '#ffffff', 0.17);
    fill(o.arc, '#ffb020', 0.6, 0.03);
    if (o.path.length > 1) {
      const pts = o.path.map((c) => new THREE.Vector3(cellX(c), 0.12, cellZ(c)));
      this.overlayGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#ffffff' })));
      for (const p of pts.slice(1)) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat('#ffffff')); d.position.copy(p); this.overlayGroup.add(d); }
    }
    if (o.pathEnd) {
      const e = o.pathEnd; ring(e.cell, '#2f7bd9', 0.05);
      const n = NEIGHBOR[e.cell * 6 + e.heading];
      if (n >= 0) { // flecha del rumbo final
        const a = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), mat('#ffffff'));
        const from = this.cellPoint(e.cell, 0.15), to = this.cellPoint(n, 0.15);
        a.position.lerpVectors(from, to, 0.42); a.rotation.set(0, headingToRot(e.heading), -Math.PI / 2);
        this.overlayGroup.add(a);
      }
      this.badge(`<span class="cost">${e.cost}</span>`, this.cellPoint(e.cell, 0.9));
    }
    for (const t of o.targets) { ring(t.cell, '#ff2d2d', 0.06, 1); ring(t.cell, '#ff2d2d', 0.06, 0.85); this.badge(`<span class="dmg">${t.label}</span>`, this.cellPoint(t.cell, 1.7)); }
    if (o.hover !== null) ring(o.hover, '#ffffff', 0.07);
    if (o.selected !== null) {
      const s = this.ships.get(o.selected);
      if (s) { const sel = new THREE.Mesh(new THREE.RingGeometry(R * 0.62, R * 0.78, 6, 1, Math.PI / 6), mat('#ffd60a', { side: THREE.DoubleSide })); sel.rotation.x = -Math.PI / 2; sel.position.set(s.root.position.x, 0.06, s.root.position.z); this.overlayGroup.add(sel); }
    }
    for (const gh of o.ghosts) {
      const m = makeShip(gh.cls, gh.owner, false); m.root.position.set(cellX(gh.cell), 0, cellZ(gh.cell)); m.root.rotation.y = headingToRot(gh.heading);
      this.ghostGroup.add(m.root);
      if (gh.selected) ring(gh.cell, '#ffd60a', 0.06);
    }
  }
  private badge(html: string, at: THREE.Vector3): void { const el = this.label('badge', html); this.badges.push({ el, at }); this.place(el, at); }
  private place(el: HTMLElement, at: THREE.Vector3): void { const p = this.project(at); el.style.transform = `translate(${p.x}px, ${p.y}px)`; }

  private frame(t: number): void {
    const s = t / 1000;
    const dt = Math.min(0.05, this.lastFrame ? s - this.lastFrame : 0); this.lastFrame = s;
    if (this.keys.size) { // flechas: desplazamiento continuo mientras se mantienen pulsadas
      const v = 22 * this.zoom * dt;
      if (this.keys.has('ArrowLeft')) this.pan.x -= v;
      if (this.keys.has('ArrowRight')) this.pan.x += v;
      if (this.keys.has('ArrowUp')) this.pan.z -= v;
      if (this.keys.has('ArrowDown')) this.pan.z += v;
      this.placeCamera();
    }
    for (const r of this.ships.values()) {
      r.body.position.y = Math.sin(s * 1.6 + r.phase) * 0.035;
      r.body.rotation.x = Math.sin(s * 1.1 + r.phase) * 0.035;
      this.place(r.tag, new THREE.Vector3(r.root.position.x, 1.45 * r.root.scale.y + r.root.position.y, r.root.position.z));
      r.tag.style.opacity = String(r.root.scale.y < 0.2 ? 0 : 1);
    }
    for (const b of this.barrels.values()) { b.obj.position.y = Math.sin(s * 2 + b.obj.position.x) * 0.04; this.place(b.tag, b.obj.position.clone().setY(0.75)); }
    for (const d of this.islands) this.place(d.tag, d.at.clone().setY(1.25));
    for (const b of this.badges) this.place(b.el, b.at);
    for (const b of this.bases) { const f = b.userData.flag as THREE.Mesh; f.rotation.y = Math.sin(s * 2.4) * 0.18; }
    this.renderer.render(this.scene, this.camera);
  }

  // ---------- animaciones ----------
  floater(text: string, at: THREE.Vector3, cls = ''): void {
    const el = this.label(`floater ${cls}`, text); const p = this.project(at);
    gsap.fromTo(el, { x: p.x, y: p.y, opacity: 0, scale: 0.6 }, {
      keyframes: [{ opacity: 1, scale: 1.1, y: p.y - 18, duration: 0.25 }, { scale: 1, duration: 0.1 }, { y: p.y - 70, opacity: 0, duration: 1.3, delay: 0.5 }],
      onComplete: () => el.remove(),
    });
  }

  /** Reproduce los eventos de una accion ya aplicada al estado `g`. `move`: ruta del barco desde su posicion anterior. */
  async play(g: GameState, events: readonly GameEvent[], move?: { ship: number; steps: readonly MoveStep[] }): Promise<void> {
    if (move) await this.animMove(move.ship, move.steps);
    for (const e of events) await this.animEvent(g, e);
    this.sync(g);
  }

  private dur(s: number): number { return s / this.speed; }

  private async animMove(id: number, steps: readonly MoveStep[]): Promise<void> {
    const r = this.ships.get(id); if (!r) return;
    const t = tl();
    // el rumbo actual sale de la rotacion del modelo; avanzar = siguiente celda en esa direccion
    let h = Math.round((-r.root.rotation.y * 3) / Math.PI); h = ((h % 6) + 6) % 6;
    let rot = r.root.rotation.y;
    let cell = pointToCell(r.root.position.x, r.root.position.z) ?? 0;
    for (const k of steps) {
      if (k === 'F') {
        cell = NEIGHBOR[cell * 6 + h];
        t.to(r.root.position, { x: cellX(cell), z: cellZ(cell), duration: this.dur(0.26), ease: 'none' });
      } else {
        h = (h + (k === 'S' ? 1 : 5)) % 6; rot += k === 'S' ? -Math.PI / 3 : Math.PI / 3;
        t.to(r.root.rotation, { y: rot, duration: this.dur(0.18), ease: 'sine.inOut' });
      }
    }
    if (steps.length) await done(t);
  }

  private shipPoint(id: number, y = 0.6): THREE.Vector3 {
    const r = this.ships.get(id); return r ? r.root.position.clone().setY(y) : new THREE.Vector3();
  }

  private async shot(from: THREE.Vector3, to: THREE.Vector3, big = false): Promise<void> {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.16 : 0.11, 8, 6), mat('#1a1a1a'));
    ball.position.copy(from); this.scene.add(ball);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), mat('#ffd27a', { emissive: '#ffb02e', emissiveIntensity: 2, transparent: true, opacity: 0.9 }));
    flash.position.copy(from); this.scene.add(flash);
    gsap.to(flash.scale, { x: 2, y: 2, z: 2, duration: 0.25 }); gsap.to(flash.material as THREE.Material, { opacity: 0, duration: 0.3, onComplete: () => flash.removeFromParent() });
    const o = { t: 0 }; const peak = 0.9 + from.distanceTo(to) * 0.15;
    await done(gsap.to(o, {
      t: 1, duration: this.dur(0.5), ease: 'none',
      onUpdate: () => { ball.position.lerpVectors(from, to, o.t); ball.position.y += Math.sin(Math.PI * o.t) * peak; },
    }));
    ball.removeFromParent();
    const boom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), mat('#ff8a00', { emissive: '#ff4d00', emissiveIntensity: 1.5, transparent: true, opacity: 0.95 }));
    boom.position.copy(to); this.scene.add(boom);
    gsap.to(boom.scale, { x: 2.2, y: 2.2, z: 2.2, duration: 0.35 });
    gsap.to(boom.material as THREE.Material, { opacity: 0, duration: 0.4, onComplete: () => boom.removeFromParent() });
  }

  private shake(id: number): void {
    const r = this.ships.get(id); if (!r) return;
    gsap.fromTo(r.body.rotation, { z: 0.18 }, { z: 0, duration: 0.6, ease: 'elastic.out(1, 0.3)' });
  }

  private async animEvent(g: GameState, e: GameEvent): Promise<void> {
    const sum = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0);
    switch (e.type) {
      case 'fired': {
        const from = this.shipPoint(e.ship), to = this.shipPoint(e.target, 0.45);
        const r = this.ships.get(e.ship);
        if (r) gsap.fromTo(r.body.position, { x: 0 }, { x: -0.08, yoyo: true, repeat: 1, duration: 0.08 });
        await this.shot(from, to, (r?.cls ?? 'sloop') === 'galleon');
        this.shake(e.target);
        this.floater(`-${e.damage}${e.enfilade ? ' <small>¡enfilada!</small>' : ''}`, to.clone().setY(1.2), 'hit');
        await wait(this.dur(0.45));
        break;
      }
      case 'baseCannon': {
        const s = g.ships[e.ship]; const base = g.map.bases[s.owner === 0 ? 1 : 0];
        await this.shot(this.cellPoint(base, 1.6), this.shipPoint(e.ship, 0.45), true);
        this.shake(e.ship);
        this.floater(`-${e.damage} <small>cañones de base</small>`, this.shipPoint(e.ship, 1.2), 'hit');
        await wait(this.dur(0.5));
        break;
      }
      case 'boarded': {
        const a = this.ships.get(e.ship), d = this.ships.get(e.target);
        if (a && d) {
          const home = a.root.position.clone(); const mid = home.clone().lerp(d.root.position, 0.38);
          await done(gsap.to(a.root.position, { x: mid.x, z: mid.z, duration: this.dur(0.25), ease: 'power2.in' }));
          this.shake(e.target); this.shake(e.ship);
          this.floater(`-${e.damageDealt} <small>abordaje</small>`, this.shipPoint(e.target, 1.2), 'hit');
          this.floater(`-${e.damageTaken}`, this.shipPoint(e.ship, 1.4), 'hit');
          if (e.looted) this.floater(`+${e.looted} lingote${e.looted > 1 ? 's' : ''} saqueado${e.looted > 1 ? 's' : ''}`, this.shipPoint(e.ship, 2), 'gold');
          await done(gsap.to(a.root.position, { x: home.x, z: home.z, duration: this.dur(0.3), ease: 'power2.out' }));
        }
        await wait(this.dur(0.3));
        break;
      }
      case 'sunk': {
        const r = this.ships.get(e.ship);
        if (r) {
          r.tag.style.display = 'none';
          const t = tl();
          t.to(r.root.rotation, { z: 0.6, x: 0.25, duration: this.dur(0.7), ease: 'power1.in' });
          t.to(r.root.position, { y: -1.6, duration: this.dur(1.1), ease: 'power2.in' }, '<0.25');
          await done(t);
          r.root.removeFromParent(); r.tag.remove(); this.ships.delete(e.ship);
        }
        break;
      }
      case 'barrel': {
        const obj = makeBarrel(); obj.position.set(cellX(e.cell), 2.5, cellZ(e.cell)); this.barrelGroup.add(obj);
        const old = this.barrels.get(e.cell); if (old) { old.obj.removeFromParent(); old.tag.remove(); }
        this.barrels.set(e.cell, { obj, tag: this.label('barrel-tag', e.ingots.map((i) => `<b class="${INGOT_CLASS[i]}"></b>`).join('')) });
        await done(gsap.to(obj.position, { y: 0, duration: this.dur(0.6), ease: 'bounce.out' }));
        break;
      }
      case 'pickedBarrel': {
        const b = this.barrels.get(e.cell);
        if (b) gsap.to(b.obj.scale, { x: 0, y: 0, z: 0, duration: 0.3 });
        this.floater(`+${e.ingots.length} del barril`, this.shipPoint(e.ship, 1.6), 'gold');
        await wait(this.dur(0.35));
        break;
      }
      case 'unloaded':
        this.floater(`+${sum(e.ingots)} descargado`, this.shipPoint(e.ship, 1.6), 'gold');
        await wait(this.dur(0.6));
        break;
      case 'explored': {
        const d = this.islands[e.island]; if (!d) break;
        const t = tl();
        t.to(d.palm.rotation, { z: 0.12, yoyo: true, repeat: 5, duration: this.dur(0.06) });
        t.to(d.palm.position, { y: d.at.y - 1.6, duration: this.dur(0.5), ease: 'power2.in' });
        t.add(() => { d.palm.visible = false; d.palm.rotation.z = 0; d.chest.visible = true; d.chest.position.y = d.at.y - 0.6; });
        t.to(d.chest.position, { y: d.at.y, duration: this.dur(0.4), ease: 'back.out(2)' });
        const lid = d.chest.userData.lid as THREE.Group;
        t.add(() => { lid.visible = true; lid.position.set(0, 0.32, -0.19); lid.rotation.set(0, 0, 0); });
        t.to(lid.position, { y: 2.2, z: -1.2, duration: this.dur(0.55), ease: 'power1.out' });
        t.to(lid.rotation, { x: -Math.PI * 3, duration: this.dur(1.0), ease: 'none' }, '<');
        t.to(lid.position, { y: -0.8, z: -2.2, duration: this.dur(0.45), ease: 'power1.in' });
        await done(t);
        lid.visible = false;
        this.floater(`¡Cofre con ${e.chest.length} lingotes!`, d.at.clone().setY(1.6), 'gold');
        break;
      }
      case 'loaded':
        this.floater(`+${e.ingots.map((i) => INGOT_CLASS[i]).join(', ')}`, this.shipPoint(e.ship, 1.6), 'gold');
        await wait(this.dur(0.15));
        break;
      case 'repaired':
        this.floater(`PV ${e.hp}`, this.shipPoint(e.ship, 1.5), 'heal');
        await wait(this.dur(0.5));
        break;
      case 'deployed': {
        this.sync(g);
        const r = this.ships.get(e.ship);
        if (r) await done(gsap.fromTo(r.root.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: this.dur(0.45), ease: 'back.out(2)' }));
        break;
      }
      case 'refill':
        for (const id of e.islands) {
          const d = this.islands[id]; if (!d) continue;
          d.chest.visible = false; d.palm.visible = true;
          gsap.fromTo(d.palm.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'back.out(2)' });
          this.floater('¡Nuevo tesoro!', d.at.clone().setY(1.8), 'gold');
        }
        await wait(this.dur(0.8));
        break;
      default: break;
    }
  }

  /** Posicion en el escenario del cofre de una isla (para el popup de lingotes). */
  chestScreen(island: number): { x: number; y: number } | null {
    const d = this.islands[island]; return d ? this.project(d.at.clone().setY(0.9)) : null;
  }
  baseScreen(p: PlayerId, g: GameState): { x: number; y: number } { return this.projectCell(g.map.bases[p], 2); }
  get teamColors(): [string, string] { return [teamColor(0), teamColor(1)]; }
}
