// Процедурные low-poly модели: всё собирается из примитивов кодом, без внешних файлов.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();

// Деталь: геометрия + цвет + свечение + (для ног) точка вращения и фаза шага
export function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, glow = 0, leg = null, jitter = 0, shade = 0.12 } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  const pos = g.attributes.position, n = pos.count;
  if (jitter) {
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const h = (a) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + a) * 43758.5; return (v - Math.floor(v) - 0.5) * 2 * jitter; };
      pos.setXYZ(i, x + h(1), y + h(2), z + h(3));
    }
  }
  if (typeof s === 'number') s = [s, s, s];
  M.compose(V(...p), Q.setFromEuler(E.set(...r)), V(...s));
  g.applyMatrix4(M);
  const c = new THREE.Color(color), col = new Float32Array(n * 3), gl = new Float32Array(n), lg = new Float32Array(n * 4);
  for (let i = 0; i < n; i += 3) {
    // лёгкий разброс оттенка по граням — «живой» low-poly
    const v = Math.sin(pos.getX(i) * 91.7 + pos.getY(i) * 47.3 + pos.getZ(i) * 13.1) * 4375.5, k = 1 + (v - Math.floor(v) - 0.5) * 2 * shade * (glow ? 0.3 : 1);
    for (let j = i; j < i + 3; j++) { col[j * 3] = c.r * k; col[j * 3 + 1] = c.g * k; col[j * 3 + 2] = c.b * k; }
  }
  gl.fill(glow);
  if (leg) for (let i = 0; i < n; i++) lg.set([leg[0], leg[1], leg[2], 1], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1));
  g.setAttribute('aLeg', new THREE.BufferAttribute(lg, 4));
  return g;
}
export const merge = (parts) => { const g = mergeGeometries(parts); g.computeVertexNormals(); return g; };

const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cyl = (a, b, h, n = 7) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r, h, n = 5) => new THREE.ConeGeometry(r, h, n);

// сегмент между двумя точками
function limb(a, b, r1, r2, color, opt = {}, n = 5) {
  const A = V(...a), B = V(...b), d = B.clone().sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(r2, r1, len, n);
  g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)));
  return part(g, color, opt);
}
// шип: конус из точки в направлении
const spike = (a, dir, r, len, color, opt = {}) => { const d = V(...dir).normalize().multiplyScalar(len); return limb(a, [a[0] + d.x, a[1] + d.y, a[2] + d.z], r, 0.01, color, opt, 5); };

function legs(out, { n = 3, hipX = .3, hipY = .42, z0 = -.35, z1 = .35, reach = 1, knee = .8, r = .08, c1, c2 }) {
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : .5, z = z0 + (z1 - z0) * t, yaw = (t - .5) * 1.5;
    const hx = s * hipX, dx = Math.cos(yaw) * s, dz = Math.sin(yaw);
    const leg = [hx, z, (i % 2 ? Math.PI : 0) + (s > 0 ? Math.PI : 0)];
    const K = [hx + dx * reach * .45, knee, z + dz * reach * .45], F = [hx + dx * reach, 0, z + dz * reach];
    out.push(limb([hx, hipY, z], K, r * 1.25, r, c1, { leg }), limb(K, F, r * 1.05, r * .25, c2, { leg }));
    out.push(part(ico(r * 1.35, 0), c1, { p: K, leg }));
  }
}

export function buildEnemyGeo(type) {
  const o = [];
  if (type === 'swarmer') {
    const c = 0xe58a5e, d = 0x8c3f2a;
    o.push(part(ico(.3), c, { p: [0, .36, -.2], s: [1, .8, 1.25], jitter: .02 }), part(ico(.23), d, { p: [0, .36, .2], s: [1, .8, 1] }));
    o.push(part(ico(.06, 0), 0xffe36a, { p: [-.1, .44, .38], glow: 2.2 }), part(ico(.06, 0), 0xffe36a, { p: [.1, .44, .38], glow: 2.2 }));
    o.push(spike([-.1, .3, .36], [.2, -.1, 1], .05, .26, 0xf4dcb8), spike([.1, .3, .36], [-.2, -.1, 1], .05, .26, 0xf4dcb8));
    o.push(spike([0, .55, -.2], [0, 1, -.6], .07, .24, d));
    legs(o, { n: 3, hipX: .16, hipY: .34, z0: -.15, z1: .22, reach: .56, knee: .5, r: .045, c1: d, c2: 0x5e2a20 });
  } else if (type === 'grunt') {
    const c = 0xb5561f, d = 0x6b2c18, b = 0xe0a86a;
    o.push(part(ico(.5), c, { p: [0, .62, -.45], s: [1, .82, 1.2], jitter: .04 }), part(ico(.4), c, { p: [0, .58, .15], s: [1.05, .8, 1], jitter: .03 }));
    o.push(part(ico(.3), d, { p: [0, .55, .58], s: [1.1, .85, 1] }), part(ico(.36), b, { p: [0, .42, -.2], s: [.9, .6, 1.6] }));
    for (let i = 0; i < 4; i++) o.push(spike([0, .96 - i * .03, .05 - i * .27], [0, 1, -.7], .11 - i * .012, .34, 0xf0cf9a));
    for (const s of [-1, 1]) {
      o.push(limb([s * .16, .5, .75], [s * .3, .44, 1.02], .08, .06, 0xf0cf9a), limb([s * .3, .44, 1.02], [s * .1, .38, 1.22], .06, .015, 0xf0cf9a));
      o.push(part(ico(.075, 0), 0xc8ff4a, { p: [s * .15, .7, .78], glow: 2.6 }), part(ico(.05, 0), 0xc8ff4a, { p: [s * .25, .64, .7], glow: 2.6 }));
      o.push(part(ico(.24, 0), d, { p: [s * .3, .82, -.42], s: [.8, .5, 1.6], r: [0, 0, -s * .5] }));
    }
    legs(o, { n: 3, hipX: .28, hipY: .5, z0: -.35, z1: .38, reach: .95, knee: .95, r: .08, c1: d, c2: 0x47190f });
  } else if (type === 'spitter') {
    const c = 0x4c7a4a, d = 0x2b4a38;
    o.push(part(ico(.5), 0x9be84a, { p: [0, .85, -.42], s: [1, 1, 1.1], glow: .55, jitter: .03 }), part(ico(.4), c, { p: [0, .6, .1], s: [1, .85, 1.1], jitter: .03 }));
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; o.push(part(ico(.13, 0), 0xd4ff6a, { p: [Math.cos(a) * .36, 1.02 + Math.sin(a * 2) * .1, -.42 + Math.sin(a) * .38], glow: 1.4 })); }
    o.push(part(ico(.28), d, { p: [0, .72, .52], s: [1, .9, 1.1] }), limb([0, .7, .7], [0, .76, 1.05], .14, .09, c, {}, 7), part(cyl(.07, .07, .05), 0xb8ff3a, { p: [0, .77, 1.06], r: [1.4, 0, 0], glow: 2.4 }));
    for (const s of [-1, 1]) o.push(part(ico(.06, 0), 0xfff06a, { p: [s * .17, .9, .62], glow: 2.4 }), spike([s * .22, .85, .1], [s * .7, 1, -.2], .08, .32, 0xd8e8a0));
    legs(o, { n: 3, hipX: .26, hipY: .5, z0: -.3, z1: .34, reach: .9, knee: 1.0, r: .07, c1: c, c2: d });
  } else if (type === 'exploder') {
    const c = 0x7a2a1c, d = 0x451812;
    o.push(part(ico(.52), 0xff7a1e, { p: [0, .72, -.35], glow: 1.1, jitter: .05 }));
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; o.push(part(ico(.2, 0), c, { p: [Math.cos(a) * .44, .74 + Math.sin(a * 3) * .2, -.35 + Math.sin(a) * .44], s: [1, 1.2, 1] })); }
    o.push(part(ico(.3), c, { p: [0, .52, .25] }), part(ico(.2), d, { p: [0, .5, .52] }));
    for (const s of [-1, 1]) o.push(part(ico(.06, 0), 0xffe08a, { p: [s * .11, .6, .67], glow: 3 }), spike([s * .1, .42, .62], [-s * .1, -.1, 1], .05, .25, 0xf0cf9a));
    legs(o, { n: 3, hipX: .22, hipY: .46, z0: -.25, z1: .35, reach: .8, knee: .82, r: .06, c1: c, c2: d });
  } else if (type === 'guard') {
    const c = 0x6b5aa8, d = 0x3a2f63, m = 0xa99bd8;
    o.push(part(ico(.8), d, { p: [0, .85, -.5], s: [1.05, .8, 1.2], jitter: .05 }), part(ico(.62), d, { p: [0, .8, .35], s: [1.1, .8, 1] }));
    for (let i = 0; i < 4; i++) { const z = .62 - i * .44, w = 1 - Math.abs(i - 1.6) * .1; o.push(part(cyl(.86 * w, .98 * w, .42, 8), i % 2 ? c : m, { p: [0, 1.04, z], r: [Math.PI / 2 - .25, 0, 0], s: [1, 1, .74], jitter: .03 })); }
    o.push(part(ico(.42), c, { p: [0, .78, 1.0], s: [1.35, 1, .8], jitter: .03 }));
    for (const s of [-1, 1]) {
      o.push(limb([s * .3, .62, 1.2], [s * .62, .58, 1.55], .15, .12, m), limb([s * .62, .58, 1.55], [s * .2, .5, 1.95], .12, .02, 0xf0e6ff));
      o.push(part(ico(.1, 0), 0xff7a2a, { p: [s * .24, .98, 1.3], glow: 3 }), spike([s * .75, 1.35, .1], [s * .7, 1, -.1], .16, .55, m), spike([s * .7, 1.3, -.6], [s * .7, 1, -.4], .15, .5, m));
    }
    legs(o, { n: 3, hipX: .55, hipY: .7, z0: -.6, z1: .55, reach: 1.25, knee: 1.15, r: .14, c1: c, c2: d });
  } else if (type === 'boss') {
    const c = 0x5a2352, d = 0x2e1430, m = 0x9a3f74, g = 0xe04aff;
    o.push(part(ico(1.7, 2), c, { p: [0, 2.0, -1.7], s: [1.1, .9, 1.3], jitter: .07 }), part(ico(1.25, 2), c, { p: [0, 1.8, .4], s: [1.15, .85, 1], jitter: .06 }), part(ico(.95, 1), d, { p: [0, 1.6, 1.75], s: [1.2, .9, 1], jitter: .05 }));
    for (let i = 0; i < 4; i++) o.push(part(cyl(1.55 - i * .12, 1.75 - i * .12, .7, 9), i % 2 ? m : c, { p: [0, 2.3 - i * .03, .55 - i * .95], r: [Math.PI / 2 - .3, 0, 0], s: [1, 1, .72], jitter: .05 }));
    // кристаллы на спине
    const cr = [[0, 3.4, -1.2, 0, 1.7, .36], [.8, 3.1, -1.7, .5, 1.3, .28], [-.8, 3.1, -1.6, -.5, 1.4, .3], [.35, 3.2, -2.5, .25, 1.2, .26], [-.4, 3.2, -2.4, -.25, 1.05, .24], [.6, 2.9, -.3, .5, .9, .22], [-.6, 2.9, -.3, -.5, .95, .22]];
    for (const [x, y, z, t, h, r] of cr) o.push(part(cyl(r * .75, r, h, 6), g, { p: [x, y, z], r: [-.25, 0, -t], glow: 1.5 }), part(cone(r * .75, h * .4, 6), 0xff9aff, { p: [x + Math.sin(t) * h * .69, y + Math.cos(t) * h * .69 * .97, z - h * .17], r: [-.25, 0, -t], glow: 2 }));
    for (const s of [-1, 1]) {
      o.push(limb([s * .7, 1.3, 2.3], [s * 1.35, 1.2, 3.1], .32, .26, m, {}, 6), limb([s * 1.35, 1.2, 3.1], [s * .35, .95, 4.0], .26, .03, 0xf4d8ee, {}, 6));
      for (let i = 0; i < 3; i++) o.push(part(ico(.16 - i * .03, 0), 0xffb03a, { p: [s * (.3 + i * .28), 2.05 + i * .08, 2.45 - i * .22], glow: 3.4 }));
      for (let i = 0; i < 3; i++) o.push(spike([s * 1.4, 2.4, .3 - i * .95], [s, .8, -.3], .24, .9, 0xe0b4d4));
    }
    o.push(part(ico(.35, 0), 0xff5aff, { p: [0, 1.25, 2.55], glow: 1.8 }));
    legs(o, { n: 4, hipX: 1.05, hipY: 1.6, z0: -1.5, z1: 1.1, reach: 2.6, knee: 2.9, r: .27, c1: c, c2: d });
  }
  return merge(o);
}

// ---------- материал с анимацией ног / вспышкой / заморозкой ----------
export function creatureMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .62, metalness: .08 });
  m.userData.u = { uFlash: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFlash = m.userData.u.uFlash;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aGlow; attribute vec4 aLeg; varying float vGlow; varying vec4 vFx;
      #ifdef USE_INSTANCING
      attribute vec4 aFx;
      #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vGlow = aGlow; vFx = vec4(0.);
      #ifdef USE_INSTANCING
      vFx = aFx;
      if (aLeg.w > .5) {
        float ph = aFx.x + aLeg.z; float sw = sin(ph) * .42;
        vec2 d = transformed.xz - aLeg.xy; float c = cos(sw), s = sin(sw);
        transformed.xz = aLeg.xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
        transformed.y += max(0., cos(ph)) * .38 * length(d);
      } else { transformed.y += sin(aFx.x * 2.) * .035; }
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying float vGlow; varying vec4 vFx; uniform float uFlash;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor.rgb * vGlow * (1. - vFx.z * .7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.45, .85, 1.), vFx.z * .75);
      totalEmissiveRadiance += vec3(.05, .25, .4) * vFx.z;
      totalEmissiveRadiance += vec3(1., .12, .25) * vFx.w * pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.5) * 2.2;
      totalEmissiveRadiance += vec3(1., .82, .7) * max(vFx.y, uFlash) * 1.1;`);
  };
  return m;
}

// ---------- герой ----------
export function buildHero(mat) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mk = (parts, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(merge(parts), mat); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); parent.add(m); return m; };
  const OR = 0xf08a1c, DK = 0x2e3442, ST = 0x8b97ab, BEARD = 0xc9562a, SK = 0xe8ab82, CY = 0x5ae6ff;
  const boot = () => [part(box(.32, .24, .52), DK, { p: [0, -.42, .06] }), part(box(.34, .1, .56), 0x1b1f2a, { p: [0, -.52, .06] }), part(cyl(.16, .17, .4, 7), 0x50586b, { p: [0, -.14, 0] }), part(box(.26, .16, .12), OR, { p: [0, -.12, .15] })];
  const legL = mk(boot(), root, -.22, .57, 0), legR = mk(boot(), root, .22, .57, 0);
  mk([
    part(cyl(.5, .43, .62, 9), OR, { p: [0, .92, 0], s: [1, 1, .82] }),
    part(cyl(.45, .45, .13, 9), DK, { p: [0, .62, 0], s: [1.02, 1, .86] }), part(box(.2, .15, .08), 0xffd34a, { p: [0, .62, .38], glow: .5 }),
    part(box(.6, .3, .12), DK, { p: [0, 1.02, .35], r: [-.12, 0, 0] }),
    part(ico(.25, 1), OR, { p: [-.56, 1.16, 0], s: [1, .85, 1.1] }), part(ico(.25, 1), OR, { p: [.56, 1.16, 0], s: [1, .85, 1.1] }),
    part(cyl(.17, .2, .1, 7), ST, { p: [-.6, 1.02, 0] }), part(cyl(.17, .2, .1, 7), ST, { p: [.6, 1.02, 0] }),
    // ранец с баллонами
    part(box(.62, .62, .28), 0x474f63, { p: [0, 1.0, -.46] }), part(box(.4, .1, .06), CY, { p: [0, 1.12, -.62], glow: 2.4 }), part(box(.4, .05, .06), CY, { p: [0, .96, -.62], glow: 1.6 }),
    part(cyl(.12, .12, .6, 8), 0xd6452e, { p: [-.4, 1.04, -.44] }), part(cyl(.12, .12, .6, 8), 0xd6452e, { p: [.4, 1.04, -.44] }), part(ico(.12, 1), ST, { p: [-.4, 1.36, -.44] }), part(ico(.12, 1), ST, { p: [.4, 1.36, -.44] }),
    part(cyl(.02, .02, .5, 4), ST, { p: [.22, 1.5, -.5] }), part(ico(.045, 0), 0xff4a3a, { p: [.22, 1.77, -.5], glow: 3 }),
  ], body);
  const head = mk([
    part(ico(.3, 1), SK, { p: [0, .06, .04] }), part(ico(.09, 1), 0xd98a66, { p: [0, .02, .36] }),
    // борода и усы
    part(ico(.3, 1), BEARD, { p: [0, -.16, .2], s: [1.15, .95, .75], jitter: .02 }), part(ico(.24, 1), BEARD, { p: [0, -.38, .28], s: [1, 1.1, .7], jitter: .02 }), part(cone(.17, .36, 6), BEARD, { p: [0, -.62, .3], r: [Math.PI - .15, 0, 0] }),
    part(ico(.13, 0), 0xdd6c36, { p: [-.13, -.07, .34], s: [1.4, .7, .8], r: [0, 0, .35] }), part(ico(.13, 0), 0xdd6c36, { p: [.13, -.07, .34], s: [1.4, .7, .8], r: [0, 0, -.35] }),
    part(cyl(.06, .06, .08, 6), 0xffd34a, { p: [0, -.6, .34] }),
    // очки
    part(box(.46, .15, .14), DK, { p: [0, .13, .27] }), part(box(.17, .1, .05), CY, { p: [-.11, .13, .35], glow: 1.6 }), part(box(.17, .1, .05), CY, { p: [.11, .13, .35], glow: 1.6 }),
    // каска с фонарём
    part(new THREE.SphereGeometry(.4, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), OR, { p: [0, .16, 0], s: [1, .95, 1.05] }), part(cyl(.44, .46, .07, 12), ST, { p: [0, .18, .03] }), part(box(.12, .1, .74), DK, { p: [0, .5, 0], s: [1, 1, 1] }),
    part(cyl(.12, .1, .12, 8), DK, { p: [0, .36, .4], r: [Math.PI / 2, 0, 0] }), part(cyl(.09, .09, .04, 8), 0xfff2c0, { p: [0, .36, .47], r: [Math.PI / 2, 0, 0], glow: 1.8 }),
    part(cyl(.12, .12, .14, 7), DK, { p: [-.38, .06, 0], r: [0, 0, 1.57] }), part(cyl(.12, .12, .14, 7), DK, { p: [.38, .06, 0], r: [0, 0, 1.57] }),
  ], body, 0, 1.42, .02);
  const armR = new THREE.Group(); armR.position.set(.54, 1.08, .02); body.add(armR);
  const gun = mk([
    limb([0, 0, 0], [.02, -.22, .28], .12, .11, 0x50586b), limb([.02, -.22, .28], [-.12, -.2, .5], .13, .12, OR), part(ico(.12, 0), DK, { p: [-.13, -.2, .53] }),
    part(box(.18, .22, .62), DK, { p: [-.18, -.14, .62] }), part(box(.2, .1, .4), ST, { p: [-.18, -.02, .6] }), part(cyl(.055, .055, .5, 7), ST, { p: [-.18, -.12, 1.12], r: [Math.PI / 2, 0, 0] }), part(cyl(.085, .085, .14, 7), DK, { p: [-.18, -.12, 1.34], r: [Math.PI / 2, 0, 0] }),
    part(box(.21, .05, .3), 0xffb03a, { p: [-.18, -.13, .62], glow: 1.8 }), part(box(.1, .24, .14), OR, { p: [-.18, -.34, .7], r: [.2, 0, 0] }),
  ], armR);
  const armL = new THREE.Group(); armL.position.set(-.54, 1.08, .02); body.add(armL);
  mk([limb([0, 0, 0], [-.04, -.22, .26], .12, .11, 0x50586b), limb([-.04, -.22, .26], [.2, -.24, .62], .13, .12, OR), part(ico(.12, 0), DK, { p: [.22, -.24, .66] })], armL);
  const pickaxe = new THREE.Group(); pickaxe.position.set(.22, -.24, .66); armL.add(pickaxe);
  mk([limb([0, -.2, 0], [0, .85, .1], .04, .04, 0x8a5a34), limb([0, .82, .1], [0, .74, .62], .08, .015, ST), limb([0, .82, .1], [0, .74, -.42], .08, .015, ST), part(box(.13, .16, .16), OR, { p: [0, .82, .1] }), part(box(.05, .04, .3), CY, { p: [0, .88, .1], glow: 2 })], pickaxe);
  pickaxe.visible = false;
  return { root, body, head, legL, legR, armL, armR, gun, pickaxe };
}

// ---------- капсула ----------
export function buildPod(mat) {
  const g = new THREE.Group();
  const p = [], DK = 0x2e3442, OR = 0xf08a1c, ST = 0x7d889c;
  p.push(part(cyl(1.25, 1.45, 2.4, 8), ST, { p: [0, 2.0, 0], jitter: .01 }), part(cyl(.7, 1.25, .8, 8), OR, { p: [0, 3.6, 0] }), part(cyl(1.52, 1.52, .22, 8), OR, { p: [0, 1.05, 0] }), part(cyl(1.32, 1.32, .2, 8), DK, { p: [0, 2.9, 0] }));
  p.push(part(cone(1.1, 1.3, 8), DK, { p: [0, .35, 0], r: [Math.PI, 0, 0] }));
  p.push(part(box(1.1, 1.7, .2), DK, { p: [0, 1.95, 1.28] }), part(box(.86, 1.45, .1), 0x7dffb0, { p: [0, 1.95, 1.38], glow: 1.5 }));
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    p.push(limb([c * 1.3, 1.6, s * 1.3], [c * 2.2, 0, s * 2.2], .16, .13, DK), part(box(.5, .14, .5), OR, { p: [c * 2.2, .07, s * 2.2] }), part(box(.2, 1.5, .2), OR, { p: [c * 1.35, 2.1, s * 1.35] }), part(cyl(.22, .32, .5, 7), DK, { p: [c * 1.1, 3.3, s * 1.1] }));
  }
  p.push(part(cyl(.04, .04, .9, 4), ST, { p: [0, 4.4, 0] }), part(ico(.12, 0), 0xff4a3a, { p: [0, 4.9, 0], glow: 4 }));
  const m = new THREE.Mesh(merge(p), mat); m.castShadow = m.receiveShadow = true; g.add(m);
  return g;
}

export function buildChest(mat) {
  const p = [], OR = 0xffb02e, DK = 0x3a3350;
  p.push(part(box(1.1, .55, .75), DK, { p: [0, .32, 0] }), part(cyl(.4, .4, 1.1, 8), DK, { p: [0, .62, 0], r: [0, 0, Math.PI / 2], s: [1, 1, .92] }));
  for (const x of [-.45, 0, .45]) p.push(part(box(.12, .6, .8), OR, { p: [x, .33, 0], glow: .25 }));
  p.push(part(box(1.14, .08, .8), OR, { p: [0, .6, 0], glow: .5 }), part(box(.24, .26, .1), 0x7ff6ff, { p: [0, .56, .42], glow: 3 }));
  const m = new THREE.Mesh(merge(p), mat); m.castShadow = true; return m;
}

// ---------- мелочи для инстансинга ----------
export const G = {
  xp: () => merge([part(new THREE.OctahedronGeometry(.2, 0), 0xffffff, { s: [.8, 1.35, .8], glow: 1.25 })]),
  gold: () => merge([part(ico(.17, 0), 0xffc02e, { glow: .9, jitter: .03 }), part(ico(.1, 0), 0xffe27a, { p: [.14, -.03, .05], glow: 1.1 })]),
  heal: () => merge([part(box(.5, .16, .16), 0xff4a5e, { glow: 1.6 }), part(box(.16, .5, .16), 0xff4a5e, { glow: 1.6 }), part(ico(.3, 0), 0xffffff, { s: .5, glow: .6 })]),
  magnet: () => merge([part(new THREE.TorusGeometry(.24, .09, 5, 9, Math.PI), 0xc06aff, { glow: 1.6 }), part(box(.18, .2, .18), 0xffffff, { p: [-.24, -.1, 0], glow: 1 }), part(box(.18, .2, .18), 0xffffff, { p: [.24, -.1, 0], glow: 1 })]),
  bomb: () => merge([part(ico(.26, 1), 0x34303c, {}), part(new THREE.TorusGeometry(.27, .05, 4, 10), 0xff7a2a, { glow: 2.5, r: [1.57, 0, 0] }), part(cyl(.05, .05, .2, 5), 0xffd34a, { p: [0, .32, 0], glow: 2.5 })]),
  saw: () => {
    const p = [part(cyl(.42, .42, .07, 12), 0xb8c2d2, {}), part(cyl(.16, .16, .16, 8), 0xf08a1c, { glow: .4 })];
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; p.push(part(cone(.1, .26, 3), 0xe8f0ff, { p: [Math.cos(a) * .5, 0, Math.sin(a) * .5], r: [1.57, 0, -a - .5], glow: .7 })); }
    return merge(p);
  },
  grenade: () => merge([part(ico(.2, 1), 0x474f63, {}), part(cyl(.21, .21, .08, 8), 0xff7a2a, { glow: 3 })]),
  oreGold: () => { const p = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, r = .18 + i * .09; p.push(part(ico(.3 - i * .018, 0), i % 2 ? 0xffb81e : 0xffd34a, { p: [Math.cos(a) * r, .1 + (i % 3) * .1, Math.sin(a) * r], jitter: .05, glow: .32 })); } return merge(p); },
  oreXp: () => shards(0x1ccfc4, 0x5ff0e4, .55),
  oreHeal: () => { const p = []; for (let i = 0; i < 8; i++) { const a = i * 2.4, r = .12 + i * .08; p.push(part(ico(.2, 0), i % 2 ? 0xff3a55 : 0xff7a8a, { p: [Math.cos(a) * r, .15 + (i % 3) * .14, Math.sin(a) * r], s: [1, 1.5, 1], jitter: .03, glow: .45 })); } return merge(p); },
  crystal: () => shards(0x8a34f0, 0xc074ff, .75),
  mushroom: () => { const p = []; for (const [x, z, h, r] of [[0, 0, .7, .3], [.32, .15, .42, .2], [-.24, .24, .32, .16]]) p.push(limb([x, 0, z], [x * 1.1, h, z], .06, .045, 0xcfd8e8), part(new THREE.SphereGeometry(r, 7, 4, 0, 6.283, 0, 1.6), 0x2aa8ff, { p: [x * 1.1, h - .03, z], s: [1, .75, 1], glow: 1.1 })); return merge(p); },
  rock: () => merge([part(ico(.34, 0), 0x6d6a8c, { p: [0, .1, 0], jitter: .07, s: [1, .7, 1] }), part(ico(.18, 0), 0x5c5a7a, { p: [.34, .05, .14], jitter: .04 })]),
  stalag: () => merge([part(cone(.34, 1.5, 6), 0x5d5984, { p: [0, .7, 0], jitter: .05 }), part(cone(.2, .8, 5), 0x6d6896, { p: [.34, .35, .1], jitter: .04, r: [0, 0, -.15] })]),
  debris: () => merge([part(new THREE.TetrahedronGeometry(.17, 0), 0xffffff, { jitter: .03 })]),
};
function shards(c1, c2, glow) {
  const p = [];
  for (const [x, z, h, r, tx, tz] of [[0, 0, 1.25, .2, .05, .05], [.3, .05, .85, .15, .1, -.4], [-.28, .1, .9, .16, .1, .42], [.05, .32, .65, .13, .5, 0], [-.05, -.28, .75, .14, -.45, .1]])
    p.push(part(cyl(r * .7, r, h * .7, 5), c1, { p: [x - tz * h * .35, h * .33, z + tx * h * .35], r: [tx, 0, tz], glow }), part(cone(r * .7, h * .35, 5), c2, { p: [x - tz * h * .85, h * .83, z + tx * h * .85], r: [tx, 0, tz], glow: glow * 1.4 }));
  return merge(p);
}
