// Modelos provisionales de geometria simple (hasta que lleguen los GLB del manifiesto, [Models3D]).
// Escala relativa al Galeon (90 % del diametro del hexagono), proa hacia +x, color de equipo en franja, ribete y banderin.
import * as THREE from 'three';
import { HEX_FACE_TO_FACE, SHIPS, TEAM_COLORS, type PlayerId, type ShipClass } from '@engine';

const mats = new Map<string, THREE.Material>();
/** Material plano (PBR metallic 0, roughness 0.85, normales por cara) cacheado por color. */
export const mat = (color: string | number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.Material => {
  const k = `${color}|${JSON.stringify(extra)}`;
  let m = mats.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...extra }); mats.set(k, m); }
  return m;
};
export const teamColor = (p: PlayerId): string => TEAM_COLORS[(p + 1) as 1 | 2];

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o;
};

const hullShape = (L: number, W: number): THREE.Shape => {
  const s = new THREE.Shape();
  s.moveTo(-L / 2, -W / 2 * 0.8);
  s.lineTo(-L / 2 + L * 0.06, -W / 2);
  s.lineTo(L * 0.18, -W / 2);
  s.quadraticCurveTo(L * 0.42, -W / 2 * 0.8, L / 2, 0);
  s.quadraticCurveTo(L * 0.42, W / 2 * 0.8, L * 0.18, W / 2);
  s.lineTo(-L / 2 + L * 0.06, W / 2);
  s.lineTo(-L / 2, W / 2 * 0.8);
  s.closePath();
  return s;
};
const extrude = (shape: THREE.Shape, depth: number): THREE.BufferGeometry => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); // la forma queda en XZ y la extrusion hacia +y
  return g;
};

export interface ShipModel { root: THREE.Group; body: THREE.Group }

/** Barco: raiz (posicion y rumbo) > cuerpo (balanceo) > casco, franja de equipo, cubierta, palos, velas y banderin. */
export const makeShip = (cls: ShipClass, owner: PlayerId, damaged: boolean): ShipModel => {
  const spec = SHIPS[cls];
  const L = 0.9 * HEX_FACE_TO_FACE * spec.modelScale;
  const W = L * 0.34;
  const team = teamColor(owner);
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const hullH = L * 0.16;
  body.add(mesh(extrude(hullShape(L, W), hullH), mat(damaged ? '#5a3b22' : '#7a4e2b'), 0, -hullH * 0.35, 0));
  body.add(mesh(extrude(hullShape(L * 1.01, W * 1.04), hullH * 0.22), mat(team), 0, hullH * 0.45, 0));
  body.add(mesh(extrude(hullShape(L * 0.94, W * 0.88), 0.02), mat('#c79a5b'), 0, hullH * 0.66, 0));
  // castillo de popa
  body.add(mesh(new THREE.BoxGeometry(L * 0.2, hullH * 0.6, W * 0.8), mat('#6b4325'), -L * 0.36, hullH * 0.95, 0));
  const mastH = L * 0.72;
  const xs = spec.masts === 1 ? [0.05] : spec.masts === 2 ? [0.18, -0.12] : [0.25, 0.02, -0.2];
  const sailM = mat(damaged ? '#8f8a80' : '#f1e8d2', { side: THREE.DoubleSide });
  xs.forEach((fx, i) => {
    const x = fx * L; const h = mastH * (i === 0 && spec.masts > 1 ? 0.9 : 1);
    body.add(mesh(new THREE.CylinderGeometry(0.022, 0.03, h, 6), mat('#4a3320'), x, hullH * 0.6 + h / 2, 0));
    // dos velas cuadras por palo, perpendiculares a la eslora; la danada queda rasgada (mas estrecha y torcida)
    for (const [k, fy] of [[1, 0.42], [0.8, 0.75]] as const) {
      const sw = W * 1.5 * k * (damaged ? 0.75 : 1); const sh = h * 0.28;
      const sail = mesh(new THREE.PlaneGeometry(sw, sh, 2, 1), sailM, x + 0.02, hullH * 0.6 + h * fy, 0);
      sail.rotation.y = Math.PI / 2;
      if (damaged) sail.rotation.z = 0.12 * (i % 2 ? 1 : -1);
      body.add(sail);
      // ribete de equipo en la vela baja
      if (fy < 0.5) {
        const trim = mesh(new THREE.PlaneGeometry(sw, sh * 0.14), mat(team, { side: THREE.DoubleSide }), x + 0.025, hullH * 0.6 + h * fy - sh * 0.43, 0);
        trim.rotation.y = Math.PI / 2; body.add(trim);
      }
    }
  });
  // banderin del palo mayor
  const main = xs[Math.floor(xs.length / 2)] * L;
  const flag = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(-0.28, -0.06, 0)]);
  flag.computeVertexNormals();
  body.add(mesh(flag, mat(team, { side: THREE.DoubleSide }), main, hullH * 0.6 + mastH + 0.06, 0));
  if (damaged) {
    const smoke = new THREE.Group(); smoke.name = 'fx_smoke';
    for (let i = 0; i < 3; i++) smoke.add(mesh(new THREE.IcosahedronGeometry(0.09 + i * 0.03, 0), mat('#2b2b2b', { transparent: true, opacity: 0.75 }), -L * 0.1 + i * 0.05, hullH + 0.25 + i * 0.18, 0));
    body.add(smoke);
    body.add(mesh(new THREE.IcosahedronGeometry(0.09, 0), mat('#ff7b00', { emissive: '#ff5500', emissiveIntensity: 1.2 }), -L * 0.1, hullH * 0.8, 0.04));
  }
  root.userData.length = L;
  return { root, body };
};

/** Palmera (una por isla sin explorar). */
export const makePalm = (big = false): THREE.Group => {
  const g = new THREE.Group(); const k = big ? 1.25 : 1;
  const trunk = mesh(new THREE.CylinderGeometry(0.05 * k, 0.08 * k, 1.1 * k, 6), mat('#8a5a32'), 0.08, 0.55 * k, 0);
  trunk.rotation.z = -0.15; g.add(trunk);
  for (let i = 0; i < 6; i++) {
    const leaf = mesh(new THREE.ConeGeometry(0.12 * k, 0.75 * k, 4), mat(i % 2 ? '#2f8f3a' : '#3fae46'), 0, 0, 0);
    leaf.position.set(0.16 + Math.cos((i * Math.PI) / 3) * 0.3 * k, 1.08 * k, Math.sin((i * Math.PI) / 3) * 0.3 * k);
    leaf.rotation.set(Math.sin((i * Math.PI) / 3) * 1.25, 0, -Math.cos((i * Math.PI) / 3) * 1.25);
    g.add(leaf);
  }
  g.add(mesh(new THREE.IcosahedronGeometry(0.08 * k, 0), mat('#6b4a2a'), 0.16, 1.02 * k, 0.05));
  return g;
};

/** Cofre con la tapa como pieza independiente (userData.lid). */
export const makeChest = (): THREE.Group => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.55, 0.32, 0.38), mat('#7b4a22'), 0, 0.16, 0));
  for (const x of [-0.18, 0.18]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.34, 0.4), mat('#9a9a9a', { metalness: 0.4 }), x, 0.17, 0));
  g.add(mesh(new THREE.BoxGeometry(0.42, 0.06, 0.26), mat('#e0b23a', { metalness: 0.3 }), 0, 0.3, 0)); // lingotes que asoman
  const lid = new THREE.Group(); lid.position.set(0, 0.32, -0.19);
  lid.add(mesh(new THREE.BoxGeometry(0.57, 0.14, 0.4), mat('#8a5428'), 0, 0.07, 0.19));
  lid.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), mat('#d4a62a', { metalness: 0.4 }), 0, 0.02, 0.4)); // cerradura
  g.add(lid); g.userData.lid = lid;
  return g;
};

export const makeBarrel = (): THREE.Group => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 10), mat('#8b5a2b'), 0, 0.12, 0));
  for (const y of [-0.02, 0.26]) {
    const ring = mesh(new THREE.TorusGeometry(0.205, 0.02, 4, 12), mat('#3b3b3b'), 0, y, 0); ring.rotation.x = Math.PI / 2; g.add(ring);
  }
  return g;
};

/** Penon de base con la bandera del jugador. */
export const makeBase = (owner: PlayerId, radius: number): THREE.Group => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(radius * 0.8, radius * 0.95, 1.1, 6), mat('#77726b'), 0, 0.5, 0));
  g.add(mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.7, 0.6, 6), mat('#8b867d'), 0.1, 1.35, -0.05));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.35, 0.3), mat('#5a554f'), -0.35, 1.2, 0.3)); // torre de los canones
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), mat('#3a2a1a'), 0.1, 2.3, 0));
  const flag = mesh(new THREE.PlaneGeometry(0.75, 0.45), mat(teamColor(owner), { side: THREE.DoubleSide }), 0.48, 2.75, 0);
  g.add(flag); g.userData.flag = flag;
  return g;
};

/** Textura de tablones de madera dibujada en un lienzo (sin archivos externos). */
const woodTexture = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  let seed = 7; const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const plank = 64;
  for (let y = 0; y < 512; y += plank) {
    const l = 26 + rnd() * 8;
    x.fillStyle = `hsl(24, 52%, ${l}%)`; x.fillRect(0, y, 512, plank);
    for (let k = 0; k < 26; k++) { // veta
      x.strokeStyle = `rgba(${rnd() < 0.5 ? '40,18,4' : '150,90,40'}, ${0.12 + rnd() * 0.18})`; x.lineWidth = 0.6 + rnd() * 1.6;
      const yy = y + 3 + rnd() * (plank - 6); x.beginPath(); x.moveTo(0, yy);
      for (let px = 0; px <= 512; px += 32) x.lineTo(px, yy + Math.sin(px / 60 + k) * 2 * rnd());
      x.stroke();
    }
    if (rnd() < 0.6) { // nudo
      const kx = rnd() * 512, ky = y + plank / 2; const gr = x.createRadialGradient(kx, ky, 1, kx, ky, 9);
      gr.addColorStop(0, 'rgba(30,12,2,0.8)'); gr.addColorStop(1, 'rgba(30,12,2,0)'); x.fillStyle = gr; x.beginPath(); x.ellipse(kx, ky, 14, 7, 0, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = 'rgba(15,6,1,0.85)'; x.fillRect(0, y + plank - 3, 512, 3); // junta
    const cut = rnd() * 512; x.fillRect(cut, y, 3, plank);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};

/**
 * Mesa de madera con el tablero hundido en una bandeja de mar y un marco dorado con bolas de oro en las esquinas.
 * `minX..maxZ`: limites del tablero de hexagonos.
 */
export const makeTable = (minX: number, maxX: number, minZ: number, maxZ: number): THREE.Group => {
  const g = new THREE.Group();
  const wood = woodTexture(); wood.repeat.set(10, 10);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.75, metalness: 0 }));
  table.rotation.x = -Math.PI / 2; table.position.set((minX + maxX) / 2, -0.32, (minZ + maxZ) / 2); table.receiveShadow = true; g.add(table);
  const pad = 0.55, w = maxX - minX + 2 * pad, d = maxZ - minZ + 2 * pad, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat('#0f3a63'));
  seabed.rotation.x = -Math.PI / 2; seabed.position.set(cx, -0.16, cz); seabed.receiveShadow = true; g.add(seabed);
  const gold = new THREE.MeshStandardMaterial({ color: '#d9a62e', metalness: 0.55, roughness: 0.32, emissive: '#3a2200', emissiveIntensity: 0.35 });
  const darkWood = new THREE.MeshStandardMaterial({ map: wood, color: '#8a5a3a', roughness: 0.7 });
  const t = 0.7; // grosor del marco
  const rail = (len: number, along: 'x' | 'z', px: number, pz: number): void => {
    const geo = along === 'x' ? new THREE.BoxGeometry(len + 2 * t, 0.42, t) : new THREE.BoxGeometry(t, 0.42, len + 2 * t);
    const r = new THREE.Mesh(geo, darkWood); r.position.set(px, -0.1, pz); r.castShadow = r.receiveShadow = true; g.add(r);
    // dos molduras doradas por listón
    for (const [h, off] of [[0.1, 0.16], [0.07, -0.06]] as const) {
      const mg = along === 'x' ? new THREE.BoxGeometry(len + 2 * t + 0.02, h, t + 0.04) : new THREE.BoxGeometry(t + 0.04, h, len + 2 * t + 0.02);
      const m = new THREE.Mesh(mg, gold); m.position.set(px, -0.1 + off, pz); g.add(m);
    }
  };
  rail(w, 'x', cx, cz - d / 2 - t / 2); rail(w, 'x', cx, cz + d / 2 + t / 2);
  rail(d, 'z', cx - w / 2 - t / 2, cz); rail(d, 'z', cx + w / 2 + t / 2, cz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // bolas de oro en las esquinas
    const px = cx + sx * (w / 2 + t / 2), pz = cz + sz * (d / 2 + t / 2);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 12), gold); base.position.set(px, -0.05, pz); g.add(base);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), gold); ball.position.set(px, 0.55, pz); ball.castShadow = true; g.add(ball);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.35, 10), gold); tip.position.set(px, 1.1, pz); g.add(tip);
  }
  return g;
};
