// Эффекты: искры, осколки, молнии, кольца, пятна, вспышки света, числа урона.
import * as THREE from 'three';
import { G as GEO } from './models.js';
import { rand, TAU, clamp } from './util.js';

const P_MAX = 2600, D_MAX = 420, B_MAX = 260, R_MAX = 40, S_MAX = 240, T_MAX = 24;
const c = new THREE.Color(), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), sc = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class FX {
  constructor(scene, propMat) {
    this.low = false; this.shake = 0;
    // --- светящиеся частицы ---
    const g = new THREE.BufferGeometry(); this.pp = new Float32Array(P_MAX * 3); this.pc = new Float32Array(P_MAX * 3); this.ps = new Float32Array(P_MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.pc, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(this.ps, 1));
    this.pMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 800 } },
      vertexShader: `attribute vec3 aCol; attribute float aSize; varying vec3 vC; uniform float uScale; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = aSize > 0. ? aSize * uScale / -mv.z : 0.; }`,
      fragmentShader: `varying vec3 vC; void main(){ float d = max(0., 1. - length(gl_PointCoord*2.-1.)); gl_FragColor = vec4(vC * d * (.6 + d), 1.); }` });
    this.points = new THREE.Points(g, this.pMat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
    this.parts = Array.from({ length: P_MAX }, () => ({ l: 0 })); this.pi = 0;
    // --- осколки ---
    this.debris = new THREE.InstancedMesh(GEO.debris(), propMat, D_MAX); this.debris.geometry.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(D_MAX * 4), 4));
    this.debris.frustumCulled = false; this.debris.castShadow = true; for (let i = 0; i < D_MAX; i++) { this.debris.setMatrixAt(i, ZERO); this.debris.setColorAt(i, c.set(1, 1, 1)); } scene.add(this.debris);
    this.deb = Array.from({ length: D_MAX }, () => ({ l: 0 })); this.di = 0;
    // --- лучи (молнии, трассеры) ---
    this.beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), B_MAX);
    this.beams.frustumCulled = false; for (let i = 0; i < B_MAX; i++) { this.beams.setMatrixAt(i, ZERO); this.beams.setColorAt(i, c); } scene.add(this.beams);
    this.bm = Array.from({ length: B_MAX }, () => ({ l: 0 })); this.bi = 0;
    // --- кольца ударных волн и предупреждения ---
    const ringMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aR; varying vec2 vUv; varying vec3 vC; varying vec4 vR; void main(){ vUv = uv*2.-1.; vC = instanceColor; vR = aR; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }`,
      // aR.x — прогресс, aR.y: 0 волна, 1 круг-предупреждение, 2 полоса-предупреждение
      fragmentShader: `varying vec2 vUv; varying vec3 vC; varying vec4 vR; void main(){ float d = length(vUv), a;
        if (vR.y < .5) { a = smoothstep(.55, .93, d) * smoothstep(1., .93, d) * (1.-vR.x) + (1.-smoothstep(0., 1., d)) * .35 * (1.-vR.x)*(1.-vR.x); }
        else if (vR.y < 1.5) { a = d > 1. ? 0. : .16 + .6*smoothstep(.93,.97,d) + .3*step(d, vR.x); }
        else { vec2 b = abs(vUv); a = .14 + .5*smoothstep(.9,.98,b.x) + .3*step(vUv.y*.5+.5, vR.x); }
        gl_FragColor = vec4(vC * a, 1.); }` });
    const rg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.rA = new THREE.InstancedBufferAttribute(new Float32Array(R_MAX * 4), 4); rg.setAttribute('aR', this.rA);
    this.rings = new THREE.InstancedMesh(rg, ringMat(), R_MAX); this.rings.frustumCulled = false; this.rings.renderOrder = 4; for (let i = 0; i < R_MAX; i++) { this.rings.setMatrixAt(i, ZERO); this.rings.setColorAt(i, c); } scene.add(this.rings);
    this.rg = Array.from({ length: R_MAX }, () => ({ l: 0 })); this.ri = 0;
    // --- пятна на полу ---
    this.splats = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: `varying vec2 vUv; varying vec3 vC; varying float vS; void main(){ vUv = uv*2.-1.; vC = instanceColor; vS = float(gl_InstanceID); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }`,
      // клякса с неровным краем: радиус зависит от угла, внутри — брызги
      fragmentShader: `varying vec2 vUv; varying vec3 vC; varying float vS; void main(){ float a = atan(vUv.y, vUv.x), d = length(vUv); float r = .66 + .07*sin(a*2.+vS) + .06*sin(a*3.+vS*2.3) + .035*sin(a*7.+vS*4.1); float k = 1.-smoothstep(r-.16, r, d); vec2 q = vUv*4.5 + vS; vec2 c = fract(q)-.5; k = max(k, (1.-smoothstep(.1,.24,length(c)))*step(d,.95)*step(.82, fract(sin(dot(floor(q),vec2(12.9,78.2)))*43758.))); gl_FragColor = vec4(vC*(.75+.5*smoothstep(r-.3,r-.1,d)), k*.5);
        #include <colorspace_fragment>
      }` }), S_MAX);
    this.splats.frustumCulled = false;  for (let i = 0; i < S_MAX; i++) { this.splats.setMatrixAt(i, ZERO); this.splats.setColorAt(i, c); } scene.add(this.splats);
    this.sp = Array.from({ length: S_MAX }, () => ({ l: 0 })); this.si = 0;
    // --- вспышки света ---
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 14, 1.6); scene.add(l); return { l, t: 0, d: 1, p: 0 }; }); this.li = 0;
    this.texts = []; 
  }
  reset() {
    for (const a of [this.parts, this.deb, this.bm, this.rg, this.sp]) for (const o of a) { if (o.l > 0) o.l = 1e-6; } for (const l of this.lights) l.t = 0; this.texts.length = 0; this.shake = 0;
  }
  p(x, y, z, vx, vy, vz, col, size, life, { drag = 2, grav = 0, k = 1 } = {}) {
    if (this.low && Math.random() < .5) return; const o = this.parts[this.pi = (this.pi + 1) % P_MAX]; c.set(col).multiplyScalar(k);
    o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.r = c.r; o.g = c.g; o.b = c.b; o.s = size; o.l = o.L = life; o.d = drag; o.gr = grav;
  }
  burst(x, y, z, n, col, { speed = 5, size = .3, life = .5, up = 2, grav = 6, k = 2 } = {}) { for (let i = 0; i < n; i++) { const a = rand(TAU), s = rand(.3, 1) * speed; this.p(x, y, z, Math.cos(a) * s, rand(.2, 1) * up, Math.sin(a) * s, col, size * rand(.6, 1.2), life * rand(.6, 1.2), { grav, k }); } }
  chunks(x, y, z, n, col, speed = 4, size = 1) {
    if (this.low) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const j = this.di = (this.di + 1) % D_MAX, o = this.deb[j], a = rand(TAU), s = rand(.3, 1) * speed; o.x = x + rand(-.3, .3); o.y = y; o.z = z + rand(-.3, .3); o.vx = Math.cos(a) * s; o.vz = Math.sin(a) * s; o.vy = rand(2, 6); o.a = rand(TAU); o.w = rand(-12, 12); o.s = size * rand(.5, 1.3); o.l = o.L = rand(.7, 1.3); this.debris.setColorAt(j, c.set(col).multiplyScalar(rand(.7, 1.1))); } this.debris.instanceColor.needsUpdate = true;
  }
  beam(x0, y0, z0, x1, y1, z1, col, w = .08, life = .12, k = 3) { const i = this.bi = (this.bi + 1) % B_MAX, o = this.bm[i]; Object.assign(o, { x0, y0, z0, x1, y1, z1, w, l: life, L: life }); this.beams.setColorAt(i, c.set(col).multiplyScalar(k)); this.beams.instanceColor.needsUpdate = true; }
  bolt(x0, y0, z0, x1, y1, z1, col, w = .09, life = .16) {
    const n = Math.max(3, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .8)); let px = x0, py = y0, pz = z0;
    for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : .38, X = x0 + (x1 - x0) * t + rand(-j, j), Y = y0 + (y1 - y0) * t + rand(-j, j), Z = z0 + (z1 - z0) * t + rand(-j, j); this.beam(px, py, pz, X, Y, Z, col, w, life); px = X; py = Y; pz = Z; }
  }
  ring(x, z, r, col, life = .45, k = 1.6, y = .3) { const i = this.ri = (this.ri + 1) % R_MAX; Object.assign(this.rg[i], { x, y, z, r, l: life, L: life, t: 0, a: 0, len: 0 }); this.rings.setColorAt(i, c.set(col).multiplyScalar(k)); this.rings.instanceColor.needsUpdate = true; }
  warnCircle(x, z, r, life) { const i = this.ri = (this.ri + 1) % R_MAX; Object.assign(this.rg[i], { x, y: .25, z, r, l: life, L: life, t: 1, a: 0, len: 0 }); this.rings.setColorAt(i, c.set(0xff2a2a)); this.rings.instanceColor.needsUpdate = true; }
  warnLine(x, z, a, w, len, life) { const i = this.ri = (this.ri + 1) % R_MAX; Object.assign(this.rg[i], { x: x + Math.sin(a) * len / 2, y: .25, z: z + Math.cos(a) * len / 2, r: w, l: life, L: life, t: 2, a, len }); this.rings.setColorAt(i, c.set(0xff2a2a)); this.rings.instanceColor.needsUpdate = true; }
  splat(x, z, r, col, dark = .35) { const i = this.si = (this.si + 1) % S_MAX, o = this.sp[i]; o.l = o.L = 22; o.x = x; o.z = z; o.r = r; o.a = rand(TAU); o.y = .085 + (i % 40) * .0012; this.splats.setColorAt(i, c.set(col).multiplyScalar(dark)); this.splats.instanceColor.needsUpdate = true; o.n = 1; }
  light(x, y, z, col, power, dur = .25) { const o = this.lights[this.li = (this.li + 1) % 3]; o.l.position.set(x, y, z); o.l.color.set(col); o.t = o.d = dur; o.p = power; }
  explosion(x, z, r, col = 0xff8a2e) {
    // чем больше взрывов подряд, тем скромнее каждый: экран не засвечивается
    this.heat = Math.min(8, (this.heat || 0) + 1); const q = 1 / (1 + this.heat * .28);
    this.burst(x, .8, z, Math.ceil(26 * q), col, { speed: r * 3.4, size: .62, life: .42, up: 6, grav: 4, k: 1.25 }); this.burst(x, .6, z, Math.ceil(10 * q), 0xffd890, { speed: r * 2, size: .95, life: .22, up: 3, grav: 0, k: 1.3 * q + .2 });
    for (let i = 0; i < 9 * q; i++) this.p(x + rand(-r, r) * .4, .6, z + rand(-r, r) * .4, rand(-1, 1), rand(1, 3), rand(-1, 1), 0x6a4a3a, r * .75, rand(.5, .9), { k: .35 });
    this.ring(x, z, r * 1.15, col, .32, .35 + .8 * q); this.light(x, 2, z, col, 90 * q + 14, .24); this.splat(x, z, r * .7, 0x120c10, .5); this.chunks(x, .4, z, 6, 0x5a5478, r * 2);
    this.shake = Math.min(.9, this.shake + .16 * q * r / 2.7);
  }
  text(x, y, z, s, col = '#fff', size = 15, life = .7) { if (this.texts.length > 90) this.texts.shift(); this.texts.push({ x: x + rand(-.3, .3), y, z, s: String(s), col, size, l: life, L: life }); }

  update(dt) {
    const { pp, pc, ps } = this;
    for (let i = 0; i < P_MAX; i++) { const o = this.parts[i]; if (o.l <= 0) continue; o.l -= dt; if (o.l <= 0) { ps[i] = 0; continue; } const f = Math.exp(-o.d * dt); o.vx *= f; o.vz *= f; o.vy = o.vy * f - o.gr * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < .08) { o.y = .08; o.vy *= -.4; } const t = o.l / o.L, a = t < .7 ? t / .7 : 1; pp[i * 3] = o.x; pp[i * 3 + 1] = o.y; pp[i * 3 + 2] = o.z; pc[i * 3] = o.r * a; pc[i * 3 + 1] = o.g * a * (.55 + .45 * t); pc[i * 3 + 2] = o.b * a; ps[i] = o.s * (.55 + .45 * t); }
    const at = this.points.geometry.attributes; at.position.needsUpdate = at.aCol.needsUpdate = at.aSize.needsUpdate = true;
    for (let i = 0; i < D_MAX; i++) { const o = this.deb[i]; if (o.l <= 0) continue; o.l -= dt; if (o.l <= 0) { this.debris.setMatrixAt(i, ZERO); continue; } o.vy -= 16 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < .1) { o.y = .1; o.vy *= -.35; o.vx *= .6; o.vz *= .6; o.w *= .5; } o.a += o.w * dt; const s = o.s * Math.min(1, o.l / o.L * 3); this.debris.setMatrixAt(i, m4.compose(v3.set(o.x, o.y, o.z), q.setFromEuler(e3.set(o.a, o.a * .7, 0)), sc.set(s, s, s))); }
    this.debris.instanceMatrix.needsUpdate = true;
    const zAx = FX.Z || (FX.Z = new THREE.Vector3(0, 0, 1)), dir = FX.D || (FX.D = new THREE.Vector3());
    for (let i = 0; i < B_MAX; i++) { const o = this.bm[i]; if (o.l <= 0) continue; o.l -= dt; if (o.l <= 0) { this.beams.setMatrixAt(i, ZERO); continue; } dir.set(o.x1 - o.x0, o.y1 - o.y0, o.z1 - o.z0); const len = dir.length() || .001, w = o.w * (o.l / o.L); q.setFromUnitVectors(zAx, dir.divideScalar(len)); this.beams.setMatrixAt(i, m4.compose(v3.set((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2), q, sc.set(w, w, len))); }
    this.beams.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < R_MAX; i++) { const o = this.rg[i]; if (o.l <= 0) continue; o.l -= dt; if (o.l <= 0) { this.rings.setMatrixAt(i, ZERO); continue; } const t = 1 - o.l / o.L, r = o.t ? o.r : o.r * (1 - Math.pow(1 - t, 3)); this.rA.setXYZW(i, t, o.t, 0, 0); this.rings.setMatrixAt(i, m4.compose(v3.set(o.x, o.y, o.z), q.setFromEuler(e3.set(0, o.a + (o.t === 2 ? Math.PI : 0), 0)), sc.set(o.t === 2 ? o.r * 2 : r * 2, 1, o.t === 2 ? o.len : r * 2))); }
    this.rings.instanceMatrix.needsUpdate = this.rA.needsUpdate = true;
    let sd = false; for (let i = 0; i < S_MAX; i++) { const o = this.sp[i]; if (o.l <= 0) continue; o.l -= dt; const age = o.L - o.l; if (o.l > 3 && age > .4 && !o.n) continue; o.n = 0; sd = true; const s = o.l <= 0 ? 0 : o.r * Math.min(1, .4 + age * 3) * Math.min(1, o.l / 3); this.splats.setMatrixAt(i, m4.compose(v3.set(o.x, o.y, o.z), q.setFromEuler(e3.set(0, o.a, 0)), sc.set(s, 1, s))); }
    if (sd) this.splats.instanceMatrix.needsUpdate = true;
    for (const o of this.lights) { o.t = Math.max(0, o.t - dt); o.l.intensity = o.p * (o.t / o.d) ** 2; }
    this.shake = Math.max(0, this.shake - dt * 2.2); this.heat = Math.max(0, (this.heat || 0) - dt * 5);
    for (let i = this.texts.length - 1; i >= 0; i--) { const t = this.texts[i]; t.l -= dt; t.y += dt * 1.8; if (t.l <= 0) this.texts.splice(i, 1); }
  }
  drawTexts(ctx, cam, w, h) {
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const t of this.texts) { v3.set(t.x, t.y, t.z).project(cam); const a = clamp(t.l / t.L * 2, 0, 1), pop = 1 + Math.max(0, t.l / t.L - .8) * 2; ctx.globalAlpha = a; ctx.font = `${t.size * pop}px "Russo One"`; const X = (v3.x * .5 + .5) * w, Y = (.5 - v3.y * .5) * h; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(8,6,16,.85)'; ctx.strokeText(t.s, X, Y); ctx.fillStyle = t.col; ctx.fillText(t.s, X, Y); }
    ctx.globalAlpha = 1;
  }
}
