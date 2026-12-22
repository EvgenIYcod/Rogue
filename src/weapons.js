// Автоматическое оружие героя.
import * as THREE from 'three';
import { WEAPONS } from './data.js';
import { G as GEO } from './models.js';
import { rand, TAU, angDiff } from './util.js';
import { toCell } from './world.js';

export class Weapons {
  constructor(game, propMat) {
    this.g = game; this.bullets = []; this.nades = []; const s = game.scene;
    this.bMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.07, .6, 2, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, color: new THREE.Color(4.2, 2.3, .6) }), 260); this.bMesh.frustumCulled = false; this.bMesh.count = 0; s.add(this.bMesh);
    this.nMesh = game.instanced(GEO.grenade(), propMat, 48); this.sMesh = game.instanced(GEO.saw(), propMat, 16);
    this.sawA = 0; this.sawTrail = 0;
  }
  reset() { this.bullets.length = this.nades.length = 0; }
  // параметры оружия на текущем уровне
  st(w) { const d = WEAPONS[w.id], o = {}; if (w.ov) return d.ov; for (const k of ['dmg', 'cd', 'count', 'pierce', 'radius', 'range', 'arc', 'on', 'off', 'spin', 'slow']) if (d[k]) o[k] = d[k][w.lvl - 1]; return o; }
  target(range, rnd) { const g = this.g; let best = null, bd = 1e9; const c = []; g.en.query(g.p.x, g.p.z, range, (e, d2) => { if (!e.los && e.type !== 'boss') return; if (rnd) c.push(e); if (d2 < bd) { bd = d2; best = e; } }); return rnd && c.length ? c[(rand() * c.length) | 0] : best; }

  update(dt) {
    const g = this.g, p = g.p, fx = g.fx, en = g.en, S = g.stats; const tgt = this.target(13); g.aim = tgt;
    for (const w of g.weapons) {
      const s = this.st(w); w.t = (w.t ?? .4) - dt;
      if (w.id === 'rifle' && w.t <= 0 && tgt) {
        w.t = s.cd * S.haste; const a = Math.atan2(tgt.x - p.x, tgt.z - p.z), n = s.count, sp = w.ov ? .13 : .1, mx = p.x + Math.sin(p.a) * 1.25 - Math.cos(p.a) * -.3, mz = p.z + Math.cos(p.a) * 1.25 + Math.sin(p.a) * -.3;
        for (let i = 0; i < n; i++) { const b = a + (i - (n - 1) / 2) * sp + rand(-.03, .03); this.bullets.push({ x: p.x + Math.sin(b) * .7, z: p.z + Math.cos(b) * .7, vx: Math.sin(b) * 27, vz: Math.cos(b) * 27, a: b, l: .62, dmg: s.dmg, pr: s.pierce, hits: null }); }
        fx.p(mx, .95, mz, 0, 0, 0, 0xffc25a, 1.3, .07, { k: 2.4 }); if (rand() < .5) fx.light(mx, 1.4, mz, 0xffb04a, 22, .07); p.recoil = 1; g.audio.play('shot');
      }
      if (w.id === 'grenade' && w.t <= 0 && tgt) {
        w.t = s.cd * S.haste; for (let i = 0; i < s.count; i++) { const e = i ? this.target(12, true) : tgt; if (!e) break; const T = .55 + rand(.15); this.nades.push({ x0: p.x, z0: p.z, x1: e.x + e.vx * T * .7 + rand(-.6, .6), z1: e.z + e.vz * T * .7 + rand(-.6, .6), t: 0, T, r: s.radius * S.area, dmg: s.dmg, ov: w.ov, h: 3.2 }); } g.audio.play('thump');
      }
      if (w.id === 'tesla' && w.t <= 0) {
        const f = this.target(9.5 * S.area, true); if (f) {
          w.t = s.cd * S.haste; let fxx = p.x, fz = p.z, fy = 1.3, e = f; const used = new Set();
          for (let i = 0; i < s.count && e; i++) { used.add(e.id); const y = .7 * e.scale; fx.bolt(fxx, fy, fz, e.x, y, e.z, w.ov ? 0xb08aff : 0x6ac8ff, w.ov ? .13 : .1, .17); fx.burst(e.x, y, e.z, 3, 0x8ad8ff, { speed: 3, size: .45, life: .2 }); if (w.ov && e.type !== 'boss') { e.slow = .5; e.slowK = .1; } const l = e; en.hit(e, s.dmg, { src: 'tesla' }); let nb = null, bd = 1e9; en.query(l.x, l.z, 4.6 * S.area, (o, d) => { if (!used.has(o.id) && d < bd) { bd = d; nb = o; } }); fxx = l.x; fz = l.z; fy = y; e = nb; }
          fx.light(f.x, 2, f.z, 0x6ac8ff, 50, .14); g.audio.play('zap');
        }
      }
      if (w.id === 'flame') {
        // цикл: струя → пауза
        w.on = w.on ?? false; if (!w.on && w.t <= 0 && tgt) { w.on = true; w.t = s.on; w.a = Math.atan2(tgt.x - p.x, tgt.z - p.z); w.tick = 0; } else if (w.on && w.t <= 0 && s.off) { w.on = false; w.t = s.off * S.haste; }
        if (w.on && (tgt || !w.ov)) {
          const near = this.target(s.range * S.area + 2) || tgt; if (near) w.a += angDiff(w.a, Math.atan2(near.x - p.x, near.z - p.z)) * Math.min(1, dt * 7);
          const R = s.range * S.area, col = w.ov ? [0x3a8aff, 0x9ad8ff] : [0xff5a1a, 0xffc04a];
          w.em = (w.em || 0) + dt * 95; while (w.em > 1) { w.em--; const b = w.a + rand(-1, 1) * s.arc * .85, v = R * 2.1 * rand(.7, 1.05), L = rand(.38, .5); fx.p(p.x + Math.sin(w.a) * 1, .9, p.z + Math.cos(w.a) * 1, Math.sin(b) * v, rand(-.4, 1.2), Math.cos(b) * v, rand() < .3 ? col[1] : col[0], rand(.8, 1.6), L, { drag: 1.6, grav: -2, k: .75 }); }
          w.tick -= dt; if (w.tick <= 0) { w.tick = .12; en.query(p.x, p.z, R, (e) => { const d = Math.atan2(e.x - p.x, e.z - p.z), ds = Math.hypot(e.x - p.x, e.z - p.z); if (Math.abs(angDiff(w.a, d)) < s.arc + e.r / Math.max(1, ds) && (e.los || e.type === 'boss')) { e.burn = 2; e.burnD = s.dmg * .9; en.hit(e, s.dmg, { dot: true, src: 'flame', quiet: rand() < .65 }); } }); if (rand() < .5) fx.light(p.x + Math.sin(w.a) * 3, 1.6, p.z + Math.cos(w.a) * 3, col[0], 28, .2); g.audio.play('flame'); }
        }
      }
      if (w.id === 'cryo' && w.t <= 0 && this.target(s.radius * S.area)) {
        w.t = s.cd * S.haste; const R = s.radius * S.area; fx.ring(p.x, p.z, R * 1.08, 0x6ae0ff, .5, .85); fx.light(p.x, 2, p.z, 0x6ae0ff, 90, .35); g.audio.play('frost');
        for (let i = 0; i < 46; i++) { const a = i / 46 * TAU, v = R * 2.2; fx.p(p.x + Math.sin(a), .4, p.z + Math.cos(a), Math.sin(a) * v, rand(.5, 2.5), Math.cos(a) * v, rand() < .4 ? 0xffffff : 0x7ae8ff, rand(.3, .8), rand(.45, .75), { drag: 2, k: 1.2 }); }
        en.query(p.x, p.z, R, (e) => { const d = Math.hypot(e.x - p.x, e.z - p.z) || 1; e.slow = 2.6; e.slowK = Math.min(s.slow || .3, 1); if (s.slow === 0) e.freeze = e.elite ? .8 : 1.7; en.hit(e, s.dmg, { kb: 7, kx: (e.x - p.x) / d, kz: (e.z - p.z) / d, src: 'cryo' }); });
      }
    }
    // пули
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]; let dead = false; const steps = Math.ceil(dt * 27 / .5);
      for (let k = 0; k < steps && !dead; k++) {
        b.x += b.vx * dt / steps; b.z += b.vz * dt / steps;
        if (g.world.isSolid(b.x, b.z)) { dead = true; fx.burst(b.x, .9, b.z, 4, 0xffc25a, { speed: 3, size: .25, life: .2 }); break; }
        en.query(b.x, b.z, .18, (e) => { if (b.hits && b.hits.includes(e.id)) return; en.hit(e, b.dmg, { kb: 2.6, kx: Math.sin(b.a), kz: Math.cos(b.a), src: 'rifle' }); fx.burst(b.x, .9, b.z, 3, e.d.gore, { speed: 3.5, size: .28, life: .25 }); if (b.pr-- <= 0) { dead = true; return false; } (b.hits ||= []).push(e.id); });
      }
      b.l -= dt; if (dead || b.l <= 0) { this.bullets[i] = this.bullets[this.bullets.length - 1]; this.bullets.pop(); }
    }
    // гранаты
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const n = this.nades[i]; n.t += dt; const k = Math.min(1, n.t / n.T); n.x = n.x0 + (n.x1 - n.x0) * k; n.z = n.z0 + (n.z1 - n.z0) * k; n.y = .5 + Math.sin(k * Math.PI) * n.h; if (rand() < .6) fx.p(n.x, n.y, n.z, 0, .4, 0, 0xff8a3a, .35, .3, { k: .8 });
      if (k < 1) continue; this.nades[i] = this.nades[this.nades.length - 1]; this.nades.pop(); this.explode(n.x, n.z, n.r, n.dmg, 'grenade');
      if (n.ov) { for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) g.breakWall(toCell(n.x) + x, toCell(n.z) + y, true); for (let j = 0; j < 4; j++) { const a = j / 4 * TAU + rand(.8), d = rand(2, 3.4); this.nades.push({ x0: n.x, z0: n.z, x1: n.x + Math.cos(a) * d, z1: n.z + Math.sin(a) * d, t: 0, T: .32, r: n.r * .55, dmg: n.dmg * .45, h: 1.4 }); } }
    }
    // пилы
    const sw = g.weapons.find((w) => w.id === 'saw'); this.saws = [];
    if (sw) {
      const s = this.st(sw), R = s.radius * S.area; this.sawA += s.spin * dt / S.haste ** .5;
      for (let i = 0; i < s.count; i++) { const outer = sw.ov && i >= 4, n = sw.ov ? (outer ? 5 : 4) : s.count, a = (outer ? -.8 : 1) * this.sawA + (outer ? i - 4 : i) / n * TAU, r = outer ? R * 1.65 : R, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; this.saws.push([x, z]); if (rand() < (sw.ov ? .6 : .25)) fx.p(x, .8, z, rand(-1, 1), .4, rand(-1, 1), sw.ov ? 0xff6a2a : 0xcfe4ff, sw.ov ? .6 : .3, .25, { k: 1 }); en.query(x, z, .55 * S.area, (e) => { if (e.sawT > 0) return; e.sawT = .32; const d = Math.hypot(e.x - p.x, e.z - p.z) || 1; en.hit(e, s.dmg, { kb: 4.5, kx: (e.x - p.x) / d, kz: (e.z - p.z) / d, src: 'saw' }); fx.burst(x, .8, z, 3, 0xffe0a0, { speed: 5, size: .22, life: .2 }); g.audio.play('saw'); }); }
    }
  }
  explode(x, z, r, dmg, src) { const g = this.g; g.fx.explosion(x, z, r); g.audio.play('boom'); g.en.query(x, z, r, (e) => { const d = Math.hypot(e.x - x, e.z - z) || 1; g.en.hit(e, dmg, { kb: 9, kx: (e.x - x) / d, kz: (e.z - z) / d, src }); }); }

  render() {
    const m4 = this.m4 || (this.m4 = new THREE.Matrix4()), t = performance.now() * .001;
    this.bMesh.count = Math.min(260, this.bullets.length); for (let i = 0; i < this.bMesh.count; i++) { const b = this.bullets[i]; this.bMesh.setMatrixAt(i, m4.makeRotationY(b.a).setPosition(b.x, .95, b.z)); } this.bMesh.instanceMatrix.needsUpdate = true;
    this.nMesh.count = Math.min(48, this.nades.length); for (let i = 0; i < this.nMesh.count; i++) { const n = this.nades[i]; this.nMesh.setMatrixAt(i, m4.makeRotationX(n.t * 12).setPosition(n.x ?? n.x0, n.y ?? 1, n.z ?? n.z0)); } this.nMesh.instanceMatrix.needsUpdate = true;
    const sw = this.saws || [], ar = this.g.stats.area || 1; this.sMesh.count = Math.min(16, sw.length); for (let i = 0; i < this.sMesh.count; i++) { this.sMesh.setMatrixAt(i, m4.makeRotationY(t * 22 + i).scale(new THREE.Vector3(1.15 * ar, 1, 1.15 * ar)).setPosition(sw[i][0], .8, sw[i][1])); } this.sMesh.instanceMatrix.needsUpdate = true;
  }
}
