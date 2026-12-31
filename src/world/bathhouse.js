import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tileSet, woodSet, leatherNormal, canvasTex, tex, normalData, fbm, rng, smokeTex, softDot } from './textures.js';

export const TABLE_Y = 0.74, POOL_Y = 0.40;
const V3 = THREE.Vector3;
const CN = '"KaiTi","STKaiti","SimHei","Microsoft YaHei",sans-serif', HEI = '"SimHei","Microsoft YaHei",sans-serif';

export function buildBathhouse(scene, Q) {
  const W = { anim: [], group: new THREE.Group() }, G = W.group; scene.add(G);
  // ---------- 材质 ----------
  const T = {
    wall: tileSet({ n: 8, colors: [[226, 229, 222], [219, 224, 217], [231, 232, 224], [214, 221, 214]], seed: 2, dirt: .55, rough: .10, tilt: .55 }),
    band: tileSet({ n: 8, colors: [[74, 130, 128], [66, 120, 120], [82, 140, 134], [60, 112, 116]], grout: [170, 172, 162], seed: 4, dirt: .35, rough: .10, tilt: .7 }),
    pool: tileSet({ n: 16, colors: [[58, 128, 150], [72, 146, 164], [46, 108, 136], [98, 166, 176], [64, 134, 150]], grout: [180, 188, 184], seed: 6, dirt: .2, rough: .10, gap: .035, bevel: .06, tilt: .8 }),
    floor: tileSet({ n: 10, colors: [[150, 146, 134], [142, 139, 128], [158, 153, 139], [136, 134, 126]], grout: [92, 90, 82], seed: 8, dirt: .35, rough: .36, gap: .022, bevel: .05, tilt: .4, wet: 1, speck: 1 }),
    wood: woodSet(512, [168, 112, 62], 5), darkwood: woodSet(512, [112, 68, 40], 15),
  };
  const mat = (t, k, o = {}) => { const c = {}; for (const n of ['map', 'normalMap', 'roughnessMap']) if (t[n]) { c[n] = t[n].clone(); c[n].repeat.set(k[0], k[1]); c[n].needsUpdate = true; } return new THREE.MeshStandardMaterial({ ...c, roughness: 1, metalness: 0, ...o }); };
  const metal = new THREE.MeshStandardMaterial({ color: 0xc4c8ca, metalness: 1, roughness: .28 }), rust = new THREE.MeshStandardMaterial({ color: 0x8d9290, metalness: .85, roughness: .5 }), paintPipe = new THREE.MeshStandardMaterial({ color: 0xb9c2b6, roughness: .45 });
  const plas = (c, r = .32) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: .3, clearcoatRoughness: .2 });
  const add = (g, m, x = 0, y = 0, z = 0, cast = true, p = G) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; p.add(o); return o; };
  const X0 = -4.2, X1 = 4.2, Z0 = -4.4, Z1 = 2.4, H = 3.05;

  // ---------- 房间 ----------
  const TS = 1.2; // 一张贴图 = 1.2m
  const wallMat = (w, h) => mat(T.wall, [w / TS, h / TS]), bandMat = (w, h) => mat(T.band, [w / TS, h / TS]);
  const wall = (w, x, z, ry, holes = []) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; G.add(g); const b = 1.05;
    const m1 = add(new THREE.PlaneGeometry(w, b), bandMat(w, b), 0, b / 2, 0, false, g); m1.receiveShadow = true;
    const cap = add(new RoundedBoxGeometry(w, .05, .03, 2, .008), mat(T.band, [w / 1.2, .04], { color: 0x9fb8b0 }), 0, b + .02, .008, false, g);
    if (!holes.length) add(new THREE.PlaneGeometry(w, H - b), wallMat(w, H - b), 0, b + (H - b) / 2, 0, false, g);
    else { const s = new THREE.Shape([[-w / 2, b], [w / 2, b], [w / 2, H], [-w / 2, H]].map(p => new THREE.Vector2(...p))); for (const [hx, hy, hw, hh] of holes) s.holes.push(new THREE.Path([[hx - hw / 2, hy - hh / 2], [hx - hw / 2, hy + hh / 2], [hx + hw / 2, hy + hh / 2], [hx + hw / 2, hy - hh / 2]].map(p => new THREE.Vector2(...p)))); add(new THREE.ShapeGeometry(s), mat(T.wall, [1 / TS, 1 / TS]), 0, 0, 0, false, g); }
    return g; };
  const wins = [-2.7, -.9, .9, 2.9].map(x => [x, 2.32, 1.15, .78]);
  wall(X1 - X0, 0, Z0, 0, wins); wall(X1 - X0, 0, Z1, Math.PI); wall(Z1 - Z0, X0, (Z0 + Z1) / 2, Math.PI / 2); wall(Z1 - Z0, X1, (Z0 + Z1) / 2, -Math.PI / 2);
  const fl = add(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), mat(T.floor, [(X1 - X0) / 1.6, (Z1 - Z0) / 1.6]), 0, 0, (Z0 + Z1) / 2, false); fl.rotation.x = -Math.PI / 2; fl.material.envMapIntensity = 1.15; W.floor = fl;
  { // 天花：PVC 扣板 + 霉点
    const S = 512, n = fbm(S, 4, 5, 44), d = new Uint8Array(S * S * 4), h = new Float32Array(S * S); for (let i = 0; i < S * S; i++) { const x = (i % S) / S * 8 % 1, e = Math.min(x, 1 - x), g = e < .04 ? .7 : 1, m = Math.max(0, n[i] - .55) * 1.3; d[i * 4] = 222 * g * (1 - m); d[i * 4 + 1] = 222 * g * (1 - m * .9); d[i * 4 + 2] = 210 * g * (1 - m); d[i * 4 + 3] = 255; h[i] = Math.min(e / .06, 1); }
    const c = add(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), new THREE.MeshStandardMaterial({ map: tex(S, d, true), normalMap: tex(S, normalData(h, S, 2)), roughness: .42 }), 0, H, (Z0 + Z1) / 2, false); c.rotation.x = Math.PI / 2; for (const k of ['map', 'normalMap']) c.material[k].repeat.set((X1 - X0) / 1.6, (Z1 - Z0) / 1.6);
    for (const x of [-2.8, 0, 2.8]) add(new THREE.BoxGeometry(.16, .14, Z1 - Z0), new THREE.MeshStandardMaterial({ color: 0xd9d9cc, roughness: .7 }), x, H - .07, (Z0 + Z1) / 2, false);
  }
  // 窗：磨砂玻璃 + 铝框，亮度随时间变
  W.glass = new THREE.MeshBasicMaterial({ color: 0xffffff, map: canvasTex(256, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#fff'); l.addColorStop(1, '#b9c4c9'); g.fillStyle = l; g.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '120,140,150'},.10)`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 3, 0, 7); g.fill(); } for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h * .6; g.strokeStyle = 'rgba(90,110,120,.22)'; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 6, y + 30 + r() * 100); g.stroke(); } }) });
  for (const [x, y, w, h] of wins) { add(new THREE.PlaneGeometry(w, h), W.glass, x, y, Z0 - .10, false); const f = new THREE.MeshStandardMaterial({ color: 0xaab0b2, metalness: .8, roughness: .4 });
    for (const [a, b, c, d] of [[0, h / 2, w, .045], [0, -h / 2, w, .045], [-w / 2, 0, .045, h], [w / 2, 0, .045, h], [0, 0, .035, h]]) add(new THREE.BoxGeometry(c, d, .06), f, x + a, y + b, Z0 - .06, false); add(new RoundedBoxGeometry(w + .1, .04, .2, 2, .01), new THREE.MeshStandardMaterial({ color: 0xe4e4dc, roughness: .3 }), x, y - h / 2 - .02, Z0 - .02); }
  // 光柱
  W.shafts = new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: .06, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, map: canvasTex(256, 256, (g, w, h) => { const im = g.createImageData(w, h); const n = fbm(256, 6, 4, 9, 2); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / h, i = (y * w + x) * 4, a = Math.sin(u * Math.PI) ** 1.4 * Math.pow(1 - v, 1.3) * (.5 + n[i / 4] * .8); im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * a; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }) }); W.shafts.map.colorSpace = THREE.NoColorSpace;
  for (const [x, y, w] of wins) for (let k = 0; k < 3; k++) { const L = 3.4, g = new THREE.PlaneGeometry(w * .95, L); g.translate(0, -L / 2, 0); const m = add(g, W.shafts, x + .05, y + .3 - k * .28, Z0 + .02, false); m.receiveShadow = false; m.rotation.set(-.92, 0, .30, 'XYZ'); m.renderOrder = 5; }

  // ---------- 大池子 ----------
  const px0 = -4.2, px1 = 1.35, pz1 = -2.55, pw = px1 - px0, pd = pz1 - Z0, pm = (w, h) => mat(T.pool, [w / .8, h / .8]);
  { add(new THREE.PlaneGeometry(pw, pd), pm(pw, pd), (px0 + px1) / 2, .012, (Z0 + pz1) / 2, false).rotation.x = -Math.PI / 2;
    const ew = .26, eh = .52, marble = mat(T.wall, [4, .2], { color: 0xf2efe6 });
    add(new THREE.BoxGeometry(pw, eh - .05, ew - .05), pm(pw, eh), (px0 + px1) / 2, (eh - .05) / 2, pz1); add(new RoundedBoxGeometry(pw + .04, .055, ew, 3, .02), marble, (px0 + px1) / 2, eh - .025, pz1);
    add(new THREE.BoxGeometry(ew - .05, eh - .05, pd), pm(pd, eh), px1, (eh - .05) / 2, (Z0 + pz1) / 2); add(new RoundedBoxGeometry(ew, .055, pd + .1, 3, .02), marble, px1, eh - .025, (Z0 + pz1) / 2);
    const n1 = fbm(256, 5, 4, 71), wn = tex(256, normalData(n1, 256, 7)); W.waterN = wn; wn.repeat.set(3, 1.2);
    const m = new THREE.MeshPhysicalMaterial({ color: 0x4f9aa0, roughness: .05, metalness: 0, transparent: true, opacity: .80, normalMap: wn, normalScale: new THREE.Vector2(.5, .5), envMapIntensity: 1.3 }); W.poolMat = m;
    m.onBeforeCompile = s => { s.uniforms.uT = W.uT = { value: 0 }; s.fragmentShader = 'uniform float uT;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `vec3 a1=texture2D(normalMap,vNormalMapUv+vec2(uT*.021,uT*.013)).xyz*2.-1.; vec3 a2=texture2D(normalMap,vNormalMapUv*1.7+vec2(-uT*.017,uT*.023)).xyz*2.-1.; vec3 mapN=normalize(vec3((a1.xy+a2.xy)*normalScale,1.)); normal=normalize(tbn*mapN);`); };
    const w = add(new THREE.PlaneGeometry(pw - .1, pd), m, (px0 + px1) / 2 - .04, POOL_Y, (Z0 + pz1) / 2, false); w.rotation.x = -Math.PI / 2; w.renderOrder = 2;
    // 进水龙头 + 扶手
    const tap = new THREE.CatmullRomCurve3([new V3(-1.4, .52, Z0 + .02), new V3(-1.4, .75, Z0 + .06), new V3(-1.4, .78, Z0 + .22), new V3(-1.4, .68, Z0 + .28)]); add(new THREE.TubeGeometry(tap, 24, .028, 12), metal); W.tap = new V3(-1.4, .66, Z0 + .28);
    const rail = new THREE.CatmullRomCurve3([new V3(.2, .52, pz1 + .02), new V3(.2, 1.02, pz1), new V3(.2, 1.1, pz1 - .12), new V3(.2, 1.02, pz1 - .3), new V3(.2, .1, pz1 - .42)]); add(new THREE.TubeGeometry(rail, 40, .02, 12), metal);
  }
  // ---------- 淋浴区 ----------
  for (const [i, z] of [-3.7, -2.7, -1.7].entries()) { const x = X1 - .04;
    add(new THREE.CylinderGeometry(.013, .013, 1.25, 10), metal, x - .05, 1.55, z); const arm = new THREE.CatmullRomCurve3([new V3(x - .05, 2.17, z), new V3(x - .08, 2.24, z), new V3(x - .28, 2.22, z), new V3(x - .34, 2.12, z)]); add(new THREE.TubeGeometry(arm, 20, .012, 10), metal);
    const hd = add(new THREE.CylinderGeometry(.03, .085, .05, 24), metal, x - .35, 2.09, z); hd.rotation.z = -.25; add(new THREE.CylinderGeometry(.03, .03, .06, 16), metal, x - .06, 1.0, z).rotation.z = Math.PI / 2; add(new THREE.TorusGeometry(.028, .008, 8, 20), new THREE.MeshStandardMaterial({ color: 0xb02a22, roughness: .4 }), x - .11, 1.0, z).rotation.y = Math.PI / 2;
    if (i < 2) { const p = add(new RoundedBoxGeometry(1.0, 1.65, .05, 2, .012), wallMat(1.0, 1.65), X1 - .5, .95, z + .5); } }
  W.shower = [new V3(X1 - .37, 2.05, -3.7), new V3(X1 - .37, 2.05, -1.7)];
  // 顶部管道
  for (const [z, r, m] of [[-2.1, .045, paintPipe], [-2.24, .03, rust]]) { const p = add(new THREE.CylinderGeometry(r, r, X1 - X0, 14), m, 0, H - .2, z); p.rotation.z = Math.PI / 2; for (let x = -3.5; x < 4; x += 1.4) add(new THREE.CylinderGeometry(r * 1.25, r * 1.25, .05, 14), m, x, H - .2, z).rotation.z = Math.PI / 2; }

  // ---------- 灯管 ----------
  W.tubes = []; const tubeMat = W.tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .97, .9).multiplyScalar(3.2) });
  for (const [x, z] of [[-.05, -.15], [-2.7, -.6], [2.6, -.6], [-1.6, -3.3], [1.6, -3.3]]) { add(new RoundedBoxGeometry(1.3, .05, .16, 2, .015), new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: .5 }), x, H - .19, z, false); for (const dz of [-.04, .04]) { const t = add(new THREE.CylinderGeometry(.014, .014, 1.2, 10), tubeMat, x, H - .23, z + dz, false); t.rotation.z = Math.PI / 2; t.receiveShadow = false; } W.tubes.push([x, z]); }

  // ---------- 搓澡床 ----------
  const table = W.table = new THREE.Group(); G.add(table);
  const lnm = leatherNormal(); lnm.repeat.set(9, 3.6);
  { const L = 1.98, D = .74, bed = (g, x, z, col) => {
      const lea = new THREE.MeshPhysicalMaterial({ color: col, roughness: .5, normalMap: lnm, normalScale: new THREE.Vector2(.26, .26), clearcoat: .28, clearcoatRoughness: .2 });
      const top = add(new RoundedBoxGeometry(L, .10, D, 6, .036), lea, x, TABLE_Y - .05, z, true, g); add(new RoundedBoxGeometry(L + .02, .035, D + .02, 3, .012), metal, x, TABLE_Y - .115, z, true, g);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { add(new THREE.CylinderGeometry(.02, .02, TABLE_Y - .13, 14), metal, x + sx * (L / 2 - .1), (TABLE_Y - .13) / 2, z + sz * (D / 2 - .07), true, g); add(new THREE.CylinderGeometry(.027, .03, .04, 14), plas(0x222222, .7), x + sx * (L / 2 - .1), .02, z + sz * (D / 2 - .07), true, g); }
      for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(.011, .011, L - .2, 10), metal, x, .22, z + sz * (D / 2 - .07), true, g).rotation.z = Math.PI / 2; for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(.011, .011, D - .14, 10), metal, x + sx * (L / 2 - .1), .22, z, true, g).rotation.x = Math.PI / 2; return top; };
    W.bedTop = bed(table, 0, 0, 0x7c1f22); bed(G, -2.75, .1, 0x1f3f63);
    // 一次性塑料膜：薄、皱、反光
    const S = 512, a = fbm(S, 3, 5, 61, 5), b = fbm(S, 9, 4, 62, 4), h = new Float32Array(S * S); for (let i = 0; i < h.length; i++) h[i] = Math.pow(1 - Math.abs(a[i] * 2 - 1), 5) * .9 + Math.pow(1 - Math.abs(b[i] * 2 - 1), 6) * .5; const nm = tex(S, normalData(h, S, 4));
    const fg = new THREE.PlaneGeometry(1.9, .98, 60, 60); fg.rotateX(-Math.PI / 2); const p = fg.attributes.position; const r2 = fbm(64, 4, 3, 8); for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i); const e = Math.abs(z) - .352; let y = 0, zz = z; if (e > 0) { const t = Math.min(e / .06, 1); zz = Math.sign(z) * (.352 + .026 * Math.sin(t * 1.57) + (e > .06 ? .012 * Math.sin(x * 26) * (e - .06) * 8 : 0)); y = -(.026 * (1 - Math.cos(t * 1.57))) - Math.max(0, e - .06); } p.setXYZ(i, x, TABLE_Y + .0025 + y + (e < 0 ? r2[(Math.floor((x + 1) * 31) % 64) + 64 * (Math.floor((z + 1) * 31) % 64)] * .002 : 0), zz); } fg.computeVertexNormals();
    W.film = add(fg, new THREE.MeshPhysicalMaterial({ color: 0xeaf4f6, transparent: true, opacity: .055, roughness: .10, normalMap: nm, normalScale: new THREE.Vector2(.55, .55), envMapIntensity: 1.0, side: 2, depthWrite: false, specularIntensity: 1 }), 0, 0, 0, false, table); W.film.renderOrder = 1;
  }
  // 枕巾（叠好的毛巾）
  W.towelMat = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .95, sheen: .8, sheenRoughness: .6, sheenColor: new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), .5), normalMap: W._tn ||= (() => { const S = 256, a = fbm(S, 64, 2, 31), b = fbm(S, 4, 3, 33); return tex(S, normalData(a.map((v, i) => v * .6 + b[i]), S, 3)); })(), normalScale: new THREE.Vector2(.9, .9) });
  { const g = W.pillow = new THREE.Group(); table.add(g); for (let i = 0; i < 2; i++) add(new RoundedBoxGeometry(.25 - i * .012, .024, .34 - i * .015, 4, .0115), W.towelMat(0xb9b09c), 0, .012 + i * .022, 0, true, g); g.position.set(-.80, TABLE_Y + .002, 0); }

  // ---------- 小推车 / 水桶 / 瓶罐 ----------
  const cart = W.cart = new THREE.Group(); cart.position.set(1.34, 0, .30); G.add(cart);
  { for (const y of [.30, .62]) { add(new RoundedBoxGeometry(.46, .02, .62, 2, .008), metal, 0, y, 0, true, cart); for (const z of [-.31, .31]) add(new THREE.BoxGeometry(.46, .05, .008), metal, 0, y + .03, z, true, cart); } for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(.011, .011, .66, 10), metal, sx * .215, .36, sz * .295, true, cart);
    const prof = [[.0, 0], [.118, 0], [.124, .006], [.152, .225], [.160, .232], [.166, .230], [.166, .240], [.157, .243], [.147, .232], [.114, .012], [0, .012]].map(p => new THREE.Vector2(...p));
    const bucket = W.bucket = new THREE.Group(); bucket.position.set(-.02, .63, -.12); cart.add(bucket); const red = plas(0xb5251d, .3); red.side = 2; add(new THREE.LatheGeometry(prof, 48), red, 0, 0, 0, true, bucket);
    const h = add(new THREE.TorusGeometry(.162, .0045, 8, 40, Math.PI), metal, 0, .235, 0, true, bucket); h.rotation.set(-1.45, 0, 0); W.bucketWater = add(new THREE.CircleGeometry(.146, 40), new THREE.MeshPhysicalMaterial({ color: 0x6d8f8e, roughness: .04, transparent: true, opacity: .75, normalMap: W.waterN, normalScale: new THREE.Vector2(.12, .12), envMapIntensity: 1.4 }), 0, .195, 0, false, bucket); W.bucketWater.rotation.x = -Math.PI / 2;
    const bottle = (x, z, y, r, hh, c, cap, label) => { const g = new THREE.Group(); g.position.set(x, y, z); cart.add(g); add(new THREE.LatheGeometry([[0, 0], [r * .94, 0], [r, .006], [r, hh * .72], [r * .92, hh * .8], [r * .42, hh * .9], [r * .40, hh]].map(p => new THREE.Vector2(...p)), 32), plas(c), 0, 0, 0, true, g); add(new THREE.CylinderGeometry(r * .46, r * .46, hh * .10, 20), plas(cap), 0, hh * 1.04, 0, true, g);
      const lt = canvasTex(256, 160, (q, w, h) => { q.fillStyle = label[1]; q.fillRect(0, 0, w, h); q.fillStyle = label[2]; q.font = `bold ${label[0].length > 2 ? 58 : 84}px ${HEI}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(label[0], w / 2, h * .46); q.fillRect(20, h - 26, w - 40, 6); }); const l = add(new THREE.CylinderGeometry(r + .0006, r + .0006, hh * .42, 32, 1, true, -1.1, 2.2), new THREE.MeshStandardMaterial({ map: lt, roughness: .4 }), 0, hh * .38, 0, false, g); return g; };
    W.bottle = bottle(.13, .13, .63, .036, .20, 0x2f8f5b, 0xf2f2ee, ['浴液', '#eef7ee', '#1c6b3e']); bottle(.05, .20, .63, .032, .18, 0xf0efe8, 0x2b62a8, ['鲜奶', '#fdfdfb', '#2b62a8']); bottle(-.12, .22, .63, .042, .13, 0xdfe6ea, 0xb9322a, ['海盐', '#ffffff', '#b9322a']);
    for (let i = 0; i < 4; i++) add(new RoundedBoxGeometry(.30, .035, .20, 3, .015), W.towelMat([0xe8e4da, 0x9fc0cf, 0xe8e4da, 0xd9a9a0][i]), 0, .335 + i * .034, .14, true, cart); }
  // 墙边一摞塑料盆、木桶、长凳、拖鞋、小地滑牌
  { const pr = [[0, 0], [.13, 0], [.175, .11], [.19, .115], [.186, .122], [.170, .115], [.125, .01], [0, .01]].map(p => new THREE.Vector2(...p)); [0xd2443a, 0x3f79b5, 0xe3a83a, 0x3f9b77, 0xd2443a].forEach((c, i) => { const m = plas(c); m.side = 2; add(new THREE.LatheGeometry(pr, 40), m, 2.05, .02 + i * .03, -1.55).rotation.y = i; });
    const bench = new THREE.Group(); bench.position.set(-3.75, 0, -.9); G.add(bench); const wm = mat(T.wood, [2, .3]); for (let i = 0; i < 3; i++) add(new RoundedBoxGeometry(.115, .035, 1.7, 2, .01), wm, -.13 + i * .13, .45, 0, true, bench); for (const z of [-.7, .7]) for (const x of [-.13, .13]) add(new THREE.BoxGeometry(.05, .43, .05), wm, x, .215, z, true, bench);
    const woodB = (x, z, s) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); G.add(g); const n = 16, wm2 = mat(T.wood, [.3, 1]); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, m = add(new RoundedBoxGeometry(.062, .26, .018, 2, .004), wm2, Math.cos(a) * .15, .13, Math.sin(a) * .15, true, g); m.rotation.order = 'YXZ'; m.rotation.y = -a + Math.PI / 2; m.rotation.x = .10; } for (const y of [.06, .2]) { const t = add(new THREE.TorusGeometry(.152 + y * .10, .005, 8, 48), rust, 0, y, 0, true, g); t.rotation.x = Math.PI / 2; } add(new THREE.CylinderGeometry(.14, .14, .01, 24), wm2, 0, .02, 0, true, g); const w = add(new THREE.CircleGeometry(.15, 32), W.bucketWater.material, 0, .19, 0, false, g); w.rotation.x = -Math.PI / 2; };
    woodB(1.62, -2.15, 1); woodB(-3.45, .45, .9);
    const sl = (x, z, r, c) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; G.add(g); for (const s of [-1, 1]) { const m = add(new RoundedBoxGeometry(.095, .022, .265, 4, .010), plas(c, .6), s * .065, .012, (s > 0 ? .02 : 0), true, g); const st = add(new THREE.TorusGeometry(.046, .018, 8, 20, Math.PI), plas(c, .6), s * .065, .018, -.045 + (s > 0 ? .02 : 0), true, g); st.scale.set(1.05, .85, 2.4); } }; sl(-.62, .62, .25, 0x2d62a0); W.slippers = sl; sl(-3.4, -1.3, 1.8, 0xa33d33); sl(-3.38, -.75, 1.4, 0x3a7f5c); sl(-2.4, -2.28, .1, 0x2d62a0);
    const wf = canvasTex(256, 420, (g, w, h) => { g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1b1b'; g.beginPath(); g.moveTo(128, 40); g.lineTo(220, 190); g.lineTo(36, 190); g.fill(); g.fillStyle = '#f2c21a'; g.font = `bold 110px ${HEI}`; g.textAlign = 'center'; g.fillText('!', 128, 178); g.fillStyle = '#1b1b1b'; g.font = `bold 58px ${HEI}`; g.fillText('小心地滑', 128, 290); g.font = 'bold 30px Arial'; g.fillText('WET FLOOR', 128, 345); }); const wm3 = new THREE.MeshStandardMaterial({ map: wf, roughness: .45, side: 2 }); for (const s of [-1, 1]) { const m = add(new THREE.PlaneGeometry(.28, .5), wm3, 2.7, .24, -.75 + s * .1); m.rotation.set(-s * .22, s < 0 ? Math.PI : 0, 0, 'YXZ'); }
  }
  // 柱子
  add(new THREE.BoxGeometry(.34, H, .34), wallMat(.34 * 1, H), -3.0, H / 2, -2.1);
  // ---------- 门帘、桑拿房、价目牌、标语、钟 ----------
  { const door = new THREE.Group(); door.position.set(X1 - .01, 0, .55); door.rotation.y = -Math.PI / 2; G.add(door); add(new THREE.PlaneGeometry(1.0, 2.1), new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1 }), 0, 1.05, .004, false, door); const fr = mat(T.darkwood, [.2, 2]); for (const [x, y, w, h] of [[-.54, 1.07, .09, 2.14], [.54, 1.07, .09, 2.14], [0, 2.15, 1.17, .09]]) add(new RoundedBoxGeometry(w, h, .07, 2, .01), fr, x, y, .03, true, door);
    const ct = canvasTex(512, 900, (g, w, h) => { g.fillStyle = '#22457c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 260; i++) { g.beginPath(); g.moveTo(i * 2, 0); g.lineTo(i * 2, h); g.stroke(); } g.fillStyle = '#f3efe2'; g.beginPath(); g.arc(w / 2, 300, 150, 0, 7); g.fill(); g.fillStyle = '#22457c'; g.font = `bold 210px ${CN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('浴', w / 2, 305); g.fillStyle = '#f3efe2'; g.font = `bold 70px ${CN}`; g.fillText('男 宾 部', w / 2, 560); });
    const cg = new THREE.PlaneGeometry(1.0, 1.55, 48, 24), cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i); cp.setZ(i, Math.sin(x * 34) * .02 * (1 - (y + .77) / 2.2) + (Math.abs(x) < .012 ? -.01 : 0)); } cg.computeVertexNormals(); W.curtain = add(cg, new THREE.MeshStandardMaterial({ map: ct, roughness: .95, side: 2 }), 0, 1.34, .05, true, door); }
  { const s = new THREE.Group(); s.position.set(X0 + .01, 0, .9); s.rotation.y = Math.PI / 2; G.add(s); const wm = mat(T.wood, [1, 1.5]); for (let i = 0; i < 8; i++) add(new RoundedBoxGeometry(.108, 2.0, .05, 2, .008), wm, -.385 + i * .11, 1.0, .03, true, s); W.sauna = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, .42, .12).multiplyScalar(1.6) }); add(new THREE.CircleGeometry(.15, 32), W.sauna, 0, 1.5, .058, false, s); add(new THREE.TorusGeometry(.155, .018, 10, 40), mat(T.darkwood, [1, .2]), 0, 1.5, .06, true, s); const sg = canvasTex(512, 160, (g, w, h) => { g.fillStyle = '#4b2a16'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0c987'; g.font = `bold 100px ${CN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('桑 拿 房', w / 2, h / 2 + 4); }); add(new THREE.BoxGeometry(.6, .19, .03), [null, null, null, null, new THREE.MeshStandardMaterial({ map: sg, roughness: .6 }), null].map(m => m || wm), 0, 2.2, .02, true, s); }
  { const bt = canvasTex(1024, 720, (g, w, h) => { g.fillStyle = '#23382f'; g.fillRect(0, 0, w, h); const r = rng(6); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${r() * .02})`; g.fillRect(r() * w, r() * h, 60 + r() * 120, 8 + r() * 20); } g.textAlign = 'center'; g.fillStyle = '#f4e6b0'; g.font = `bold 84px ${CN}`; g.fillText('搓 澡 价 目 表', w / 2, 100); g.strokeStyle = '#f4e6b0'; g.lineWidth = 3; g.beginPath(); g.moveTo(120, 128); g.lineTo(w - 120, 128); g.stroke(); g.font = `58px ${CN}`; [['普通搓澡', '20 元'], ['海盐搓', '30 元'], ['牛奶浴液', '加 15 元'], ['敲背 · 松骨', '加 20 元'], ['拔 火 罐', '加 30 元']].forEach(([a, b], i) => { const y = 212 + i * 88; g.fillStyle = '#f7f7f2'; g.textAlign = 'left'; g.fillText(a, 130, y); g.textAlign = 'right'; g.fillStyle = '#ffd87a'; g.fillText(b, w - 130, y); }); g.textAlign = 'center'; g.fillStyle = '#ff9c8a'; g.font = `44px ${CN}`; g.fillText('搓不干净 · 不收钱', w / 2, 672); });
    const wood = mat(T.darkwood, [1, .1]); const b = add(new RoundedBoxGeometry(1.32, .94, .04, 2, .01), wood, 1.95, 1.40, Z0 + .03); add(new THREE.PlaneGeometry(1.24, .86), new THREE.MeshStandardMaterial({ map: bt, roughness: .75 }), 1.95, 1.40, Z0 + .052, false);
    const ban = (txt, x, y, z, w, ry = 0) => { const t = canvasTex(txt.length * 128, 150, (g, W2, h) => { g.fillStyle = '#b3201c'; g.fillRect(0, 0, W2, h); g.fillStyle = '#ffe08a'; g.font = `bold 96px ${CN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...txt].forEach((c, i) => g.fillText(c, 64 + i * 128, h / 2 + 5)); }); const m = add(new THREE.PlaneGeometry(w, w * 150 / (txt.length * 128)), new THREE.MeshStandardMaterial({ map: t, roughness: .55 }), x, y, z, false); m.rotation.y = ry; return m; };
    ban('搓去一身泥轻松又如意', -1.5, 1.60, Z0 + .02, 2.6); ban('高血压心脏病患者慎入池', X0 + .02, 2.55, -1.9, 2.3, Math.PI / 2); ban('东风大众浴池', X1 - .02, 2.6, .55, 1.6, -Math.PI / 2); }
  { const c = new THREE.Group(); c.position.set(0.02, 1.86, Z0 + .03); G.add(c); const f = canvasTex(256, 256, (g) => { g.fillStyle = '#f6f3e8'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#222'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.2832; g.fillText(i, 128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); } for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832; g.fillRect(128 + Math.sin(a) * 114 - 1.5, 128 - Math.cos(a) * 114 - 1.5, 3, 3); } g.fillStyle = '#b3201c'; g.font = `20px ${CN}`; g.fillText('东风浴池', 128, 176); });
    add(new THREE.CircleGeometry(.17, 48), new THREE.MeshStandardMaterial({ map: f, roughness: .3 }), 0, 0, .012, false, c); add(new THREE.TorusGeometry(.176, .016, 12, 48), plas(0x8b1c18), 0, 0, .01, true, c); const hd = (l, w, z, col = 0x1a1a1a) => { const g = new THREE.BoxGeometry(w, l, .003); g.translate(0, l * .42, 0); return add(g, new THREE.MeshStandardMaterial({ color: col, roughness: .4 }), 0, 0, z, false, c); }; W.hourHand = hd(.095, .010, .018); W.minHand = hd(.135, .007, .022); W.secHand = hd(.14, .003, .025, 0xc03020); }
  // 收音机（窗台）
  { const r = W.radio = new THREE.Group(); r.position.set(-.9, 1.955, Z0 + .03); G.add(r); add(new RoundedBoxGeometry(.30, .17, .09, 3, .015), plas(0x7a2f22, .45), 0, .085, 0, true, r); const gr = canvasTex(256, 128, g => { g.fillStyle = '#cbb98f'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#3a2f22'; for (let y = 8; y < 120; y += 8) for (let x = 8; x < 150; x += 8) { g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); } g.fillStyle = '#fff3c9'; g.fillRect(164, 14, 80, 34); g.fillStyle = '#c03020'; g.fillRect(200, 14, 3, 34); g.fillStyle = '#222'; g.beginPath(); g.arc(184, 88, 17, 0, 7); g.arc(226, 88, 17, 0, 7); g.fill(); }); add(new THREE.PlaneGeometry(.27, .135), new THREE.MeshStandardMaterial({ map: gr, roughness: .5 }), 0, .085, .0465, false, r); const an = add(new THREE.CylinderGeometry(.002, .002, .34, 6), metal, .11, .32, 0, true, r); an.rotation.z = -.4; }

  // ---------- 灯光 ----------
  const L = W.lights = {};
  const key = L.key = new THREE.SpotLight(0xffeed8, 12.5, 8, .86, .75, 1.8); key.position.set(-.55, 2.78, .42); key.target.position.set(.05, .7, -.05); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = .8; key.shadow.camera.far = 4; key.shadow.bias = -.0004; key.shadow.normalBias = .006; key.shadow.radius = 7; key.shadow.intensity = .82; key.shadow.blurSamples = 12; G.add(key, key.target);
  const fill = L.fill = new THREE.SpotLight(0xdff0ff, 6, 8, .9, .9, 1.8); fill.position.set(1.15, 2.78, -.75); fill.target.position.set(0, .7, 0); G.add(fill, fill.target);
  const sun = L.sun = new THREE.DirectionalLight(0xffd9a0, 2.2); sun.position.set(-3.6, 5.2, -8.0); sun.target.position.set(.6, .3, -1.2); G.add(sun, sun.target);
  for (const [x, z, i] of [[-2.4, -2.9, 5], [2.6, -2.9, 5], [-2.8, .2, 2.6], [2.9, .3, 3.2]]) { const p = new THREE.PointLight(0xf3f6ee, i, 6.5, 1.7); p.position.set(x, H - .45, z); G.add(p); (L.pts ||= []).push(p); }
  L.hemi = new THREE.HemisphereLight(0xe9f2f0, 0x8a7f70, .28); G.add(L.hemi);
  // 太阳只能照进窗户：用窗户形状的光斑贴在地上（避免整屋漏光）
  sun.visible = false;
  W.sunPatch = new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, map: canvasTex(128, 128, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.filter = 'blur(6px)'; g.fillStyle = '#fff'; g.fillRect(18, 18, 42, 92); g.fillRect(68, 18, 42, 92); }) }); for (const x of [-1.6, .3, 2.2]) { const m = add(new THREE.PlaneGeometry(1.2, 1.35), W.sunPatch, x + .35, .006, -1.55, false); m.rotation.x = -Math.PI / 2; m.rotation.z = .3; m.receiveShadow = false; m.renderOrder = 1; }

  // ---------- 蒸汽 ----------
  const smk = [smokeTex(256, 40), smokeTex(256, 41)]; W.steam = []; const r = rng(99);
  const puff = (x, y, z, s, a, tint = 0xffffff) => { const m = new THREE.SpriteMaterial({ map: smk[(r() * 2) | 0], transparent: true, opacity: 0, depthWrite: false, color: tint, rotation: r() * 6.28, fog: false }); const p = new THREE.Sprite(m); p.scale.setScalar(s); p.position.set(x, y, z); p.renderOrder = 6; G.add(p); W.steam.push({ p, m, x, y, z, s, a, t: r() * 10, sp: .06 + r() * .06, rs: (r() - .5) * .08 }); };
  for (let i = 0; i < 22; i++) puff(-4 + r() * 5.4, .5 + r() * .3, -4.2 + r() * 1.6, 1.0 + r() * 1.1, .10, 0xd4dedb); for (let i = 0; i < 9; i++) puff(3.0 + r() * 1.0, .5 + r() * .8, -3.8 + r() * 2.4, 1.0 + r(), .07, 0xd4dedb); for (let i = 0; i < 9; i++) puff(-3.6 + r() * 7.2, 1.9 + r() * .7, -3.4 + r() * 2.6, 2.2 + r(), .035, 0xd4dedb);

  // ---------- 时间推移：0..1 = 早 9 点到晚 9 点 ----------
  const lerpC = (stops, t) => { let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++; const [a, A] = stops[i], [b, B] = stops[i + 1]; return new THREE.Color(...A).lerp(new THREE.Color(...B), Math.min(1, Math.max(0, (t - a) / (b - a)))); };
  W.setTime = t => { const g = lerpC([[0, [1.5, 1.28, .98]], [.3, [1.5, 1.5, 1.46]], [.58, [1.45, 1.18, .78]], [.68, [1.7, .92, .34]], [.77, [1.35, .50, .11]], [.85, [.34, .20, .13]], [.92, [.08, .09, .16]], [1, [.04, .055, .12]]], t); W.glass.color.copy(g); W.shafts.color.setRGB(g.r, g.g * .92, g.b * .8).multiplyScalar(.66); W.shafts.opacity = .055 * Math.min(1, g.r); W.sunPatch.color.copy(g); W.sunPatch.opacity = .10 * Math.min(1, g.r) * (t < .8 ? 1 : 0); L.pts[0].color.setRGB(.95, .97, .93).lerp(g.clone().multiplyScalar(.35), .35); L.hemi.intensity = .08 + .08 * Math.min(1, g.r / 2); };
  W.setClock = h => { W.hourHand.rotation.z = -h / 12 * 6.28319; W.minHand.rotation.z = -(h % 1) * 6.28319; };
  W.setTime(.1); W.setClock(9);
  W.update = (dt, t) => { if (W.uT) W.uT.value = t; W.waterN.offset.set(t * .01, t * .007); W.secHand.rotation.z = -Math.floor(t) / 60 * 6.28319;
    for (const s of W.steam) { s.t += dt * s.sp; const u = s.t % 1; s.p.position.set(s.x + Math.sin(s.t * 2.1 + s.s) * .25, s.y + u * 1.25, s.z + Math.cos(s.t * 1.7) * .15); s.m.opacity = s.a * Math.sin(u * Math.PI); s.m.rotation += s.rs * dt; s.p.scale.setScalar(s.s * (.7 + u * .8)); }
    W.curtain.rotation.y = Math.sin(t * .6) * .012; };
  return W;
}
