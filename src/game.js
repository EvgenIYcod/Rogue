// Логика забега: герой, добыча, опыт, волны, босс, капсула.
import * as THREE from 'three';
import { World, toCell, toWorld, CELL, N, HALF, ROCK, GOLD, XPORE, HEAL } from './world.js';
import { Enemies } from './enemies.js';
import { Weapons } from './weapons.js';
import { FX } from './fx.js';
import { creatureMaterial, buildHero, buildPod, buildChest, G as GEO } from './models.js';
import { WEAPONS, PASSIVES, PASSIVE_MAX, MAX_WEAPONS, MAX_PASSIVES, META, SPAWN_TABLE, RUN_TIME, ELITE_TIMES, SWARM_TIMES, ESCAPE_TIME, xpNeed } from './data.js';
import { rand, irand, clamp, damp, angDiff, TAU, lerp, pick, smooth } from './util.js';

const PK_CAP = { xp: 520, gold: 160, heal: 40, magnet: 12, bomb: 12 };

export class Game {
  constructor(scene, audio, save) {
    this.scene = scene; this.audio = audio; this.save = save; this.ui = null; this.input = { x: 0, z: 0, dash: false };
    this.heroMat = creatureMaterial(); this.propMat = creatureMaterial(); const enemyMat = creatureMaterial();
    this.world = new World(scene, this.propMat); this.fx = new FX(scene, this.propMat); this.en = new Enemies(this, enemyMat); this.hero = buildHero(this.heroMat); scene.add(this.hero.root);
    this.pod = buildPod(this.propMat); this.pod.visible = false; scene.add(this.pod); this.weaponsSys = new Weapons(this, this.propMat);
    this.pkMesh = {}; for (const k in PK_CAP) this.pkMesh[k] = this.instanced(GEO[k](), this.propMat, PK_CAP[k], k !== 'xp' && k !== 'gold');
    this.chests = [0, 1, 2, 3, 4].map(() => { const m = buildChest(this.propMat); m.visible = false; scene.add(m); return m; });
    // свет героя
    this.lamp = new THREE.SpotLight(0xffd9a0, 85, 24, .6, .85, 1.25); this.lampT = new THREE.Object3D(); scene.add(this.lamp, this.lampT); this.lamp.target = this.lampT;
    this.fill = new THREE.PointLight(0xffb87a, 11, 12, 1.5); scene.add(this.fill);
    // кольцо под героем, чтобы не терять его в толпе
    this.mark = new THREE.Mesh(new THREE.RingGeometry(.78, .88, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5ae6ff, transparent: true, opacity: .6, depthWrite: false })); this.mark.renderOrder = 3; scene.add(this.mark);
    this.state = 'menu'; this.weapons = []; this.passives = {}; this.p = { x: 0, z: 0, a: 0, dash: 0 }; this.pk = []; this.stats = this.calcStats(); this.time = 0; this.menuScene();
  }
  instanced(geo, mat, n, shadow = true) { const m = new THREE.InstancedMesh(geo, mat, n); geo.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.array.fill(1); m.castShadow = shadow; m.frustumCulled = false; m.count = 0; this.scene.add(m); return m; }
  has(id) { return this.weapons.find((w) => w.id === id); }

  calcStats() {
    const p = this.passives, m = this.save.meta, L = (k) => p[k] || 0, T = (k) => m[k] || 0;
    return { might: 1 + L('might') * .12 + T('might') * .05, crit: .05 + L('crit') * .08, haste: Math.pow(.92, L('haste')), area: 1 + L('area') * .1, armor: 1 - L('armor') * .09, maxHp: 100 + L('hp') * 20 + T('hp') * 10, speed: 5.7 * (1 + L('speed') * .07 + T('speed') * .03), magnet: 2.5 * (1 + L('magnet') * .35), xp: 1 + L('magnet') * .05, mine: 1 + L('drill') * .45, gold: 1 + L('drill') * .15 + T('greed') * .1, regen: .15 + T('regen') * .25 };
  }
  clear() { this.en.reset(); this.weaponsSys.reset(); this.fx.reset(); this.pk.length = 0; this.chests.forEach((c) => { c.visible = false; }); this.podSt = null; this.pod.visible = false; }
  menuScene() { this.clear(); this.state = 'menu'; this.weapons = []; this.passives = {}; this.world.generate(irand(1, 1e6)); this.world.flow(N / 2, N / 2); Object.assign(this.p, { x: 0, z: 0, a: .35, dash: 0, mvx: 0, mvz: 0, ph: 0, recoil: 0, mining: 0 }); this.hero.root.visible = true; this.time = 0; this.menuT = 0; }

  start() {
    this.clear(); this.world.generate(irand(1, 1e6)); this.world.flow(N / 2, N / 2);
    this.weapons = [{ id: 'rifle', lvl: 1 }]; this.passives = {}; this.stats = this.calcStats();
    this.p = { x: 0, z: 2.6, a: 0, hp: this.stats.maxHp, dash: 0, dashCd: 0, inv: 0, mvx: 0, mvz: 0, ph: 0, recoil: 0, mining: 0, hurtT: 0 };
    Object.assign(this, { time: 0, lvl: 1, xp: 0, need: xpNeed(1), gold: 0, kills: 0, dmgDone: 0, dmgBy: {}, pending: 0, spawnT: 1.5, elites: 0, swarms: 0, bossState: 0, revive: this.save.meta.revive ? 1 : 0, rerolls: 0, combo: 0, comboT: 0, chestQ: 0, flowT: 0, escape: 0, slowmo: 0, xpBank: 0, result: null });
    this.state = 'play'; this.podSt = { s: 'intro', t: 0, x: 0, z: 0 }; this.hero.root.visible = false; this.pod.visible = true; this.audio.play('alarm');
  }

  // ---------- добыча ----------
  drop(k, x, z, v = 1) {
    if (k === 'xp' && this.pk.length > 500) { this.xpBank += v; return; } if (k === 'xp' && this.xpBank) { v += this.xpBank; this.xpBank = 0; }
    this.pk.push({ k, x, z, v, y: .5, vy: rand(3, 5), t: rand(TAU), fly: 0, vx: rand(-1.5, 1.5), vz: rand(-1.5, 1.5) });
  }
  breakWall(cx, cz, loot = true) {
    const t = this.world.breakCell(cx, cz); if (!t) return 0; const x = toWorld(cx), z = toWorld(cz), col = t === GOLD ? 0xffc02e : t === XPORE ? 0x2ee6d6 : t === HEAL ? 0xff4a5e : 0x6a6290;
    this.fx.chunks(x, 1.2, z, 12, 0x5d5682, 3.5, 1.7); if (t !== ROCK) { this.fx.chunks(x, 1.6, z, 7, col, 4, 1); this.fx.burst(x, 1.4, z, 12, col, { speed: 5, size: .5 }); } for (let i = 0; i < 5; i++) this.fx.p(x + rand(-.8, .8), rand(.4, 1.6), z + rand(-.8, .8), rand(-1, 1), rand(.4, 1.4), rand(-1, 1), 0x6a6488, 2, rand(.5, .9), { k: .28 });
    this.audio.play('rock'); this.flowT = 0; if (t === GOLD) for (let i = 0; i < 2; i++) this.drop('gold', x, z, 2); if (t === XPORE) for (let i = 0; i < 3; i++) this.drop('xp', x, z, 3); if (t === HEAL) this.drop('heal', x, z, 14); return t;
  }
  collect(o) {
    const p = this.p, a = this.audio;
    if (o.k === 'xp') { this.combo = this.comboT > 0 ? this.combo + 1 : 0; this.comboT = .5; a.play('xp', this.combo); this.addXp(o.v * this.stats.xp); }
    if (o.k === 'gold') { this.gold += o.v * this.stats.gold; a.play('gold'); this.fx.text(p.x, 2, p.z, `+${Math.round(o.v * this.stats.gold)}`, '#ffd34a', 14); }
    if (o.k === 'heal') { this.heal(o.v); a.play('heal'); }
    if (o.k === 'magnet') { a.play('power'); for (const q of this.pk) if (q.k === 'xp' || q.k === 'gold') q.fly = Math.max(q.fly, .01); this.fx.ring(p.x, p.z, 16, 0xc06aff, .7); this.ui.toast('Магнит', 'Весь опыт летит к тебе'); }
    if (o.k === 'bomb') { a.play('boom'); a.play('land'); this.fx.shake = .9; this.fx.ring(p.x, p.z, 22, 0xffa04a, .8, 2.5); this.fx.light(p.x, 4, p.z, 0xffc08a, 300, .5); for (const e of [...this.en.list]) if (Math.hypot(e.x - p.x, e.z - p.z) < 22) this.en.hit(e, 160, { quiet: true }); this.ui.toast('Заряд', 'Взрыв сметает всё вокруг'); }
    if (o.k === 'chest') { a.play('power'); this.chestQ++; }
  }
  heal(v) { const p = this.p, h = Math.min(v, this.stats.maxHp - p.hp); if (h > 0) { p.hp += h; if (h >= 1) this.fx.text(p.x, 2.2, p.z, `+${Math.round(h)}`, '#7dffb0', 17); } }
  addXp(v) { this.xp += v; while (this.xp >= this.need) { this.xp -= this.need; this.lvl++; this.need = xpNeed(this.lvl); this.pending++; } }
  hurt(d) {
    const p = this.p; if (p.inv > 0 || p.dash > 0 || this.state !== 'play' || !this.hero.root.visible) return; d = Math.max(1, d * this.stats.armor); p.hp -= d; p.inv = .32; p.hurtT = 1; this.fx.shake = Math.min(.8, this.fx.shake + .3); this.fx.text(p.x, 2.2, p.z, `−${Math.round(d)}`, '#ff5a5a', 18); this.audio.play('hurt'); this.fx.burst(p.x, 1, p.z, 8, 0xff3a3a, { speed: 4, size: .4 }); this.ui.hurt();
    if (p.hp <= 0) { if (this.revive) { this.revive = 0; p.hp = this.stats.maxHp * .6; p.inv = 2.5; this.audio.play('level'); this.fx.ring(p.x, p.z, 10, 0x7dffb0, .8, 2.5); for (const e of [...this.en.list]) if (e.type !== 'boss' && Math.hypot(e.x - p.x, e.z - p.z) < 9) this.en.hit(e, 9999, { quiet: true }); this.ui.toast('Второй шанс', 'Ты снова на ногах'); } else { p.hp = 0; this.fx.explosion(p.x, p.z, 2.4, 0xff5a3a); this.hero.root.visible = false; this.finish(false); } }
  }
  finish(win, why) { if (this.result) return; this.result = { win, why, time: this.time, kills: this.kills, lvl: this.lvl, gold: Math.round(this.gold) + (win ? 150 : 0), by: this.dmgBy }; const s = this.save; s.gold += this.result.gold; s.runs++; s.best = Math.max(s.best, this.time); if (win) s.wins++; s.store(); this.state = 'ending'; this.endT = win ? .4 : 1.3; this.audio.play(win ? 'win' : 'over'); }

  // ---------- улучшения ----------
  pool() {
    const r = [], nw = this.weapons.length, np = Object.keys(this.passives).length;
    for (const w of this.weapons) { if (w.lvl < 6) r.push({ kind: 'w', id: w.id, lvl: w.lvl + 1, w: 3 }); else if (!w.ov && this.passives[WEAPONS[w.id].pair]) r.push({ kind: 'ov', id: w.id, w: 100 }); }
    if (nw < MAX_WEAPONS) for (const id in WEAPONS) if (!this.has(id)) r.push({ kind: 'w', id, lvl: 1, w: nw < 2 ? 3 : 1.8 });
    for (const id in PASSIVES) { const l = this.passives[id] || 0; if (l ? l < PASSIVE_MAX : np < MAX_PASSIVES) { const pair = this.weapons.some((w) => WEAPONS[w.id].pair === id); r.push({ kind: 'p', id, lvl: l + 1, w: (l ? 1.8 : 1.3) * (pair && !l ? 1.7 : 1) }); } }
    return r;
  }
  choices(n = 3) { const P = this.pool(), out = []; while (out.length < n && P.length) { let s = P.reduce((a, c) => a + c.w, 0) * Math.random(), i = 0; while (i < P.length - 1 && (s -= P[i].w) > 0) i++; out.push(P.splice(i, 1)[0]); } if (!out.length) out.push({ kind: 'heal' }, { kind: 'gold' }); return out; }
  apply(c) {
    if (c.kind === 'w') { const w = this.has(c.id); if (w) w.lvl = c.lvl; else this.weapons.push({ id: c.id, lvl: 1 }); }
    if (c.kind === 'ov') { const w = this.has(c.id); w.ov = true; w.t = 0; w.on = false; this.fx.ring(this.p.x, this.p.z, 9, 0xffb03a, .8, 2.5); }
    if (c.kind === 'p') { this.passives[c.id] = c.lvl; } if (c.kind === 'heal') this.heal(40); if (c.kind === 'gold') this.gold += 25;
    this.stats = this.calcStats(); if (c.kind === 'p' && c.id === 'hp') this.p.hp = Math.min(this.stats.maxHp, this.p.hp + 20);
  }
  openChest() { const n = Math.random() < .55 ? 1 : Math.random() < .75 ? 2 : 3, got = []; for (let i = 0; i < n; i++) { const c = this.choices(1)[0]; this.apply(c); got.push(c); } this.gold += 15; return got; }

  // ---------- кадр ----------
  update(dt) {
    if (this.state === 'menu') { this.menuT += dt; this.animHero(dt); this.fx.update(dt); if (rand() < .3) this.fx.p(rand(-9, 9), rand(.5, 5), rand(-8, 8), rand(-.3, .3), .15, rand(-.3, .3), pick([0x9a6aff, 0x4aa0ff]), .14, 3, { drag: 0, k: 1.3 }); return; }
    if (this.state === 'ending') { this.endT -= dt; dt *= .5; if (this.podSt) this.podUpdate(dt); this.en.update(dt); this.fx.update(dt); if (this.endT <= 0 && (!this.podSt || this.podSt.s !== 'leave' || this.podSt.t > 1.3)) { this.state = 'result'; this.ui.showResult(this.result); } return; }
    if (this.state !== 'play') return;
    if (this.slowmo > 0) { this.slowmo -= dt; dt *= .3; }
    if (this.podSt) this.podUpdate(dt);
    if (this.podSt?.s === 'intro') { this.fx.update(dt); return; }
    this.time += dt; this.comboT -= dt; this.playerUpdate(dt);
    this.flowT -= dt; const pc = toCell(this.p.x), pr = toCell(this.p.z); if (this.flowT <= 0 || pc !== this.lc || pr !== this.lr) { this.world.flow(pc, pr); this.flowT = .5; this.lc = pc; this.lr = pr; }
    this.director(dt); this.en.update(dt); this.weaponsSys.update(dt); this.pickups(dt); this.fx.update(dt);
    if (rand() < dt * 14) this.fx.p(this.p.x + rand(-15, 15), rand(.4, 4), this.p.z + rand(-11, 11), rand(-.4, .4), .12, rand(-.4, .4), pick([0x8a5aff, 0x3a90ff, 0xffb06a]), rand(.08, .16), 3.5, { drag: 0, k: 1.2 });
    const tension = this.en.boss ? 1 : clamp(.28 + this.time / RUN_TIME * .5 + (this.en.list.length > 90 ? .12 : 0), 0, .9); this.audio.intensity = damp(this.audio.intensity, this.p.hp / this.stats.maxHp < .3 ? 1 : tension, 1, dt);
    if (this.state !== 'play') return; if (this.chestQ > 0) { this.chestQ--; this.state = 'chest'; this.ui.showChest(this.openChest()); } else if (this.pending > 0) { this.pending--; this.state = 'levelup'; this.audio.play('level'); this.fx.ring(this.p.x, this.p.z, 7, 0x6affe0, .6, 2); this.ui.showLevel(); }
  }

  playerUpdate(dt) {
    const p = this.p, S = this.stats, I = this.input, w = this.world; let ix = I.x, iz = I.z; const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
    p.inv -= dt; p.dashCd -= dt; p.dash -= dt; p.hurtT = Math.max(0, p.hurtT - dt * 5); p.recoil = Math.max(0, p.recoil - dt * 12); if (p.hp < S.maxHp) p.hp = Math.min(S.maxHp, p.hp + S.regen * dt);
    if (I.dash && p.dashCd <= 0) { p.dash = .2; p.dashCd = 2.2; const m = l > .1; p.dx = m ? ix / Math.hypot(ix, iz) : Math.sin(p.a); p.dz = m ? iz / Math.hypot(ix, iz) : Math.cos(p.a); this.audio.play('dash'); } I.dash = false;
    if (p.dash > 0) { p.mvx = p.dx * 20; p.mvz = p.dz * 20; for (let i = 0; i < 2; i++) this.fx.p(p.x + rand(-.3, .3), rand(.3, 1.4), p.z + rand(-.3, .3), 0, 0, 0, 0x5ae6ff, .7, .3, { k: .9 }); }
    else { const k = 1 - Math.exp(-16 * dt), sp = S.speed * (p.mining > 0 ? .9 : 1); p.mvx += (ix * sp - p.mvx) * k; p.mvz += (iz * sp - p.mvz) * k; }
    p.x += p.mvx * dt; p.z += p.mvz * dt; w.collide(p, .46);
    // копаем стену, в которую упираемся
    p.mining -= dt; if (l > .2) {
      const n = Math.hypot(ix, iz), dx = ix / n, dz = iz / n, tryC = []; if (Math.abs(dx) > .45) tryC.push([p.x + Math.sign(dx) * .72, p.z]); if (Math.abs(dz) > .45) tryC.push([p.x, p.z + Math.sign(dz) * .72]); if (Math.abs(dz) > Math.abs(dx)) tryC.reverse(); tryC.push([p.x + dx * .75, p.z + dz * .75]);
      for (const [x, z] of tryC) { const cx = toCell(x), cz = toCell(z), t = w.solid[cz * N + cx]; if (!t || t === 9) continue; p.mining = .2; p.mineA = Math.atan2(x - p.x, z - p.z); p.mineT = (p.mineT || 0) - dt; if (p.mineT <= 0) { p.mineT = .13; const c = t === GOLD ? 0xffc02e : t === XPORE ? 0x3af0e0 : t === HEAL ? 0xff5a6e : 0xffc890; this.fx.burst(x, 1.1, z, 5, c, { speed: 4, size: .28, life: .3 }); this.fx.chunks(x, 1, z, 2, 0x5d5682, 2.5, .8); this.audio.play('mine'); } w.hp[cz * N + cx] -= dt * 5.2 * S.mine; if (w.hp[cz * N + cx] <= 0) this.breakWall(cx, cz); break; }
    }
    // поворот: к цели, иначе по движению
    let ta = p.a; if (p.mining > 0) ta = p.mineA; else if (this.aim && !this.aim.dead) ta = Math.atan2(this.aim.x - p.x, this.aim.z - p.z); else if (l > .1) ta = Math.atan2(ix, iz); p.a += angDiff(p.a, ta) * Math.min(1, dt * 13);
    this.animHero(dt);
  }
  animHero(dt) {
    const p = this.p, h = this.hero, sp = Math.hypot(p.mvx, p.mvz), t = performance.now() * .001; p.ph += dt * (2 + sp * 2.1); const m = clamp(sp / 4, 0, 1);
    h.root.position.set(p.x, 0, p.z); const moveA = sp > .4 ? Math.atan2(p.mvx, p.mvz) : p.a; let rel = angDiff(p.a, moveA), dir = 1; if (Math.abs(rel) > Math.PI / 2) { rel = angDiff(0, rel + Math.PI); dir = -1; } p.la = (p.la ?? 0) + angDiff(p.la ?? 0, p.a + clamp(rel, -1, 1)) * Math.min(1, dt * 12);
    h.root.rotation.y = 0; h.body.rotation.y = p.a; const c = Math.cos(p.la), s = Math.sin(p.la); h.legL.rotation.set(0, p.la, 0); h.legR.rotation.set(0, p.la, 0);
    const a = Math.sin(p.ph) * m * dir; const place = (L, sx, k) => { const lz = k * .34, ly = .57 + Math.max(0, k * dir > 0 ? .0 : 0) + Math.max(0, Math.cos(p.ph + (sx > 0 ? Math.PI : 0))) * .16 * m; L.position.set(sx * c + lz * s, ly, -sx * s + lz * c); }; place(h.legL, .22, a); place(h.legR, -.22, -a);
    h.body.position.y = Math.abs(Math.cos(p.ph)) * .09 * m + Math.sin(t * 2.2) * .015; h.body.rotation.x = 0; h.body.rotation.z = Math.sin(p.ph) * .05 * m; h.head.rotation.y = Math.sin(t * .9) * .12 * (1 - m); h.head.rotation.x = Math.sin(t * 1.7) * .03;
    const mining = p.mining > 0; h.pickaxe.visible = mining; h.gun.visible = !mining; h.armL.rotation.x = mining ? -1.1 + Math.sin(t * 24) * .75 : 0; h.armR.rotation.x = mining ? -.9 + Math.sin(t * 24) * .6 : 0; h.gun.position.z = -(p.recoil || 0) * .12;
    this.heroMat.userData.u.uFlash.value = (p.hurtT || 0) * .8 + (p.inv > .4 ? .25 + .25 * Math.sin(t * 30) : 0);
    this.lamp.position.set(p.x - Math.sin(p.a) * .6, 3.0, p.z - Math.cos(p.a) * .6); this.lampT.position.set(p.x + Math.sin(p.a) * 7, 0, p.z + Math.cos(p.a) * 7); this.fill.position.set(p.x, 3.2, p.z + .6); const vis = this.hero.root.visible; this.lamp.intensity = vis ? 85 : 0; this.mark.position.set(p.x, .14, p.z); this.fill.intensity = vis ? 11 : 0;
  }

  pickups(dt) {
    const p = this.p, S = this.stats, t = this.time;
    for (let i = this.pk.length - 1; i >= 0; i--) {
      const o = this.pk[i]; o.t += dt; if (o.y > .45 || o.vy > 0) { o.vy -= 16 * dt; o.y += o.vy * dt; o.x += o.vx * dt; o.z += o.vz * dt; if (this.world.isSolid(o.x, o.z)) { o.x -= o.vx * dt * 1.5; o.z -= o.vz * dt * 1.5; o.vx = o.vz = 0; } if (o.y < .45) { o.y = .45; o.vy = 0; } }
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), R = o.k === 'xp' || o.k === 'gold' ? S.magnet : 1.5; if (!o.fly && d < R && o.t > .2 && !(o.k === 'heal' && p.hp >= S.maxHp - 1)) o.fly = .01;
      if (o.fly) { o.fly += dt; const sp = Math.min(34, 3 + o.fly * 34); o.x += dx / (d || 1) * Math.min(d, sp * dt); o.z += dz / (d || 1) * Math.min(d, sp * dt); if (d < .7) { this.collect(o); this.pk[i] = this.pk[this.pk.length - 1]; this.pk.pop(); } }
    }
  }

  director(dt) {
    const T = this.time, m = T / 60, p = this.p; this.spawnT -= dt; const boss = this.bossState === 1, esc = this.bossState === 2;
    if (this.spawnT <= 0) {
      this.spawnT = .5; let target = 13 + m * 14 + m * m * 2.4; if (boss) target = 55; if (esc) target = 130; target = Math.min(target, 300); let n = Math.min(target - this.en.list.length, 2 + m * 1.9);
      const f = Math.min(1, T / RUN_TIME); for (; n > 0; n--) { let tot = 0; const tb = SPAWN_TABLE.filter((s) => T >= s[1]).map((s) => [s[0], lerp(s[2], s[3], f)]); for (const s of tb) tot += s[1]; let r = rand(tot), k = tb[0][0]; for (const s of tb) { if ((r -= s[1]) <= 0) { k = s[0]; break; } } const mvA = Math.hypot(p.mvx, p.mvz) > 2 && rand() < .45 ? Math.atan2(p.mvz, p.mvx) : null, s = this.world.findSpot(p.x, p.z, 20, 27, mvA, 1.1); if (s) this.en.spawn(k, s.x, s.z); }
    }
    if (!this.bossState) {
      if (this.swarms < SWARM_TIMES.length && T >= SWARM_TIMES[this.swarms]) { this.swarms++; const n = 16 + m * 7, a = rand(TAU); this.ui.banner('РОЙ ПРИБЛИЖАЕТСЯ', 'Держись и не давай себя окружить'); this.audio.play('alarm'); for (let i = 0; i < n; i++) { const s = this.world.findSpot(p.x, p.z, 21, 28, this.swarms % 2 ? a : null, .7); if (s) this.en.spawn(m > 4 && rand() < .15 ? 'exploder' : 'swarmer', s.x, s.z); } }
      if (this.elites < ELITE_TIMES.length && T >= ELITE_TIMES[this.elites]) { const k = ['grunt', 'spitter', 'guard', 'guard'][this.elites++], s = this.world.findSpot(p.x, p.z, 20, 26); this.en.spawn(k, s.x, s.z, true); this.ui.banner('ЭЛИТНЫЙ ЖУК', 'Убей его и забери сундук'); this.audio.play('roar'); }
      if (T >= RUN_TIME) { this.bossState = 1; const s = this.world.findSpot(p.x, p.z, 15, 20); this.en.spawn('boss', s.x, s.z); for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) this.breakWall(toCell(s.x) + x, toCell(s.z) + y, false); this.fx.explosion(s.x, s.z, 6, 0xd04aff); this.fx.shake = .9; this.audio.play('roar'); this.audio.play('land'); this.ui.banner('ХОЗЯЙКА НЕДР', 'Она проснулась. Уничтожь её', true); }
    }
    if (esc) { this.escape -= dt; if (this.escape <= 0 && this.podSt?.s === 'wait') { this.podSt.s = 'leave'; this.podSt.t = 0; this.finish(false, 'Капсула улетела без тебя'); } }
  }
  onBossDead(b) {
    this.slowmo = 1.4; for (let i = 0; i < 6; i++) this.fx.explosion(b.x + rand(-2.5, 2.5), b.z + rand(-2.5, 2.5), rand(3, 5), pick([0xd04aff, 0xff7a3a])); this.fx.shake = .9; this.audio.play('roar'); this.audio.play('land'); for (const e of this.en.list) if (!e.dead && e !== b) this.en.kill(e); this.en.shots.length = 0; for (let i = 0; i < 24; i++) this.drop('gold', b.x + rand(-3, 3), b.z + rand(-3, 3), 3); this.drop('chest', b.x, b.z);
    this.bossState = 2; this.escape = ESCAPE_TIME; const s = this.world.findSpot(this.p.x, this.p.z, 22, 30); this.podSt = { s: 'fall', t: 0, x: s.x, z: s.z }; this.ui.banner('КАПСУЛА В ПУТИ', 'Беги к ней, пока она не улетела');
  }
  podUpdate(dt) {
    const o = this.podSt, P = this.pod, fx = this.fx; o.t += dt; P.visible = true; const land = () => { fx.explosion(o.x, o.z, 4.5, 0xffa04a); fx.ring(o.x, o.z, 9, 0xffc08a, .7, 1.6); fx.shake = .9; this.audio.play('land'); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) this.breakWall(toCell(o.x) + x, toCell(o.z) + y, false); this.en.query(o.x, o.z, 4.5, (e) => { this.en.hit(e, 400, { quiet: true }); }); };
    const jet = (y, n = 4) => { for (let i = 0; i < n; i++) fx.p(o.x + rand(-.7, .7), Math.max(.2, y + .2), o.z + rand(-.7, .7), rand(-2, 2), rand(-6, -2), rand(-2, 2), pick([0xff8a2e, 0xffd07a]), rand(1, 2), .4, { k: .9 }); };
    if (o.s === 'intro') { const T = 1.1, k = Math.min(1, o.t / T), y = (1 - k) * 46; P.position.set(o.x, y, o.z); P.rotation.y = (1 - k) * 3; if (k < 1) jet(y + 4); if (k === 1 && !o.l) { o.l = true; land(); } if (o.t > 1.75) { this.hero.root.visible = true; o.s = 'leave'; o.t = -.7; this.animHero(0); this.ui.banner('СПУСК НАЧАТ', 'Продержись 8 минут и убей Хозяйку недр'); } }
    else if (o.s === 'fall') { const k = clamp((o.t - 1.2) / 1.3, 0, 1), y = (1 - k) * 50; P.position.set(o.x, y, o.z); if (k > 0 && k < 1) jet(y + 4); if (k === 1) { land(); o.s = 'wait'; o.t = 0; } }
    else if (o.s === 'wait') { P.position.y = 0; if (rand() < .3) fx.p(o.x + rand(-2, 2), .2, o.z + rand(-2, 2), 0, 3, 0, 0x7dffb0, .4, 1, { k: 1.4 }); if (Math.hypot(this.p.x - o.x, this.p.z - o.z) < 2.6) { this.hero.root.visible = false; this.lamp.intensity = this.fill.intensity = 0; this.p.inv = 99; o.s = 'leave'; o.t = 0; this.finish(true); } }
    else if (o.s === 'leave') { const k = Math.max(0, o.t); P.position.y = k * k * 22; if (o.t > -.2) jet(P.position.y); if (P.position.y > 60) { P.visible = false; this.podSt = null; } }
  }

  render() {
    this.mark.visible = this.hero.root.visible && this.state !== 'menu'; this.en.render(); this.weaponsSys.render(); const c = {}, m4 = this.m4 || (this.m4 = new THREE.Matrix4()), col = this.col || (this.col = new THREE.Color()); let ch = 0; for (const k in PK_CAP) c[k] = 0;
    for (const o of this.pk) { const y = o.y + Math.sin(o.t * 3) * .08; if (o.k === 'chest') { const m = this.chests[ch++]; if (m) { m.visible = true; m.position.set(o.x, y - .4, o.z); m.rotation.y = Math.sin(o.t) * .4; if (rand() < .3) this.fx.p(o.x + rand(-.6, .6), .3, o.z + rand(-.6, .6), 0, 2.4, 0, 0xffc04a, .4, .9, { k: 1.5 }); } continue; } if (c[o.k] >= PK_CAP[o.k]) continue; const i = c[o.k]++, m = this.pkMesh[o.k], s = o.k === 'xp' ? (o.v >= 14 ? 1.7 : o.v >= 4 ? 1.3 : 1) : 1.25; m.setMatrixAt(i, m4.makeRotationY(o.t * 2).scale(col3(s)).setPosition(o.x, y, o.z)); if (o.k === 'xp') m.setColorAt(i, o.v >= 14 ? col.setRGB(1.0, .16, .5) : o.v >= 4 ? col.setRGB(.95, .75, .12) : col.setRGB(.1, .85, .95)); }
    for (; ch < this.chests.length; ch++) this.chests[ch].visible = false; for (const k in PK_CAP) { const m = this.pkMesh[k]; m.count = c[k]; m.instanceMatrix.needsUpdate = true; if (k === 'xp') m.instanceColor.needsUpdate = true; }
  }
}
const _v = new THREE.Vector3(); const col3 = (s) => _v.set(s, s, s);
