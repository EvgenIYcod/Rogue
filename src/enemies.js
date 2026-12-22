// Жуки: появление, ИИ, столкновения, отрисовка инстансами.
import * as THREE from 'three';
import { ENEMIES } from './data.js';
import { buildEnemyGeo } from './models.js';
import { CELL, N, HALF, toCell } from './world.js';
import { rand, clamp, angDiff, TAU, lerp } from './util.js';

const BUCKETS = N * N;
let uid = 1;
const dirv = { x: 0, z: 0 };

export class Enemies {
  constructor(game, mat) {
    this.g = game; this.list = []; this.head = new Int32Array(BUCKETS).fill(-1); this.next = new Int32Array(1200); this.mesh = {}; this.frame = 0;
    for (const k in ENEMIES) {
      const m = new THREE.InstancedMesh(buildEnemyGeo(k), mat, ENEMIES[k].cap); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
      m.fx = new THREE.InstancedBufferAttribute(new Float32Array(ENEMIES[k].cap * 4), 4); m.geometry.setAttribute('aFx', m.fx); game.scene.add(m); this.mesh[k] = m;
    }
    // кислотные снаряды
    this.shots = []; this.shotMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.24, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 160); this.shotMesh.frustumCulled = false; this.shotMesh.count = 0; this.shotMesh.setColorAt(0, new THREE.Color(1, 1, 1)); game.scene.add(this.shotMesh);
    this.count = {};
  }
  reset() { this.list.length = 0; this.shots.length = 0; this.boss = null; this.count = {}; }
  spawn(type, x, z, elite = false) {
    const d = ENEMIES[type]; if ((this.count[type] || 0) >= d.cap) return null;
    const m = this.g.time / 60, hpK = type === 'boss' ? 1 : 1 + m * .2 + m * m * .058;
    const e = { id: uid++, type, d, x, z, vx: 0, vz: 0, kx: 0, kz: 0, a: rand(TAU), hp: d.hp * hpK * (elite ? 11 : 1), r: d.r * (elite ? 1.45 : 1), scale: d.scale * (elite ? 1.65 : rand(.92, 1.1)), speed: d.speed * rand(.9, 1.1) * (elite ? .92 : 1) * (1 + m * .012), dmg: d.dmg * (1 + m * .05) * (elite ? 1.4 : 1), elite, ph: rand(TAU), flash: 0, slow: 0, slowK: 1, freeze: 0, burn: 0, burnD: 0, burnT: 0, sawT: 0, atk: 0, cd: rand(.5, 2.5), fuse: 0, born: 0, los: false, state: 'chase', st: 3, dead: false, dumb: rand(-.35, .35) };
    e.maxHp = e.hp; this.count[type] = (this.count[type] || 0) + 1; this.list.push(e); if (type === 'boss') this.boss = e; return e;
  }
  rehash() { this.head.fill(-1); const L = this.list; for (let i = 0; i < L.length; i++) { const e = L[i], b = clamp(toCell(e.z), 0, N - 1) * N + clamp(toCell(e.x), 0, N - 1); this.next[i] = this.head[b]; this.head[b] = i; } }
  // вызывает fn(e, d2) для врагов, касающихся круга
  query(x, z, r, fn) {
    const R = r + 1.0, x0 = clamp(toCell(x - R), 0, N - 1), x1 = clamp(toCell(x + R), 0, N - 1), z0 = clamp(toCell(z - R), 0, N - 1), z1 = clamp(toCell(z + R), 0, N - 1), b = this.boss;
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) for (let i = this.head[cz * N + cx]; i >= 0; i = this.next[i]) { const e = this.list[i]; if (!e || e.dead || e === b) continue; const dx = e.x - x, dz = e.z - z, d2 = dx * dx + dz * dz, rr = r + e.r; if (d2 < rr * rr && fn(e, d2) === false) return; }
    if (b && !b.dead) { const dx = b.x - x, dz = b.z - z, d2 = dx * dx + dz * dz, rr = r + b.r; if (d2 < rr * rr) fn(b, d2); }
  }
  hit(e, dmg, o = {}) {
    if (e.dead || e.born < .15) return; const g = this.g; let crit = false;
    dmg *= g.stats.might; if (e.freeze > 0 && g.has('cryo')?.ov) dmg *= 1.5;
    if (!o.dot && rand() < g.stats.crit) { crit = true; dmg *= 2; }
    dmg *= rand(.9, 1.1); e.hp -= dmg; e.flash = o.dot ? Math.max(e.flash, .35) : 1; g.dmgDone += dmg;
    if (o.src) g.dmgBy[o.src] = (g.dmgBy[o.src] || 0) + dmg;
    if (o.kb) { const k = o.kb / e.d.mass / (e.elite ? 3 : 1); e.kx += o.kx * k; e.kz += o.kz * k; }
    if (!o.quiet) g.fx.text(e.x, 1.4 * e.scale, e.z, Math.max(1, Math.round(dmg)), crit ? '#ffd34a' : o.dot ? '#ff9a5a' : '#ffffff', crit ? 21 : 14, crit ? .85 : .6);
    if (!o.dot) g.audio.play('hit');
    if (e.hp <= 0) this.kill(e);
  }
  kill(e, silent) {
    if (e.dead) return; e.dead = true; const g = this.g, fx = g.fx; if (silent) return;
    g.kills++; fx.splat(e.x, e.z, e.r * rand(1.1, 1.7), e.d.gore, .3); fx.chunks(e.x, .5, e.z, e.type === 'swarmer' ? 4 : e.type === 'guard' ? 14 : 7, e.d.gore, 4.5, e.scale * (e.type === 'swarmer' ? .7 : 1)); fx.burst(e.x, .6, e.z, 5, e.d.gore, { speed: 4, size: .4, life: .35, k: 1.3 });
    g.audio.play(e.type === 'guard' || e.elite ? 'crunch' : 'squish');
    if (e.type === 'boss') return g.onBossDead(e);
    if (e.type === 'exploder') this.blast(e, .75);
    if (e.elite) { g.drop('chest', e.x, e.z); for (let i = 0; i < 8; i++) g.drop('xp', e.x + rand(-1.5, 1.5), e.z + rand(-1.5, 1.5), 5); fx.explosion(e.x, e.z, 3, e.d.gore); return; }
    if (rand() < .92) g.drop('xp', e.x, e.z, e.d.xp);
    const r = rand(); if (r < .0045) g.drop('magnet', e.x, e.z); else if (r < .0095) g.drop('bomb', e.x, e.z); else if (r < .017) g.drop('heal', e.x, e.z, 20); else if (r < .05) g.drop('gold', e.x, e.z, 1);
  }
  blast(e, k = 1) {
    const g = this.g, r = 2.7 * (e.elite ? 1.5 : 1); g.fx.explosion(e.x, e.z, r, 0xff7a1e); g.audio.play('boom');
    this.query(e.x, e.z, r, (o) => { if (o !== e) this.hit(o, 24, { quiet: true, kb: 5, kx: Math.sign(o.x - e.x), kz: Math.sign(o.z - e.z) }); });
    if (Math.hypot(g.p.x - e.x, g.p.z - e.z) < r + .3) g.hurt(e.dmg * k);
  }
  shoot(x, z, a, sp, dmg, big = 1) { if (this.shots.length < 160) this.shots.push({ x, z, y: 1, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, l: 4, dmg, s: big }); }

  update(dt) {
    const g = this.g, L = this.list, w = g.world, p = g.p; this.frame++;
    // удаляем мёртвых
    for (let i = L.length - 1; i >= 0; i--) if (L[i].dead) { this.count[L[i].type]--; if (L[i] === this.boss) this.boss = null; L[i] = L[L.length - 1]; L.pop(); }
    this.rehash();
    for (let i = 0; i < L.length; i++) {
      const e = L[i]; if (e.dead) continue; e.born += dt; e.flash = Math.max(0, e.flash - dt * 7); e.slow -= dt; e.freeze -= dt; e.atk -= dt; e.sawT -= dt; e.cd -= dt;
      if (e.burn > 0) { e.burn -= dt; e.burnT -= dt; if (e.burnT <= 0) { e.burnT = .4; this.hit(e, e.burnD, { dot: true, src: 'flame' }); if (rand() < .6) g.fx.p(e.x, .8, e.z, 0, 2.2, 0, g.has('flame')?.ov ? 0x4aa0ff : 0xff7a2a, .6, .35, { k: 1.5 }); if (e.dead) continue; } }
      const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || .001; e.dist = dist;
      if ((this.frame + e.id) % 7 === 0) e.los = dist < 26 && w.los(e.x, e.z, p.x, p.z);
      if (e.type === 'boss') { this.boss = e; this.bossAI(e, dt, dx, dz, dist); }
      else {
        // далеко отставших переносим вперёд
        if (dist > 46) { const s = w.findSpot(p.x, p.z, 21, 27); if (s) { e.x = s.x; e.z = s.z; } continue; }
        let sp = e.speed; if (e.freeze > 0) sp = 0; else if (e.slow > 0) sp *= e.slowK;
        if (e.los || dist < 1.6) { dirv.x = dx / dist; dirv.z = dz / dist; const s = clamp((dist - 3) / 8, 0, 1) * e.dumb; const tx = dirv.x; dirv.x += -dirv.z * s; dirv.z += tx * s; } else w.flowDir(e.x, e.z, dirv);
        if (e.type === 'spitter' && e.los && e.freeze <= 0) {
          if (dist < 9.5) sp = 0; if (dist < 5) { dirv.x *= -1; dirv.z *= -1; sp = e.speed * .7; }
          if (dist < 12 && e.cd <= 0) { e.cd = rand(2.2, 3.2); const a = Math.atan2(dx, dz); for (let k = e.elite ? -2 : 0; k <= (e.elite ? 2 : 0); k++) this.shoot(e.x + Math.sin(a) * .9, e.z + Math.cos(a) * .9, a + k * .22, 8.5, e.dmg, e.elite ? 1.4 : 1); g.audio.play('spit'); g.fx.burst(e.x + Math.sin(a), 1, e.z + Math.cos(a), 5, 0xa8ff3a, { size: .35, life: .3, speed: 3 }); }
        }
        if (e.type === 'exploder') { if (e.fuse > 0) { sp *= .35; e.fuse -= dt; e.flash = Math.max(e.flash, Math.sin(e.fuse * 40) * .5 + .5); if (e.fuse <= 0) { e.dead = true; g.kills++; this.blast(e); continue; } } else if (dist < 1.9 && e.freeze <= 0) { e.fuse = .55; g.audio.play('fuse'); } }
        const ac = 1 - Math.exp(-9 * dt); e.vx += (dirv.x * sp - e.vx) * ac; e.vz += (dirv.z * sp - e.vz) * ac;
        // расталкивание соседей
        const cx = clamp(toCell(e.x), 1, N - 2), cz = clamp(toCell(e.z), 1, N - 2); let px = 0, pz = 0;
        for (let y = cz - 1; y <= cz + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) for (let j = this.head[y * N + x]; j >= 0; j = this.next[j]) { if (j === i) continue; const o = L[j]; const ax = e.x - o.x, az = e.z - o.z, rr = e.r + o.r, d2 = ax * ax + az * az; if (d2 >= rr * rr || d2 < 1e-6) continue; const d = Math.sqrt(d2), f = (rr - d) / d * (o.d.mass / (o.d.mass + e.d.mass)); px += ax * f; pz += az * f; }
        const pl = Math.hypot(px, pz), pm = 7 * dt; if (pl > pm) { px *= pm / pl; pz *= pm / pl; }
        const kd = Math.exp(-7 * dt); e.x += (e.vx + e.kx) * dt + px; e.z += (e.vz + e.kz) * dt + pz; e.kx *= kd; e.kz *= kd;
        w.collide(e, Math.min(e.r, .92));
        const mv = Math.hypot(e.vx, e.vz); e.ph += dt * mv * (e.type === 'swarmer' ? 5.5 : e.type === 'guard' ? 2.6 : 3.8) / e.scale;
        const ta = sp > .2 && !(e.type === 'spitter' && e.los) ? Math.atan2(e.vx, e.vz) : Math.atan2(dx, dz); if (e.freeze <= 0) e.a += angDiff(e.a, ta) * Math.min(1, dt * 9);
      }
      if (dist < e.r + .5 && e.atk <= 0 && e.freeze <= 0 && e.type !== 'exploder') { e.atk = .7; g.hurt(e.dmg); }
    }
    // снаряды врагов
    for (let i = this.shots.length - 1; i >= 0; i--) { const s = this.shots[i]; s.l -= dt; s.x += s.vx * dt; s.z += s.vz * dt; if (rand() < .5) g.fx.p(s.x, 1, s.z, 0, .3, 0, 0x8aff2a, .4 * s.s, .3, { k: .8 }); const hit = Math.hypot(s.x - p.x, s.z - p.z) < .42 + .2 * s.s && p.dash <= 0; if (hit) g.hurt(s.dmg); if (hit || s.l <= 0 || w.isSolid(s.x, s.z)) { g.fx.burst(s.x, 1, s.z, 8, 0xa8ff3a, { size: .35, life: .35, speed: 3 }); this.shots[i] = this.shots[this.shots.length - 1]; this.shots.pop(); } }
  }

  bossAI(b, dt, dx, dz, dist) {
    const g = this.g, w = g.world, fx = g.fx, a = Math.atan2(dx, dz), rage = b.hp < b.maxHp * .5; b.st -= dt; let sp = 0;
    const slowK = b.freeze > 0 ? .45 : b.slow > 0 ? .75 : 1;
    if (b.state === 'chase') {
      sp = b.speed * (rage ? 1.3 : 1) * slowK; b.a += angDiff(b.a, a) * Math.min(1, dt * 2.6);
      if (b.st <= 0) {
        const opts = dist < 6.5 ? ['slam', 'slam', 'nova', 'charge'] : ['charge', 'charge', 'nova', 'brood', 'spit']; let s; do s = opts[(rand() * opts.length) | 0]; while (s === b.last && rand() < .8); b.last = s; b.state = s; b.n = 0; b.fired = 0;
        if (s === 'charge') { b.st = b.T = rage ? .75 : .95; b.ca = a; fx.warnLine(b.x, b.z, a, 2.1, 19, b.st); g.audio.play('roar'); }
        if (s === 'slam') { b.st = b.T = .9; fx.warnCircle(b.x, b.z, 6.6, b.st); }
        if (s === 'nova') { b.st = rage ? 2.1 : 1.5; b.n = .45; g.audio.play('roar'); }
        if (s === 'spit') { b.st = 1.8; b.n = .3; } if (s === 'brood') { b.st = 1.2; b.n = .5; g.audio.play('roar'); }
      }
    } else if (b.state === 'charge') {
      b.a += angDiff(b.a, b.ca) * Math.min(1, dt * 12);
      if (b.st <= 0) { b.state = 'dash'; b.st = 1.05; g.audio.play('boom'); }
    } else if (b.state === 'dash') { b.vx = Math.sin(b.ca) * 18; b.vz = Math.cos(b.ca) * 18; b.x += b.vx * dt; b.z += b.vz * dt; fx.shake = Math.max(fx.shake, .22); fx.p(b.x + rand(-1, 1), .4, b.z + rand(-1, 1), 0, 2, 0, 0x8a7ab0, 1.6, .5, { k: .4 }); if (b.st <= 0) this.bossRest(b, rage); }
    else if (b.state === 'slam') { if (b.st <= 0) { fx.explosion(b.x, b.z, 6.4, 0xd04aff); g.audio.play('boom'); fx.shake = .9; if (dist < 6.9) g.hurt(b.dmg * 1.15); if (rage) for (let i = 0; i < 14; i++) this.shoot(b.x, b.z, i / 14 * TAU, 6.5, 13, 1.3); this.bossRest(b, rage); } }
    else if (b.state === 'nova') { b.n -= dt; if (b.n <= 0) { b.n = .42; const n = rage ? 18 : 14, o = b.fired++ * .17; for (let i = 0; i < n; i++) this.shoot(b.x, b.z, i / n * TAU + o, 7.5, 13, 1.35); g.audio.play('spit'); fx.ring(b.x, b.z, 3, 0xa8ff3a, .3); } if (b.st <= 0) this.bossRest(b, rage); }
    else if (b.state === 'spit') { b.a += angDiff(b.a, a) * dt * 5; b.n -= dt; if (b.n <= 0) { b.n = .16; this.shoot(b.x + Math.sin(b.a) * 3, b.z + Math.cos(b.a) * 3, b.a + rand(-.22, .22), 11, 12, 1.2); g.audio.play('spit'); } if (b.st <= 0) this.bossRest(b, rage); }
    else if (b.state === 'brood') { b.n -= dt; if (b.n <= 0) { b.n = 9; for (let i = 0; i < (rage ? 16 : 10); i++) { const q = rand(TAU), X = b.x + Math.cos(q) * 3, Z = b.z + Math.sin(q) * 3; if (w.isSolid(X, Z)) continue; const e = this.spawn('swarmer', X, Z); if (e) { e.kx = Math.cos(q) * 9; e.kz = Math.sin(q) * 9; } fx.burst(X, .4, Z, 5, 0xe04aff, { size: .5 }); } } if (b.st <= 0) this.bossRest(b, rage); }
    if (b.state !== 'dash') { if (b.los || dist < 4) { dirv.x = dx / dist; dirv.z = dz / dist; } else { dirv.x = dx / dist; dirv.z = dz / dist; } if (dist < 2.6) sp = 0; const k = 1 - Math.exp(-4 * dt); b.vx += (dirv.x * sp - b.vx) * k; b.vz += (dirv.z * sp - b.vz) * k; b.x += b.vx * dt; b.z += b.vz * dt; }
    b.kx = b.kz = 0; b.ph += dt * Math.hypot(b.vx, b.vz) * 1.15; b.x = clamp(b.x, -HALF + 19, HALF - 19); b.z = clamp(b.z, -HALF + 19, HALF - 19);
    // Хозяйка проламывает породу
    const cx = toCell(b.x), cz = toCell(b.z); for (let y = cz - 1; y <= cz + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) if (w.solid[y * N + x]) g.breakWall(x, y, false);
  }
  bossRest(b, rage) { b.state = 'chase'; b.st = rage ? rand(.9, 1.6) : rand(1.6, 2.6); }

  render() {
    const cnt = {}; for (const k in this.mesh) cnt[k] = 0;
    for (const e of this.list) {
      if (e.dead) continue; const m = this.mesh[e.type], i = cnt[e.type]++, M = m.instanceMatrix.array, F = m.fx.array, o = i * 16, c = Math.cos(e.a), s = Math.sin(e.a), up = Math.min(1, e.born / .35), S = e.scale * (.3 + .7 * up), pulse = e.fuse > 0 ? 1 + (.55 - e.fuse) * .5 : 1, X = S * pulse;
      const crouch = e.type === 'boss' ? (e.state === 'charge' || e.state === 'slam' ? .82 : 1) : 1;
      M[o] = c * X; M[o + 1] = 0; M[o + 2] = -s * X; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = X * crouch; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = s * X; M[o + 9] = 0; M[o + 10] = c * X; M[o + 11] = 0; M[o + 12] = e.x; M[o + 13] = (up - 1) * .8; M[o + 14] = e.z; M[o + 15] = 1;
      F[i * 4] = e.ph; F[i * 4 + 1] = e.flash * (e.type === 'boss' ? .35 : 1); F[i * 4 + 2] = e.freeze > 0 ? 1 : e.slow > 0 ? .55 : 0; F[i * 4 + 3] = e.elite ? 1 : 0;
    }
    for (const k in this.mesh) { const m = this.mesh[k]; m.count = cnt[k]; m.visible = cnt[k] > 0; if (cnt[k]) { m.instanceMatrix.needsUpdate = true; m.fx.needsUpdate = true; } }
    const sm = this.shotMesh, m4 = Enemies.M || (Enemies.M = new THREE.Matrix4()), col = Enemies.C || (Enemies.C = new THREE.Color(1.5, 3.4, .35)); sm.count = this.shots.length; this.shots.forEach((s, i) => { const k = s.s * (1 + Math.sin(s.l * 20) * .12); sm.setMatrixAt(i, m4.makeScale(k, k, k).setPosition(s.x, s.y, s.z)); sm.setColorAt(i, col); }); sm.instanceMatrix.needsUpdate = true; sm.instanceColor.needsUpdate = true;
  }
}
