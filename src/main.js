import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { clamp, damp, lerp } from './util.js';
import './style.css';

const KEY = 'nedra.save.v1';
const save = { gold: 0, runs: 0, wins: 0, best: 0, meta: {}, opt: { sfx: true, music: true, gfx: 'auto' }, store() { try { localStorage.setItem(KEY, JSON.stringify(this)); } catch { /* приватный режим */ } } };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) Object.assign(save, s, { opt: { ...save.opt, ...s.opt } }); } catch { /* нет сохранения */ }

function boot() {
  const canvas = document.getElementById('view'); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
  catch { document.getElementById('ui').innerHTML = '<div class="screen fatal"><h2>Не удалось запустить 3D</h2><p>Браузер не поддерживает WebGL или в нём отключено аппаратное ускорение. Включи его в настройках или открой игру в свежем Chrome, Edge или Firefox.</p></div>'; return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0916); scene.fog = new THREE.Fog(0x0b0916, 26, 52);
  const cam = new THREE.PerspectiveCamera(42, 1, .5, 90);
  scene.add(new THREE.HemisphereLight(0x7f8cff, 0x3a1c48, .95));
  const sun = new THREE.DirectionalLight(0xbccaff, 1.75); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 24, bottom: -24, near: 1, far: 70 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; scene.add(sun, sun.target);

  const audio = new Audio(); audio.sfx = save.opt.sfx; audio.music = save.opt.music;
  const game = new Game(scene, audio, save), input = new Input(game, document.getElementById('stage')), ui = new UI(game, save, audio, input); game.ui = ui;

  // --- качество графики ---
  const TIERS = [{ dpr: 1.75, bloom: 1, msaa: 4, sh: 1 }, { dpr: 1.1, bloom: 1, msaa: 2, sh: 1 }, { dpr: .85, bloom: 0, msaa: 0, sh: 1 }, { dpr: .65, bloom: 0, msaa: 0, sh: 0 }];
  let tier = 0, composer, W = 1, H = 1; const mobile = matchMedia('(pointer: coarse)').matches;
  function setTier(t) {
    tier = clamp(t, 0, 3); const q = TIERS[tier]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr)); renderer.setSize(W, H, false); sun.castShadow = !!q.sh; game.fx.low = tier >= 2; composer?.dispose();
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.msaa })); composer.addPass(new RenderPass(scene, cam)); if (q.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .42, .45, 1.0)); composer.addPass(new OutputPass()); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, H);
    game.fx.pMat.uniforms.uScale.value = H * renderer.getPixelRatio() / (2 * Math.tan(cam.fov * Math.PI / 360)) * .8;
  }
  ui.setGfx = (g) => setTier(g === 'high' ? 0 : g === 'low' ? 3 : mobile ? 1 : 0);
  function resize() { W = innerWidth; H = innerHeight; cam.aspect = W / H; cam.updateProjectionMatrix(); ui.resize(W, H); setTier(tier); }
  addEventListener('resize', resize); tier = save.opt.gfx === 'high' ? 0 : save.opt.gfx === 'low' ? 3 : mobile ? 1 : 0; resize();

  // --- камера ---
  const cp = new THREE.Vector3(3, 3, 6), ct = new THREE.Vector3(0, 1, 0), look = new THREE.Vector3(), want = new THREE.Vector3(); let zoom = 0;
  function camera(dt) {
    const p = game.p, menu = game.state === 'menu', asp = W / H, portrait = asp < 1;
    if (menu) { const t = game.menuT * .22, a = .25 + Math.sin(t) * .22; want.set(p.x + Math.sin(a) * 5.4, 2.1, p.z + Math.cos(a) * 5.4 * (portrait ? 1.5 : 1)); look.set(p.x - (portrait ? 0 : 1.75), portrait ? .2 : 1.05, p.z); zoom = 0; }
    else { zoom = Math.min(1, zoom + dt * .9); const k = clamp(1.35 / asp, 1, 1.45), lead = .32; want.set(p.x + (p.mvx || 0) * lead, 23.2 * k, p.z + 13.6 * k + (p.mvz || 0) * lead * .6); look.set(p.x + (p.mvx || 0) * lead, .6, p.z - .6 + (p.mvz || 0) * lead * .6); }
    const s = menu ? 3 : lerp(2.5, 7, zoom); cp.x = damp(cp.x, want.x, s, dt); cp.y = damp(cp.y, want.y, s, dt); cp.z = damp(cp.z, want.z, s, dt); ct.x = damp(ct.x, look.x, s, dt); ct.y = damp(ct.y, look.y, s, dt); ct.z = damp(ct.z, look.z, s, dt);
    const sh = game.fx.shake ** 2 * .9; cam.position.copy(cp); cam.position.x += (Math.random() - .5) * sh; cam.position.y += (Math.random() - .5) * sh; cam.lookAt(ct); scene.fog.near = menu ? 9 : cp.y + 10; scene.fog.far = menu ? 26 : cp.y + 34;
    const gx = Math.round(p.x), gz = Math.round(p.z); sun.position.set(gx - 11, 25, gz + 9); sun.target.position.set(gx, 0, gz - 2);
  }

  let last = performance.now(), acc = 0, frames = 0, warm = 0;
  function frame(now) {
    requestAnimationFrame(frame); const raw = Math.min(.25, (now - last) / 1000); last = now; const dt = Math.min(raw, 1 / 20);
    input.poll(); const n = dt > 1 / 45 ? 2 : 1; for (let i = 0; i < n; i++) game.update(dt / n);
    camera(dt); game.render(); composer.render(); ui.frame(dt, cam);
    // если компьютер не тянет — плавно снижаем качество
    if (save.opt.gfx === 'auto' && game.state === 'play' && !document.hidden) { warm += raw; if (warm > 3) { acc += raw; frames++; if (acc > 2.5) { if (frames / acc < 42 && tier < 3) { setTier(tier + 1); warm = 1; } acc = frames = 0; } } }
  }
  window.__nedra = { game, ui, cam, setTier, get tier() { return tier; }, step: (dt) => game.update(dt), camera, renderer }; // для автотестов
  ui.menu(); requestAnimationFrame(frame);
}
(document.fonts?.load ? Promise.race([Promise.all([document.fonts.load('16px "Russo One"', 'Недра'), document.fonts.load('500 16px "Fira Sans Condensed"', 'Недра')]), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve()).then(boot, boot);
