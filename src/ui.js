// Интерфейс: меню, HUD, карточки улучшений, итоги.
import { WEAPONS, PASSIVES, META, PASSIVE_MAX, RUN_TIME, MAX_WEAPONS, MAX_PASSIVES } from './data.js';
import { N, toCell } from './world.js';
import { fmtTime, clamp } from './util.js';
import * as THREE from 'three';

const svg = (p) => `<svg viewBox="0 0 32 32" aria-hidden="true">${p}</svg>`;
const I = {
  rifle: '<path d="M3 13h17v-2h3v2h6v3h-6v2h-8l-2 6H8l2-6H6l-3 3z"/><path class="d" d="M8 15h9v1.5H8z"/>',
  grenade: '<path d="M12 6h7v4h-7z"/><path d="M19 6h5v2.5h-5z"/><path d="M9 12h13l2 5-2 8-3 3h-7l-3-3-2-8z"/><path class="d" d="M8 17h15v3H8z"/>',
  tesla: '<path d="M18 2 7 18h7l-3 12 14-17h-8z"/>',
  flame: '<path d="M17 2c1 6 8 9 8 17a9 9 0 0 1-18 0c0-4 2-6 4-9 1 2 1 3 2 4 3-3 4-7 4-12z"/><path class="d" d="M16 17c1 3 4 4 4 7a4 4 0 0 1-8 0c0-3 3-4 4-7z"/>',
  saw: '<path d="m16 2 2.6 4.2L23 4l.6 4.8 4.9.4-2 4.5L30 17l-3.900 2.900 1.300 4.700-4.900-.1-1.200 4.700-4.300-2.400L13 30l-2.300-4.300-4.900.6.7-4.900L2 19.300l3.300-3.600L2.700 11.500l4.900-.9L8 5.700l4.700 1.500z"/><circle class="d" cx="16" cy="16.500" r="4"/>',
  cryo: '<path d="M14.700 2h2.600v5l3.500-2.600 1.500 2-5 3.800v3.500l3-1.800.8-6.200 2.500.3-.6 4.300 4.300-2.500 1.300 2.200-4.300 2.500 4 1.700-1 2.300-5.700-2.400-3 1.900 3 1.800 5.700-2.400 1 2.300-4 1.700 4.300 2.500-1.300 2.200-4.300-2.500.6 4.300-2.500.3-.8-6.200-3-1.800v3.500l5 3.800-1.500 2-3.500-2.600v5h-2.600v-5l-3.500 2.600-1.500-2 5-3.800v-3.500l-3 1.800-.8 6.200-2.500-.3.600-4.300-4.300 2.500-1.300-2.200 4.300-2.500-4-1.700 1-2.300 5.700 2.400 3-1.800-3-1.900-5.700 2.400-1-2.300 4-1.700-4.300-2.500 1.300-2.200 4.300 2.500-.6-4.300 2.500-.3.800 6.200 3 1.800v-3.500l-5-3.800 1.500-2 3.500 2.600z"/>',
  might: '<path d="M8 12c0-6 3-9 4-10 1 1 4 4 4 10v3H8zM18 14c0-5 2.500-8 3.500-9 1 1 3.500 4 3.500 9v3h-7z"/><path d="M8 17h8v12H8zM18 19h7v10h-7z"/>',
  crit: '<path d="M14.500 2h3v5a9 9 0 0 1 7.500 7.500h5v3h-5a9 9 0 0 1-7.500 7.500v5h-3v-5A9 9 0 0 1 7 17.500H2v-3h5A9 9 0 0 1 14.500 7zM16 10a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/><circle cx="16" cy="16" r="2.500"/>',
  haste: '<path d="M16 3a13 13 0 1 0 13 13h-4a9 9 0 1 1-9-9z"/><path d="M19 3v8l3-2 5 5 2-2-5-5 3-4z"/><path d="M15 10h3v6l4 3-2 2-5-4z"/>',
  area: '<path d="m16 2 3 8 7-5-3 8 8 2-8 4 4 7-7-3-3 8-4-8-7 4 3-8-8-2 8-4-4-7 8 3z"/><circle class="d" cx="16" cy="16" r="4"/>',
  armor: '<path d="M16 2 4 6v9c0 8 5 12 12 15 7-3 12-7 12-15V6z"/><path class="d" d="M16 7v18c-4-2-7-5-7-10V9z"/>',
  hp: '<path d="M16 29C6 21 2 16 2 11a7 7 0 0 1 14-2 7 7 0 0 1 14 2c0 5-4 10-14 18z"/><path class="d" d="M14 10h4v4h4v4h-4v4h-4v-4h-4v-4h4z"/>',
  speed: '<path d="M10 3h9v13l9 5v6H8v-9z"/><path class="d" d="M8 24h20v2H8z"/><path d="M1 8h6v2H1zM0 13h7v2H0zM2 18h4v2H2z"/>',
  magnet: '<path d="M4 4h8v13a4 4 0 0 0 8 0V4h8v13a12 12 0 0 1-24 0z"/><path class="d" d="M4 8h8v3H4zM20 8h8v3h-8z"/>',
  drill: '<path d="M4 9C10 2 22 2 28 9c-4-2-7-2.500-10-2.500V10h-4V6.500C11 6.500 8 7 4 9z"/><path d="M14 11h4l1 19h-6z"/>',
  regen: '<path d="M12 2h8v3h-1v6l7 13c1 3 0 6-3 6H9c-3 0-4-3-3-6l7-13V5h-1z"/><path class="d" d="m11 20-2 5c0 1 0 2 1 2h12c1 0 1-1 1-2l-2-5z"/>',
  greed: '<path d="m16 3 11 6v14l-11 6-11-6V9z"/><path class="d" d="m16 8 6 3.500v9L16 24l-6-3.500v-9z"/>',
  revive: '<path d="M16 3c4 0 6 3 6 6 0 4-3 6-4 8h9v4h-9v9h-4v-9H5v-4h9c-1-2-4-4-4-8 0-3 2-6 6-6zm0 4c-1.500 0-2 1-2 2 0 2 1 3 2 5 1-2 2-3 2-5 0-1-.5-2-2-2z"/>',
  gold: '<path d="m9 8 5-3 9 2 4 8-3 9-9 3-9-4-2-8z"/><path class="d" d="m11 11 5-2 6 2-5 3z"/>', skull: '<path d="M16 3c7 0 12 4 12 11 0 4-2 6-4 7v5H8v-5c-2-1-4-3-4-7C4 7 9 3 16 3z"/><path class="d" d="M8 13h6v5H9zM18 13h6l-1 5h-5zM15 20h2v3h-2z"/>',
  heal: '<path d="M12 3h8v9h9v8h-9v9h-8v-9H3v-8h9z"/>', dash: '<path d="M4 6h8l8 10-8 10H4l8-10z"/><path d="M16 6h6l8 10-8 10h-6l8-10z"/>',
  pause: '<path d="M8 5h6v22H8zM18 5h6v22h-6z"/>', gear: '<path d="M13 2h6l1 4 3 2 4-1 3 5-3 3v3l3 3-3 5-4-1-3 2-1 4h-6l-1-4-3-2-4 1-3-5 3-3v-3L2 12l3-5 4 1 3-2z"/><circle class="d" cx="16" cy="16" r="4.500"/>',
};
const ico = (k) => svg(I[k] || I.gold);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const v3 = new THREE.Vector3();

export class UI {
  constructor(game, save, audio, input) {
    this.g = game; this.save = save; this.audio = audio; this.input = input; this.root = document.getElementById('ui'); this.cv = document.getElementById('over'); this.ctx = this.cv.getContext('2d');
    this.hud = h(`<div class="hud" hidden>
      <div class="xp"><i></i><b>Ур. 1</b></div>
      <div class="clock"><span>08:00</span><small>до пробуждения</small></div>
      <div class="boss" hidden><b>Хозяйка недр</b><div><i></i></div></div>
      <div class="tl"><div class="slots w"></div><div class="slots p"></div></div>
      <div class="tr"><canvas class="map" width="160" height="160" aria-label="Карта"></canvas><div class="count"><span class="c-gold">${ico('gold')}<b>0</b></span><span class="c-kill">${ico('skull')}<b>0</b></span></div></div>
      <div class="life"><div class="bar"><u></u><i></i><b>100</b></div><div class="dash"><i></i></div></div>
      <button class="ibtn pausebtn" aria-label="Пауза">${ico('pause')}</button><button class="ibtn dashbtn" aria-label="Рывок">${ico('dash')}</button>
      <div class="toasts" aria-live="polite"></div><div class="banner" hidden><b></b><span></span></div></div>`);
    this.vig = h('<div class="vig"></div>'); this.red = h('<div class="red"></div>'); this.scr = h('<div class="screens"></div>'); this.root.append(this.vig, this.red, this.hud, this.scr);
    const q = (s) => this.hud.querySelector(s); this.el = { xp: q('.xp i'), lvl: q('.xp b'), clock: q('.clock span'), clockS: q('.clock small'), clockB: q('.clock'), boss: q('.boss'), bossI: q('.boss i'), w: q('.slots.w'), p: q('.slots.p'), gold: q('.c-gold b'), kill: q('.c-kill b'), hp: q('.bar i'), hpG: q('.bar u'), hpT: q('.bar b'), life: q('.life'), dash: q('.dash i'), map: q('.map'), toasts: q('.toasts'), banner: q('.banner'), dashb: q('.dashbtn') };
    q('.pausebtn').onclick = () => this.pause(); q('.dashbtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (game.state === 'play') game.input.dash = true; });
    this.map = this.el.map.getContext('2d'); this.mapImg = document.createElement('canvas'); this.mapImg.width = this.mapImg.height = N; this.last = {}; this.t = 0;
    addEventListener('pointerdown', () => this.audio.init(), { once: false }); addEventListener('keydown', () => this.audio.init(), { once: true });
  }
  resize(w, hh) { const d = Math.min(devicePixelRatio || 1, 2); this.W = w; this.H = hh; this.cv.width = w * d; this.cv.height = hh * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); }
  set(k, el, v, prop = 'textContent') { if (this.last[k] !== v) { this.last[k] = v; if (prop === 'textContent') el.textContent = v; else el.style[prop] = v; } }
  screen(node) { this.scr.replaceChildren(...(node ? [node] : [])); if (node) { this.keys = [...node.querySelectorAll('[data-k]')]; (node.querySelector('[data-af]') || node.querySelector('button'))?.focus({ preventScroll: true, focusVisible: false }); } else this.keys = []; }
  click() { this.audio.play('click'); }

  // ---------- меню ----------
  menu() {
    const s = this.save; this.hud.hidden = true; this.audio.intensity = .05; if (this.g.state !== 'menu') this.g.menuScene();
    const n = h(`<div class="screen menu"><div class="mleft"><h1>НЕДРА</h1><p class="tag">Спустись. Накопай. Выживи.</p>
      <div class="mbtns"><button class="btn big" data-a="play" data-af>Начать спуск</button><button class="btn" data-a="shop">Улучшения <em>${ico('gold')}${s.gold}</em></button><button class="btn" data-a="opt">Настройки</button></div>
      <p class="how">${this.input.touch ? 'Веди пальцем по экрану, чтобы бежать. Герой стреляет сам. Упрись в стену, чтобы копать.' : '<kbd>WASD</kbd> бег, <kbd>Пробел</kbd> рывок, <kbd>Esc</kbd> пауза. Герой стреляет сам. Упрись в стену, чтобы копать.'}</p>
      ${s.runs ? `<p class="rec">Спусков: ${s.runs}. Побед: ${s.wins}. Рекорд: ${fmtTime(s.best)}</p>` : ''}</div></div>`);
    n.onclick = (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; this.audio.init(); this.click(); if (a === 'play') this.play(); if (a === 'shop') this.shop(); if (a === 'opt') this.options(() => this.menu()); }; this.screen(n);
  }
  play() { this.screen(null); this.g.start(); this.hud.hidden = false; this.el.toasts.replaceChildren(); this.el.banner.hidden = true; this.last = {}; this.slotKey = ''; this.mapV = -1; this.red.style.opacity = 0; }
  shop() {
    const s = this.save, n = h(`<div class="screen center"><div class="panel"><header><h2>Улучшения</h2><span class="purse">${ico('gold')}${s.gold}</span></header><p class="sub">Остаются навсегда. Золото приносишь из каждого спуска.</p><div class="grid"></div><footer><button class="btn" data-a="back">Назад</button></footer></div></div>`), g = n.querySelector('.grid');
    for (const k in META) { const m = META[k], l = s.meta[k] || 0, cost = Math.round(m.cost * (1 + l * .8)), full = l >= m.max; const b = h(`<button class="up${full ? ' full' : ''}" ${full || s.gold < cost ? 'disabled' : ''}><span class="ic">${ico(k)}</span><span class="tx"><b>${m.name}</b><small>${m.desc}</small><span class="pips">${Array.from({ length: m.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span></span><span class="cost">${full ? 'Макс.' : ico('gold') + cost}</span></button>`); b.onclick = () => { s.gold -= cost; s.meta[k] = l + 1; s.store(); this.audio.play('power'); this.shop(); }; g.append(b); }
    n.querySelector('[data-a=back]').onclick = () => { this.click(); this.menu(); }; this.screen(n);
  }
  options(back) {
    const o = this.save.opt, gfx = { auto: 'Авто', high: 'Высокая', low: 'Низкая' }; const n = h(`<div class="screen center"><div class="panel small"><header><h2>Настройки</h2></header><div class="opts"><button class="row" data-a="sfx"><span>Звуки</span><b>${o.sfx ? 'Вкл.' : 'Выкл.'}</b></button><button class="row" data-a="music"><span>Музыка</span><b>${o.music ? 'Вкл.' : 'Выкл.'}</b></button><button class="row" data-a="gfx"><span>Графика</span><b>${gfx[o.gfx]}</b></button><button class="row" data-a="full"><span>Полный экран</span><b>${document.fullscreenElement ? 'Вкл.' : 'Выкл.'}</b></button></div><footer><button class="btn" data-a="back">Назад</button></footer></div></div>`);
    n.onclick = (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; this.click(); if (a === 'back') return back(); if (a === 'sfx') this.audio.setSfx(o.sfx = !o.sfx); if (a === 'music') this.audio.setMusic(o.music = !o.music); if (a === 'gfx') { o.gfx = { auto: 'high', high: 'low', low: 'auto' }[o.gfx]; this.setGfx(o.gfx); } this.save.store(); if (a === 'full') { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); Promise.resolve(p).catch(() => {}).then(() => this.options(back)); } else this.options(back); }; this.screen(n);
  }
  pause() {
    const g = this.g; if (g.state !== 'play') return; g.state = 'pause'; this.audio.intensity = .1;
    const n = h(`<div class="screen center"><div class="panel small"><header><h2>Пауза</h2></header><div class="mbtns"><button class="btn big" data-a="go" data-af>Продолжить</button><button class="btn" data-a="opt">Настройки</button><button class="btn" data-a="quit">Закончить спуск</button></div><div class="build">${this.build()}</div></div></div>`);
    n.onclick = (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; this.click(); if (a === 'go') this.resume(); if (a === 'opt') this.options(() => { g.state = 'play'; this.pause(); }); if (a === 'quit') { g.state = 'play'; this.screen(null); g.endT = 0; g.finish(false, 'Ты прервал спуск'); g.endT = 0; } }; this.screen(n);
  }
  resume() { this.screen(null); this.g.state = 'play'; }
  build() { const g = this.g; return g.weapons.map((w) => `<span style="--c:${WEAPONS[w.id].color}">${ico(w.id)}${w.ov ? WEAPONS[w.id].ov.name : WEAPONS[w.id].name}<b>${w.ov ? 'Разгон' : 'Ур. ' + w.lvl}</b></span>`).join('') + Object.entries(g.passives).map(([k, l]) => `<span style="--c:${PASSIVES[k].color}">${ico(k)}${PASSIVES[k].name}<b>Ур. ${l}</b></span>`).join(''); }

  // ---------- карточки ----------
  card(c, i, btn = true) {
    let nm, ds, col, ic = c.id, tag, pips = '', hint = '';
    if (c.kind === 'w') { const d = WEAPONS[c.id]; nm = d.name; ds = d.desc[c.lvl - 1]; col = d.color; tag = c.lvl === 1 ? 'Новое оружие' : `Уровень ${c.lvl}`; pips = [6, c.lvl]; hint = `Пара для разгона: ${PASSIVES[d.pair].name}`; }
    if (c.kind === 'ov') { const d = WEAPONS[c.id]; nm = d.ov.name; ds = d.ov.desc; col = '#ffb03a'; tag = 'РАЗГОН'; hint = `Из оружия ${d.name}`; }
    if (c.kind === 'p') { const d = PASSIVES[c.id]; nm = d.name; ds = d.desc; col = d.color; tag = c.lvl === 1 ? 'Новый модуль' : `Уровень ${c.lvl}`; pips = [PASSIVE_MAX, c.lvl]; const w = Object.keys(WEAPONS).find((k) => WEAPONS[k].pair === c.id && this.g.has(k)); if (w) hint = `Открывает разгон: ${WEAPONS[w].name}`; }
    if (c.kind === 'heal') { nm = 'Паёк'; ds = 'Восстановить 40 здоровья'; col = '#ff5a7a'; ic = 'heal'; tag = 'Припас'; } if (c.kind === 'gold') { nm = 'Самородок'; ds = '+25 золота'; col = '#ffd34a'; ic = 'gold'; tag = 'Припас'; }
    const T = btn ? 'button' : 'div'; return h(`<${T} class="card ${c.kind}${c.lvl === 1 ? ' new' : ''}" style="--c:${col};--i:${i}" ${btn ? `data-k="${i + 1}"` : ''}><span class="tag">${tag}</span><span class="ic">${ico(ic)}</span><b>${nm}</b><span class="ds">${ds}</span>${pips ? `<span class="pips">${Array.from({ length: pips[0] }, (_, k) => `<i class="${k < pips[1] ? 'on' : ''}${k === pips[1] - 1 ? ' cur' : ''}"></i>`).join('')}</span>` : ''}${hint ? `<small>${hint}</small>` : ''}${btn && !this.input.touch ? `<kbd>${i + 1}</kbd>` : ''}</${T}>`);
  }
  showLevel() {
    const g = this.g, cost = 10 + g.rerolls * 5, n = h(`<div class="screen center lvl"><h2>Уровень ${g.lvl - g.pending}</h2><p class="sub">Выбери одно улучшение. Оружие 6 уровня и его пара дают разгон.</p><div class="cards"></div><button class="btn reroll" data-k="r" ${g.gold < cost ? 'disabled' : ''}>Перебросить <em>${ico('gold')}${cost}</em></button></div>`), cs = n.querySelector('.cards'), born = performance.now();
    g.choices(3).forEach((c, i) => { const b = this.card(c, i); b.onclick = () => { if (performance.now() - born < 280 || this.g.state !== 'levelup') return; this.audio.play(c.kind === 'ov' ? 'win' : 'power'); g.apply(c); this.resume(); g.p.inv = Math.max(g.p.inv, .7); if (c.kind === 'ov') this.banner('РАЗГОН', WEAPONS[c.id].ov.name); }; cs.append(b); });
    n.querySelector('.reroll').onclick = () => { if (g.gold < cost) return; g.gold -= cost; g.rerolls++; this.click(); this.showLevel(); }; this.screen(n); document.activeElement?.blur();
  }
  showChest(got) {
    this.audio.play('win'); const g = this.g, n = h(`<div class="screen center lvl"><h2>Сундук</h2><p class="sub">Улучшений внутри: ${got.length}, и 15 золота</p><div class="cards"></div><button class="btn big" data-k="1" data-af>Забрать</button></div>`); got.forEach((c, i) => n.querySelector('.cards').append(this.card(c, i, false))); const born = performance.now(); n.querySelector('.btn').onclick = () => { if (performance.now() - born < 350) return; this.click(); this.resume(); g.p.inv = Math.max(g.p.inv, .7); }; this.screen(n);
  }
  showResult(r) {
    this.hud.hidden = true; const tot = Object.values(r.by).reduce((a, b) => a + b, 0) || 1, rows = Object.entries(r.by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li style="--c:${WEAPONS[k].color}"><span>${ico(k)}${WEAPONS[k].name}</span><i><u style="width:${v / tot * 100}%"></u></i><b>${Math.round(v).toLocaleString('ru-RU')}</b></li>`).join('');
    const n = h(`<div class="screen center"><div class="panel result ${r.win ? 'win' : ''}"><h2>${r.win ? 'Ты выбрался' : r.why ? 'Спуск окончен' : 'Ты погиб'}</h2><p class="sub">${r.win ? 'Хозяйка недр мертва, капсула идёт домой. Премия: 150 золота.' : r.why ? r.why + '.' : 'Золото уцелело. Вложи его в улучшения и попробуй снова.'}</p><dl><div><dt>Время</dt><dd>${fmtTime(Math.floor(r.time))}</dd></div><div><dt>Убито</dt><dd>${r.kills}</dd></div><div><dt>Уровень</dt><dd>${r.lvl}</dd></div><div><dt>Золото</dt><dd class="g">+${r.gold}</dd></div></dl>${rows ? `<h3>Урон по оружию</h3><ul class="dmg">${rows}</ul>` : ''}<footer><button class="btn big" data-a="again" data-af>Ещё спуск</button><button class="btn" data-a="shop">Улучшения</button><button class="btn" data-a="menu">В меню</button></footer></div></div>`);
    n.onclick = (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; this.click(); if (a === 'again') this.play(); else { this.menu(); if (a === 'shop') this.shop(); } }; this.screen(n);
  }
  key(code) {
    const g = this.g; if (code === 'Escape' || code === 'KeyP') { if (g.state === 'play') this.pause(); else if (g.state === 'pause') this.resume(); return; }
    if (g.state === 'levelup' || g.state === 'chest') { const m = code.match(/^(?:Digit|Numpad)(\d)$/), k = m ? m[1] : code === 'KeyR' ? 'r' : null; if (k) this.keys.find((b) => b.dataset.k === k)?.click(); }
  }
  toast(t, s) { const n = h(`<div><b>${t}</b> ${s}</div>`); this.el.toasts.append(n); setTimeout(() => n.remove(), 2600); }
  banner(t, s, big) { const b = this.el.banner; b.hidden = true; void b.offsetWidth; b.className = 'banner' + (big ? ' big' : ''); b.children[0].textContent = t; b.children[1].textContent = s; b.hidden = false; clearTimeout(this.bT); this.bT = setTimeout(() => { b.hidden = true; }, 3400); }
  hurt() { this.redV = 1; }

  // ---------- каждый кадр ----------
  frame(dt, cam) {
    const g = this.g, c = this.ctx; this.t += dt; c.clearRect(0, 0, this.W, this.H); if (g.state === 'menu') return; const p = g.p, S = g.stats, E = this.el, f = p.hp / S.maxHp;
    this.redV = Math.max(0, (this.redV || 0) - dt * 2.4); const low = f < .3 && g.state === 'play' ? .35 + Math.sin(this.t * 6) * .15 : 0; this.red.style.opacity = Math.max(this.redV * .75, low).toFixed(2);
    if (this.hud.hidden) return; g.fx.drawTexts(c, cam, this.W, this.H);
    this.set('xp', E.xp, `scaleX(${(g.xp / g.need).toFixed(3)})`, 'transform'); this.set('lvl', E.lvl, `Ур. ${g.lvl}`);
    const bs = g.bossState; this.set('ck', E.clock, bs === 1 ? fmtTime(Math.floor(g.time)) : bs === 2 ? fmtTime(g.escape) : fmtTime(RUN_TIME - g.time)); this.set('cks', E.clockS, bs === 1 ? 'убей Хозяйку' : bs === 2 ? 'до отлёта капсулы' : 'до пробуждения'); E.clockB.classList.toggle('hot', bs === 2 || (!bs && RUN_TIME - g.time < 20));
    const b = g.en.boss; E.boss.hidden = !b; if (b) this.set('bh', E.bossI, `scaleX(${clamp(b.hp / b.maxHp, 0, 1).toFixed(3)})`, 'transform');
    this.set('hp', E.hp, `scaleX(${clamp(f, 0, 1).toFixed(3)})`, 'transform'); this.hpS = this.hpS === undefined || f > this.hpS ? f : this.hpS + (f - this.hpS) * Math.min(1, dt * 4); this.set('hg', E.hpG, `scaleX(${clamp(this.hpS, 0, 1).toFixed(3)})`, 'transform'); this.set('ht', E.hpT, `${Math.ceil(p.hp)} / ${S.maxHp}`); E.life.classList.toggle('low', f < .3);
    const dk = clamp(1 - p.dashCd / 2.2, 0, 1); this.set('ds', E.dash, `scaleX(${dk.toFixed(2)})`, 'transform'); E.dash.parentNode.classList.toggle('rdy', dk >= 1); E.dashb.classList.toggle('rdy', dk >= 1);
    this.set('gd', E.gold, String(Math.round(g.gold))); this.set('kl', E.kill, String(g.kills));
    const key = g.weapons.map((w) => w.id + w.lvl + (w.ov ? 'o' : '')).join() + JSON.stringify(g.passives); if (key !== this.slotKey) { this.slotKey = key; const sl = (id, d, l, ov) => `<span class="${ov ? 'ov' : ''}" style="--c:${d.color}" title="${d.name}">${ico(id)}<b>${ov ? '★' : l}</b></span>`; E.w.innerHTML = g.weapons.map((w) => sl(w.id, WEAPONS[w.id], w.lvl, w.ov)).join('') + '<span class="e"></span>'.repeat(MAX_WEAPONS - g.weapons.length); const ps = Object.entries(g.passives); E.p.innerHTML = ps.map(([k, l]) => sl(k, PASSIVES[k], l)).join('') + '<span class="e"></span>'.repeat(MAX_PASSIVES - ps.length); }
    // стрелки к сундукам и капсуле
    const arrow = (x, z, col, k) => { v3.set(x, 1, z).project(cam); let X = (v3.x * .5 + .5) * this.W, Y = (.5 - v3.y * .5) * this.H; const m = 64; if (X > m && X < this.W - m && Y > m && Y < this.H - m) return; const cx = this.W / 2, cy = this.H / 2, dx = X - cx, dy = Y - cy, s = Math.min((cx - m) / Math.abs(dx || 1), (cy - m) / Math.abs(dy || 1)); X = cx + dx * s; Y = cy + dy * s; const a = Math.atan2(dy, dx), pl = 1 + Math.sin(this.t * 7) * .1; c.save(); c.translate(X, Y); c.rotate(a); c.scale(pl * k, pl * k); c.fillStyle = col; c.strokeStyle = 'rgba(8,6,16,.8)'; c.lineWidth = 3; c.beginPath(); c.moveTo(20, 0); c.lineTo(-8, -14); c.lineTo(-2, 0); c.lineTo(-8, 14); c.closePath(); c.stroke(); c.fill(); c.restore(); };
    for (const o of g.pk) if (o.k === 'chest') arrow(o.x, o.z, '#ffc04a', 1); if (g.podSt && g.bossState === 2) arrow(g.podSt.x, g.podSt.z, '#7dffb0', 1.35); for (const e of g.en.list) if (e.elite || e.type === 'boss') arrow(e.x, e.z, '#ff4a5e', 1);
    const j = this.input.joy; if (j && g.state === 'play') { c.globalAlpha = .5; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(j.x, j.y, 56, 0, 7); c.stroke(); c.fillStyle = '#ffb03a'; c.beginPath(); c.arc(j.x + j.dx * 56, j.y + j.dy * 56, 24, 0, 7); c.fill(); c.globalAlpha = 1; }
    this.mapT = (this.mapT || 0) - dt; if (this.mapT <= 0) { this.mapT = .1; this.drawMap(); }
  }
  drawMap() {
    const g = this.g, w = g.world, m = this.map; if (this.mapV !== w.version) { this.mapV = w.version; const x = this.mapImg.getContext('2d'), im = x.createImageData(N, N), C = { 0: [96, 98, 150], 1: [36, 32, 58], 2: [255, 190, 50], 3: [60, 230, 214], 4: [255, 74, 94], 9: [18, 15, 30] }; for (let i = 0; i < N * N; i++) { const c = C[w.solid[i]]; im.data.set([c[0], c[1], c[2], 255], i * 4); } x.putImageData(im, 0, 0); }
    const V = 44, px = (g.p.x + N) / 2, pz = (g.p.z + N) / 2, k = 160 / V, sx = clamp(px - V / 2, 0, N - V), sz = clamp(pz - V / 2, 0, N - V); m.imageSmoothingEnabled = false; m.drawImage(this.mapImg, sx, sz, V, V, 0, 0, 160, 160); const dot = (x, z, r, c) => { m.fillStyle = c; m.beginPath(); m.arc(clamp(((x + N) / 2 - sx) * k, 4, 156), clamp(((z + N) / 2 - sz) * k, 4, 156), r, 0, 7); m.fill(); };
    for (const e of g.en.list) if (e.elite || e.type === 'boss') dot(e.x, e.z, 6, '#ff4a5e'); else { const x = ((e.x + N) / 2 - sx) * k, z = ((e.z + N) / 2 - sz) * k; m.fillStyle = '#ff7a5a'; m.fillRect(x - 1, z - 1, 2.5, 2.5); } for (const o of g.pk) if (o.k === 'chest') dot(o.x, o.z, 5, '#ffc04a'); if (g.podSt && g.bossState === 2) dot(g.podSt.x, g.podSt.z, 7, '#7dffb0'); dot(g.p.x, g.p.z, 5, '#fff');
  }
}
