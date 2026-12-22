// Пещера: сетка клеток, разрушаемые стены, поле путей для жуков, руда и декор.
import * as THREE from 'three';
import { hash2, noise2, smooth, lerp, clamp, rand, irand, pick, TAU } from './util.js';
import { G as GEO } from './models.js';

export const CELL = 2, N = 80, HALF = N * CELL / 2;
const SUB = 3, STEP = CELL / SUB, CH = 10, NC = N / CH, WALL_H = 2.5;
export const ROCK = 1, GOLD = 2, XPORE = 3, HEAL = 4, BORDER = 9;
const id = (x, y) => y * N + x;
export const toCell = (v) => Math.floor((v + HALF) / CELL);
export const toWorld = (c) => (c + .5) * CELL - HALF;

export class World {
  constructor(scene, propMat) {
    this.scene = scene; this.solid = new Uint8Array(N * N); this.hp = new Float32Array(N * N);
    this.dist = new Int16Array(N * N); this.queue = new Int32Array(N * N); this.seed = 1; this.version = 0;
    this.group = new THREE.Group(); scene.add(this.group);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: .02 });
    this.chunks = [];
    for (let cz = 0; cz < NC; cz++) for (let cx = 0; cx < NC; cx++) this.chunks.push(this.makeChunk(cx, cz));
    // инстансы руды и декора
    this.inst = {};
    const add = (k, n, shadow = true) => { const m = new THREE.InstancedMesh(GEO[k](), propMat, n); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.array.fill(1); const fx = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); m.geometry.setAttribute('aFx', fx); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.inst[k] = m; this.group.add(m); };
    add('oreGold', 260); add('oreXp', 260); add('oreHeal', 90); add('crystal', 160); add('mushroom', 160, false); add('rock', 420); add('stalag', 200);
    this.oreIdx = new Int32Array(N * N).fill(-1);
    // мягкие пятна света под кристаллами
    this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv*2.-1.; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vC; void main(){ float d = max(0., 1.-length(vUv)); gl_FragColor = vec4(vC * d * d, 1.); }`,
    }), 700);
    this.glow.setColorAt(0, new THREE.Color()); this.glow.frustumCulled = false; this.glow.renderOrder = 2; this.group.add(this.glow);
  }

  makeChunk(cx, cz) {
    const n = CH * SUB + 1, g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * n * 3).fill(.577), 3));
    for (let z = 0; z < n - 1; z++) for (let x = 0; x < n - 1; x++) { const a = z * n + x, b = a + 1, c = a + n, d = c + 1; if ((x + z) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
    g.setIndex(idx);
    const s = CH * CELL; g.boundingSphere = new THREE.Sphere(new THREE.Vector3((cx + .5) * s - HALF, 1, (cz + .5) * s - HALF), s * .75 + 2);
    const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; this.group.add(m);
    return { cx, cz, n, m };
  }

  isSolid(x, z) { const cx = toCell(x), cz = toCell(z); return cx < 0 || cz < 0 || cx >= N || cz >= N || this.solid[id(cx, cz)] !== 0; }
  mask(gx, gz) { // билинейная «твёрдость» в вершине подсетки
    const u = gx / SUB - .5, v = gz / SUB - .5, x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y;
    const s = (a, b) => (a < 0 || b < 0 || a >= N || b >= N || this.solid[id(a, b)] ? 1 : 0);
    return lerp(lerp(s(x, y), s(x + 1, y), fx), lerp(s(x, y + 1), s(x + 1, y + 1), fx), fy);
  }
  vertex(gx, gz, out) {
    const m = this.mask(gx, gz), sd = this.seed, r = hash2(gx, gz, sd), r2 = hash2(gx, gz, sd + 7), r3 = hash2(gx, gz, sd + 13);
    const n = noise2(gx * .09, gz * .09, sd), n2 = noise2(gx * .22, gz * .22, sd + 3);
    const w = smooth(.38, .72, m), top = WALL_H + n * 1.3 - .4 + (r - .5) * .75;
    out.x = gx * STEP - HALF + (r2 - .5) * STEP * .62; out.z = gz * STEP - HALF + (r3 - .5) * STEP * .62;
    out.y = w * top + (1 - w) * (r - .5) * .13;
    // цвет: пол — сине-лиловый сланец, склоны теплее, верх уходит в темноту
    let R, Gc, B; const t = n * .65 + n2 * .35, v = .86 + r * .28;
    const fR = lerp(.090, .200, t), fG = lerp(.110, .125, t), fB = lerp(.225, .235, t), ao = 1 - .6 * smooth(.02, .4, m);
    R = fR * ao; Gc = fG * ao; B = fB * ao;
    const sR = lerp(.30, .15, t), sG = lerp(.15, .14, t), sB = lerp(.20, .33, t);
    const hi = smooth(.62, .98, m), k = lerp(1, .26, hi);
    out.r = lerp(R, sR * k, w) * v; out.g = lerp(Gc, sG * k, w) * v; out.b = lerp(B, sB * k, w) * v;
    return out;
  }
  fillChunk(c, x0 = 0, z0 = 0, x1 = c.n - 1, z1 = c.n - 1) {
    const P = c.m.geometry.attributes.position, C = c.m.geometry.attributes.color, o = {};
    for (let z = Math.max(0, z0); z <= Math.min(c.n - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(c.n - 1, x1); x++) {
      this.vertex(c.cx * CH * SUB + x, c.cz * CH * SUB + z, o); const i = (z * c.n + x) * 3;
      P.array[i] = o.x; P.array[i + 1] = o.y; P.array[i + 2] = o.z; C.array[i] = o.r; C.array[i + 1] = o.g; C.array[i + 2] = o.b;
    }
    P.needsUpdate = C.needsUpdate = true;
  }

  generate(seed) {
    this.seed = seed; const S = this.solid, c = N / 2;
    let a = new Uint8Array(N * N), b = new Uint8Array(N * N);
    const edge = (x, y) => Math.max(Math.abs(x - c), Math.abs(y - c)) > c - 9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[id(x, y)] = edge(x, y) || hash2(x, y, seed) < .345 + noise2(x * .11, y * .11, seed + 5) * .2 ? 1 : 0;
    for (let k = 0; k < 4; k++) {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; n += X < 0 || Y < 0 || X >= N || Y >= N ? 1 : a[id(X, Y)]; }
        b[id(x, y)] = edge(x, y) || n >= 5 ? 1 : 0;
      }
      [a, b] = [b, a];
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - c + .5, y - c + .5); if (d < 5 + noise2(x * .5, y * .5, seed) * 2) a[id(x, y)] = 0; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) S[id(x, y)] = a[id(x, y)] ? (Math.max(Math.abs(x - c + .5), Math.abs(y - c + .5)) > c - 7 ? BORDER : ROCK) : 0;
    // соединяем крупные изолированные пещеры туннелями с центром
    for (let pass = 0; pass < 14; pass++) {
      this.flow(c, c); let far = -1, sz = 0; const seen = new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) if (!S[i] && this.dist[i] < 0 && !seen[i]) {
        const st = [i]; seen[i] = 1; let n = 0; while (st.length) { const j = st.pop(); n++; for (const d of [1, -1, N, -N]) if (!S[j + d] && !seen[j + d]) { seen[j + d] = 1; st.push(j + d); } }
        if (n > 14 && n > sz) { sz = n; far = i; }
      }
      if (far < 0) break;
      let x = far % N, y = (far / N) | 0;
      for (let s = 0; s < 300 && this.dist[id(x, y)] < 0; s++) { if (rand() < .5) x += Math.sign(c - x); else y += Math.sign(c - y); for (const [i, j] of [[0, 0], [1, 0], [0, 1]]) if (S[id(x + i, y + j)] === ROCK) S[id(x + i, y + j)] = 0; }
    }
    // руда: ставим на клетки породы рядом с проходами
    const edgeCells = [];
    for (let y = 8; y < N - 8; y++) for (let x = 8; x < N - 8; x++) if (S[id(x, y)] === ROCK && [1, -1, N, -N].some((d) => !S[id(x, y) + d])) edgeCells.push(id(x, y));
    const vein = (type, count, len) => { for (let k = 0; k < count && edgeCells.length; k++) { let i = pick(edgeCells); for (let l = 0; l < len; l++) { if (S[i] === ROCK) S[i] = type; const o = [1, -1, N, -N].map((d) => i + d).filter((j) => S[j] === ROCK); if (!o.length) break; i = pick(o); } } };
    vein(GOLD, 34, 5); vein(XPORE, 34, 4); vein(HEAL, 24, 2);
    for (let i = 0; i < N * N; i++) this.hp[i] = S[i] === ROCK ? 2.2 : S[i] ? 3 : 0;
    this.chunks.forEach((ch) => this.fillChunk(ch));
    this.decorate(); this.version++;
  }

  decorate() {
    const cnt = {}; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(); let gi = 0;
    const put = (k, x, y, z, s, sy = s) => { const m = this.inst[k]; const i = cnt[k] || 0; if (i >= m.instanceMatrix.count) return -1; m.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, rand(TAU)), new THREE.Vector3(s, sy, s))); cnt[k] = i + 1; return i; };
    const glow = (x, z, s, c, i) => { if (gi >= 700) return -1; this.glow.setMatrixAt(gi, m4.makeScale(s, 1, s).setPosition(x, .16, z)); this.glow.setColorAt(gi, col.set(c).multiplyScalar(i)); return gi++; };
    this.oreIdx.fill(-1); this.oreGlow = new Map();
    const c = N / 2;
    for (let y = 7; y < N - 7; y++) for (let x = 7; x < N - 7; x++) {
      const i = id(x, y), t = this.solid[i], wx = toWorld(x), wz = toWorld(y);
      if (t >= GOLD && t <= HEAL) {
        const k = t === GOLD ? 'oreGold' : t === XPORE ? 'oreXp' : 'oreHeal';
        this.oreIdx[i] = put(k, wx + rand(-.2, .2), WALL_H - .25, wz + rand(-.2, .2), rand(1.15, 1.5));
        this.oreGlow.set(i, glow(wx, wz, 7, t === GOLD ? 0xffa82e : t === XPORE ? 0x2ee6d6 : 0xff3a55, .16));
      } else if (!t) {
        const near = [1, -1, N, -N].filter((d) => this.solid[i + d]).length, r = rand(), jx = wx + rand(-.5, .5), jz = wz + rand(-.5, .5);
        if (Math.hypot(x - c, y - c) < 3) continue;
        if (near && r < .07) { const s = rand(.7, 1.2); put('crystal', jx, 0, jz, s); glow(jx, jz, 7 * s, 0x9a4aff, .34); }
        else if (near && r < .14) { put('mushroom', jx, 0, jz, rand(.7, 1.15)); glow(jx, jz, 4.5, 0x2a90ff, .32); }
        else if (near && r < .22) put('stalag', jx, -.05, jz, rand(.6, 1.1), rand(.6, 1.2));
        else if (r < .1 + (near ? .3 : 0)) put('rock', jx, 0, jz, rand(.5, 1.1));
      }
    }
    for (const k in this.inst) { this.inst[k].count = cnt[k] || 0; this.inst[k].instanceMatrix.needsUpdate = true; }
    this.glow.count = gi; this.glow.instanceMatrix.needsUpdate = true; this.glow.instanceColor.needsUpdate = true;
  }

  // ломает клетку, возвращает её тип (0 — если нечего ломать)
  breakCell(cx, cz) {
    if (cx < 1 || cz < 1 || cx >= N - 1 || cz >= N - 1) return 0;
    const i = id(cx, cz), t = this.solid[i]; if (!t || t === BORDER) return 0;
    this.solid[i] = 0; this.version++;
    const m4 = new THREE.Matrix4().makeScale(0, 0, 0);
    if (this.oreIdx[i] >= 0) {
      const m = this.inst[t === GOLD ? 'oreGold' : t === XPORE ? 'oreXp' : 'oreHeal']; m.setMatrixAt(this.oreIdx[i], m4); m.instanceMatrix.needsUpdate = true; this.oreIdx[i] = -1;
      const g = this.oreGlow.get(i); if (g >= 0) { this.glow.setMatrixAt(g, m4); this.glow.instanceMatrix.needsUpdate = true; }
    }
    const x0 = (cx - 1) * SUB, x1 = (cx + 2) * SUB, z0 = (cz - 1) * SUB, z1 = (cz + 2) * SUB, w = CH * SUB;
    for (const c of this.chunks) { const ox = c.cx * w, oz = c.cz * w; if (ox + w < x0 || ox > x1 || oz + w < z0 || oz > z1) continue; this.fillChunk(c, x0 - ox, z0 - oz, x1 - ox, z1 - oz); }
    return t;
  }
  // урон по стене; true если сломалась
  damageCell(cx, cz, d) { const i = id(cx, cz), t = this.solid[i]; if (!t || t === BORDER) return 0; this.hp[i] -= d; return this.hp[i] <= 0 ? this.breakCell(cx, cz) : 0; }

  // волна расстояний от игрока (BFS)
  flow(cx, cz) {
    const D = this.dist, S = this.solid, Q = this.queue; D.fill(-1); let h = 0, t = 0; const s = id(cx, cz); D[s] = 0; Q[t++] = s;
    while (h < t) { const i = Q[h++], d = D[i] + 1; for (let k = 0; k < 4; k++) { const j = i + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? N : -N); if (D[j] === -1 && !S[j]) { D[j] = d; Q[t++] = j; } } }
  }
  // направление к игроку в обход стен
  flowDir(x, z, out) {
    const cx = toCell(x), cz = toCell(z), i = id(cx, cz), D = this.dist, S = this.solid; let best = D[i] < 0 ? 9999 : D[i], bx = 0, bz = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const j = i + dz * N + dx, d = D[j]; if (S[j] || d < 0) continue;
      if (dx && dz && (S[i + dx] || S[i + dz * N])) continue;
      const v = d + (dx && dz ? .4 : 0); if (v < best) { best = v; bx = dx; bz = dz; }
    }
    if (!bx && !bz) { out.x = out.z = 0; return; }
    const tx = toWorld(cx + bx) - x, tz = toWorld(cz + bz) - z, l = Math.hypot(tx, tz) || 1; out.x = tx / l; out.z = tz / l;
  }
  los(x0, z0, x1, z1) { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), n = Math.ceil(l / .8); for (let i = 1; i < n; i++) if (this.isSolid(x0 + dx * i / n, z0 + dz * i / n)) return false; return true; }
  // выталкивает круг из стен
  collide(o, r) {
    const cx = toCell(o.x), cz = toCell(o.z); let hit = false;
    for (let y = cz - 1; y <= cz + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
      if (x >= 0 && y >= 0 && x < N && y < N && !this.solid[id(x, y)]) continue;
      const x0 = x * CELL - HALF, z0 = y * CELL - HALF, px = clamp(o.x, x0, x0 + CELL), pz = clamp(o.z, z0, z0 + CELL); let dx = o.x - px, dz = o.z - pz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue; hit = true;
      if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; o.x += dx * k; o.z += dz * k; }
      else { const l = o.x - x0, rr = x0 + CELL - o.x, t = o.z - z0, b = z0 + CELL - o.z, m = Math.min(l, rr, t, b); if (m === l) o.x = x0 - r; else if (m === rr) o.x = x0 + CELL + r; else if (m === t) o.z = z0 - r; else o.z = z0 + CELL + r; }
    }
    return hit;
  }
  // свободная достижимая точка на расстоянии [a, b] от (x, z)
  findSpot(x, z, a, b, ang = null, spread = Math.PI) {
    for (let k = 0; k < 60; k++) { const t = ang === null ? rand(TAU) : ang + rand(-spread, spread), d = rand(a, b + k * .2), px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d, cx = toCell(px), cz = toCell(pz); if (cx < 1 || cz < 1 || cx >= N - 1 || cz >= N - 1) continue; const i = id(cx, cz); if (!this.solid[i] && this.dist[i] >= 0) return { x: toWorld(cx) + rand(-.4, .4), z: toWorld(cz) + rand(-.4, .4) }; }
    let best = null, bs = 1e9; // запасной вариант: ближайшая подходящая клетка по всей карте
    for (let i = 0; i < N * N; i++) if (!this.solid[i] && this.dist[i] > 0) { const px = toWorld(i % N), pz = toWorld((i / N) | 0), d = Math.hypot(px - x, pz - z), s = d < a ? (a - d) * 5 : d - a; if (s < bs) { bs = s; best = { x: px, z: pz }; } }
    return best;
  }
}
