import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { loadModel, makeGeometry } from './loader.js';
import { makeSkinMaterial, patchCloth, makeDepthMaterial } from './skin.js';
import { rng } from '../world/textures.js';
THREE.Mesh.prototype.raycast = acceleratedRaycast;
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, E3 = THREE.Euler;
const q = (x = 0, y = 0, z = 0, o = 'XYZ') => new Q4().setFromEuler(new E3(x, y, z, o));
const PARENT = { pelvis: null, spine: 'pelvis', chest: 'spine', neck: 'chest', head: 'neck', uarmL: 'chest', farmL: 'uarmL', handL: 'farmL', uarmR: 'chest', farmR: 'uarmR', handR: 'farmR', thighL: 'pelvis', shankL: 'thighL', footL: 'shankL', thighR: 'pelvis', shankR: 'thighR', footR: 'shankR' };
const JOF = { pelvis: 'pelvis', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head', uarm: 'shoulder', farm: 'elbow', hand: 'wrist', thigh: 'hip', shank: 'knee', foot: 'ankle' };
export const PART = { back: 1, waist: 2, chest: 3, belly: 4, arm: 5, thigh: 6, shank: 7, foot: 8, hand: 9, neck: 10, head: 11, shorts: 12 };

// 姿势：左侧欧拉角，右侧自动镜像；twist = 手绕小臂轴
export const POSES = {
  stand: { L: { uarm: [.05, 0, -.43], farm: [-.18, 0, 0], hand: [0, 0, .05] } },
  prone: { L: { uarm: [-.20, 0, -.33], farm: [.10, 0, .02], thigh: [0, .06, .02], shank: [.02, 0, 0], foot: [1.22, .10, 0] }, twist: 1.25, C: { neck: [.08, .48, 0], head: [.05, .62, .04], chest: [.02, 0, 0] } },
  supine: { L: { uarm: [.16, 0, -.24], farm: [-.06, 0, .02], thigh: [0, .14, .0], shank: [.05, .10, 0], foot: [.62, .16, 0] }, twist: -.25, C: { neck: [.06, 0, 0], head: [.02, .04, 0] } },
  side: { L: { uarm: [-.9, 0, -.45], farm: [-.9, 0, 0], thigh: [-.65, 0, .02], shank: [.95, 0, 0], foot: [.6, 0, 0] }, R: { uarm: [-.5, 0, .3], farm: [-.6, 0, 0], thigh: [-.25, 0, 0], shank: [.5, 0, 0], foot: [.7, 0, 0] }, C: { neck: [.15, 0, 0], head: [.1, 0, 0] } },
  soak: { L: { uarm: [.35, 0, .55], farm: [-.5, .3, .35], thigh: [-1.42, .18, 0], shank: [1.0, 0, 0], foot: [.4, 0, 0] }, C: { neck: [-.08, 0, 0], head: [-.10, 0, 0], spine: [-.05, 0, 0] } },
  sit: { L: { uarm: [-.55, 0, -.30], farm: [-.55, .1, -.12], thigh: [-1.50, .16, 0], shank: [1.50, 0, 0], foot: [0, 0, 0] }, C: { spine: [.10, 0, 0], neck: [.10, 0, 0] } },
};
const mirror = a => [a[0], -a[1], -a[2]];
export function poseQuats(P, axis) {
  const o = {}; for (const b in PARENT) o[b] = new Q4(); const set = (b, a) => a && o[b].copy(q(...a));
  for (const k in P.C || {}) set(k, P.C[k]); for (const k in P.L || {}) { set(k + 'L', P.L[k]); set(k + 'R', P.R?.[k] ?? mirror(P.L[k])); }
  if (P.twist) { o.farmL.multiply(new Q4().setFromAxisAngle(axis.L, P.twist * .35)); o.farmR.multiply(new Q4().setFromAxisAngle(axis.R, -P.twist * .35)); o.handL.multiply(new Q4().setFromAxisAngle(axis.L, P.twist * .75)); o.handR.multiply(new Q4().setFromAxisAngle(axis.R, -P.twist * .75)); }
  return o;
}
export const GX = 220, GZ = 104, CELL = .01, X00 = -1.10, Z00 = -.52; // 高度场

export class Person {
  constructor(opt) { this.opt = opt; this.group = new THREE.Group(); this.root = new THREE.Group(); this.group.add(this.root); this.t = Math.random() * 9; this.face = { frown: 0, smile: 0, open: 0, brow: 0 }; this.faceT = { frown: 0, smile: .15, open: 0, brow: 0 }; this.eye = 0; this.eyeT = 0; this.look = new THREE.Vector2(); this.blink = 2; }
  async load() {
    const o = this.opt, lod = o.lod ? 'lo_' : 'body_', m = await loadModel(lod + o.type), J = m.meta.joints; this.J = J;
    const bones = this.bones = {}, list = []; const jp = b => { const k = b.replace(/[LR]$/, ''), p = J[JOF[k]]; return new V3(b.endsWith('R') ? -p[0] : p[0], p[1], p[2]); };
    for (const b of m.meta.bones) { const B = new THREE.Bone(); B.name = b; bones[b] = B; list.push(B); }
    for (const b of m.meta.bones) { const p = PARENT[b]; if (p) { bones[p].add(bones[b]); bones[b].position.copy(jp(b).sub(jp(p))); } else { this.root.add(bones[b]); bones[b].position.copy(jp(b)); } }
    this.jp = jp; const ax = jp('handL').sub(jp('farmL')).normalize(); this.axis = { L: ax, R: new V3(-ax.x, ax.y, ax.z) };
    this.root.updateMatrixWorld(true); const skel = this.skel = new THREE.Skeleton(list); this.root.scale.setScalar(o.scale ?? 1); this.root.updateMatrixWorld(true);
    const fat = { normal: .3, strong: .2, fat: 1, oldman: .15, slim: 0 }[o.type];
    this.mat = makeSkinMaterial({ tone: o.tone, hair: o.hairColor, grime: o.grimeColor, scalp: o.hair === 'bald' ? .06 : o.hair === 'ring' ? .25 : .75, stubble: o.stubble, age: o.type === 'oldman' ? 1 : 0, tattoo: o.tattoo, states: !o.lod }); const u = this.u = this.mat.userData.u; u.uFat.value = fat;
    const geo = makeGeometry(m, n => n !== 'shorts'); this.geo = geo; const F = o.face; // 脸型差异：w 宽窄 j 下巴 n 鼻子 b 眉骨 c 腮帮
    if (F) { const P = geo.attributes.position.array, g = (a, b, r) => Math.exp(-((a - b) * (a - b)) / (r * r)); for (let i = 0; i < P.length; i += 3) { const y = P[i + 1]; if (y < 1.47) continue; const x = P[i], ax = Math.abs(x), z = P[i + 2], k = Math.min(1, (y - 1.47) / .05), f = Math.max(0, Math.min(1, (z + .01) / .06)); let dx = x * (F.w || 0) * k; const ny = g(y, 1.572, .022) * g(ax, 0, .017) * Math.max(0, Math.min(1, (z - .078) / .014)); P[i + 2] += ny * (F.n || 0) * .010 + g(y, 1.507, .014) * g(ax, 0, .024) * f * (F.j || 0) * .009 + g(y, 1.620, .009) * g(ax, .030, .024) * f * (F.b || 0) * .005; dx += Math.sign(x) * (g(y, 1.552, .026) * g(ax, .055, .020) * (F.c || 0) * .009 + ny * ax * (F.nw || 0) * .5); P[i + 1] += g(y, 1.500, .018) * f * (F.l || 0) * -.008; P[i] += dx; } } const nv = this.nv = geo.attributes.position.count;
    if (!o.lod) { this.S = new Float32Array(nv * 4); this.S2 = new Float32Array(nv * 4); this.a1 = new THREE.BufferAttribute(new Uint8Array(nv * 4), 4, true).setUsage(THREE.DynamicDrawUsage); this.a2 = new THREE.BufferAttribute(new Uint8Array(nv * 4), 4, true).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aState', this.a1); geo.setAttribute('aState2', this.a2); }
    const skinned = (g, mt) => { const s = new THREE.SkinnedMesh(g, mt); s.frustumCulled = false; s.castShadow = !o.noShadow; s.receiveShadow = true; this.group.add(s); s.bindMode = 'detached'; s.bind(skel, new THREE.Matrix4()); if (s.castShadow) s.customDepthMaterial = this.dm ||= makeDepthMaterial(u); return s; };
    this.mesh = skinned(geo, this.mat);
    u.uClothWet = { value: .2 }; const sh = patchCloth(new THREE.MeshStandardMaterial({ color: o.shorts ?? 0x2b4a78, side: 2 }), u); this.shorts = skinned(makeGeometry(m, n => n === 'shorts'), sh);
    this.ready = true; this.makeHair(m); this.setPose('stand');
    if (!o.lod) { this.lo = makeGeometry(await loadModel('lo_' + o.type)); this.rayMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: 2 })); this.rayMesh.visible = false; this.initGrime(); }
    return this;
  }
  // ---- 头发/眉毛：实例化发丝 ----
  makeHair(m) {
    const o = this.opt, g = this.geo, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.aTint, r = rng((o.seed ?? 1) * 97), hd = this.jp('head');
    const len = { buzz: .011, short: .026, mid: .046, ring: .020, bald: 0 }[o.hair ?? 'short'], strands = [];
    const cand = []; for (let i = 0; i < P.count; i++) if (P.getY(i) > 1.5 && T.getY(i) > .55) { const y = P.getY(i); if (o.hair === 'ring' && (y > 1.665 || (P.getZ(i) > .02 && y > 1.63))) continue; cand.push(i); }
    const n = len ? Math.min(o.lod ? 1200 : 11000, cand.length * 4) : 0, up = new V3(0, 1, 0), M = new THREE.Matrix4(), p = new V3(), nn = new V3(), d = new V3(), s = new V3(), b = new V3();
    const put = (i, L, w, dir, jitter) => { p.fromBufferAttribute(P, i); nn.fromBufferAttribute(N, i).normalize(); p.x += (r() - .5) * .003; p.y += (r() - .5) * .003; p.z += (r() - .5) * .003; d.copy(dir).addScaledVector(nn, -dir.dot(nn)).normalize(); const k = jitter; d.x += (r() - .5) * k; d.y += (r() - .5) * k; d.z += (r() - .5) * k; d.multiplyScalar(this.lay ?? .9).add(nn).normalize(); s.crossVectors(d, nn).normalize(); b.crossVectors(s, d).normalize(); const l = L * (.65 + r() * .7); M.makeBasis(s.clone().multiplyScalar(w), d.clone().multiplyScalar(l), b.clone().multiplyScalar(l)); p.addScaledVector(nn, -.0008); M.setPosition(p.x - hd.x, p.y - hd.y, p.z - hd.z); strands.push(M.clone()); };
    this.lay = o.hair === 'buzz' ? .5 : o.hair === 'mid' ? 5.5 : 3.6; const dir = new V3();
    for (let k = 0; k < n; k++) { const i = cand[(r() * cand.length) | 0], x = P.getX(i), y = P.getY(i), z = P.getZ(i); dir.set(x * 3 + .45 * (o.part ?? 1), y > 1.68 ? 0 : -1.4, y > 1.66 ? .9 : -.35); put(i, len * (y > 1.66 ? 1.1 : .55), o.lod ? .0030 : .0012, dir, .55); }
    if (!o.lod) { this.lay = 2.2; for (let i = 0; i < P.count; i++) { const x = P.getX(i), ax = Math.abs(x), y = P.getY(i), z = P.getZ(i); if (y < 1.60 || y > 1.635 || z < .05 || ax < .011 || ax > .056) continue; const c = 1.6165 + .0075 * Math.sin((ax - .011) / .045 * 2.0) - Math.max(0, ax - .042) * .45, w = .0042 * (1 - Math.max(0, (ax - .03) / .032)); if (Math.abs(y - c) < w) for (let k = 0; k < 2; k++) { dir.set(Math.sign(x) * 1, .35, -.2); put(i, .0068, .0006, dir, .25); } } }
    if (!strands.length) return; const hg = new THREE.PlaneGeometry(1, 1, 1, 3); hg.translate(0, .5, 0); const hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) { const y = hp.getY(i); hp.setX(i, hp.getX(i) * (1 - y * .8)); hp.setZ(i, -y * y * .35); } hg.computeVertexNormals();
    const mat = this.hairMat = new THREE.MeshPhysicalMaterial({ color: o.hairColor ?? 0x15120f, roughness: .42, side: 2, specularIntensity: .7 }); const im = this.hairMesh = new THREE.InstancedMesh(hg, mat, strands.length); strands.forEach((M, i) => im.setMatrixAt(i, M)); im.castShadow = !o.lod; im.receiveShadow = true; im.frustumCulled = false; this.bones.head.add(im);
  }
  setPose(name) { this.pose = name; const Q = poseQuats(POSES[name], this.axis); for (const b in Q) this.bones[b].quaternion.copy(Q[b]); }
  blendPose(a, b, t) { const A = poseQuats(POSES[a], this.axis), B = poseQuats(POSES[b], this.axis); for (const k in A) this.bones[k].quaternion.slerpQuaternions(A[k], B[k], t); }
  // ---- 初始泥垢 ----
  initGrime() {
    const g = this.opt.grime ?? .6, P = this.geo.attributes.position, T = this.geo.attributes.aTint, S = this.S, J = this.J; this.part = new Uint8Array(this.nv); this.g0 = new Float32Array(this.nv); this.wArea = new Float32Array(this.nv);
    const n3 = (x, y, z) => { const f = Math.sin(x * 23.1 + 3 * Math.sin(y * 11.7) + z * 17.3) * .5 + Math.sin(y * 31 + z * 27 + 2 * Math.sin(x * 19)) * .3 + Math.sin((x + y - z) * 61) * .2; return f; };
    const G = (x, y, z, p, r) => Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (r * r));
    for (let i = 0; i < this.nv; i++) { const x = Math.abs(P.getX(i)), y = P.getY(i), z = P.getZ(i), p = Math.round(T.getZ(i) * 255 / 16); this.part[i] = p; this.wArea[i] = p === 9 ? .31 : p === 8 ? .38 : p === 11 ? .21 : 1;
      let v = .62 + .22 * n3(P.getX(i), y, z) + .30 * G(x, y, z, J.elbow, .07) + .32 * G(x, y, z, [0, 1.45, -.05], .10) + .22 * G(x, y, z, J.knee, .09) + .35 * G(x, y, z, J.ankle, .09) + .15 * G(x, y, z, [0, 1.2, -.1], .16) + (p === 8 ? .18 : 0) - (p === 9 ? .25 : 0);
      v = Math.max(.12, Math.min(1, v * (.45 + g * .75))); const fc = Math.min(1, Math.max(0, (1.545 - y) / .055)); v *= fc * fc * (3 - 2 * fc); this.g0[i] = p === 11 ? 0 : v; S[i * 4] = v; S[i * 4 + 3] = .12; }
    this.flushAll();
  }
  flushAll() { const a = this.a1.array, b = this.a2.array; for (let i = 0; i < this.nv * 4; i++) { const v = this.S[i], w = this.S2[i]; a[i] = v < 0 ? 0 : v > 1 ? 255 : v * 255; b[i] = w < 0 ? 0 : w > 1 ? 255 : w * 255; } this.a1.needsUpdate = this.a2.needsUpdate = true; }
  // ---- 躺好后：把蒙皮结果烘到 CPU，建高度场、网格索引、BVH ----
  lieTransform(ang, y, out = this.root) { // ang: 0=趴 π=仰
    const m = new THREE.Matrix4(), s = this.root.scale.x; m.makeBasis(new V3(0, 0, 1), new V3(-1, 0, 0), new V3(0, -1, 0)); const r = new Q4().setFromRotationMatrix(m), a = new Q4().setFromAxisAngle(new V3(1, 0, 0), ang); out.quaternion.copy(a.multiply(r)); const cx = 1.722 * s - .945; const off = new V3(0, 0, 0); out.position.set(cx, y, 0).add(off); }
  skinCPU(geo, wantN) {
    const P = geo.attributes.position, N = geo.attributes.normal, I = geo.attributes.skinIndex.array, W = geo.attributes.skinWeight.array, n = P.count, src = P.array, sn = N.array, out = new Float32Array(n * 3), on = wantN ? new Float32Array(n * 3) : null;
    this.root.updateMatrixWorld(true); this.skel.update(); const B = this.skel.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, this.skel.boneInverses[i]).elements);
    for (let i = 0; i < n; i++) { const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2], nx = sn[i * 3] / 32767, ny = sn[i * 3 + 1] / 32767, nz = sn[i * 3 + 2] / 32767; let X = 0, Y = 0, Z = 0, A = 0, C = 0, D = 0;
      for (let k = 0; k < 4; k++) { const w = W[i * 4 + k] / 255; if (!w) continue; const e = B[I[i * 4 + k]]; X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); A += w * (e[0] * nx + e[4] * ny + e[8] * nz); C += w * (e[1] * nx + e[5] * ny + e[9] * nz); D += w * (e[2] * nx + e[6] * ny + e[10] * nz); }
      out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z; if (on) { const l = 1 / Math.hypot(A, C, D); on[i * 3] = A * l; on[i * 3 + 1] = C * l; on[i * 3 + 2] = D * l; } }
    return { p: out, n: on };
  }
  settle(pose, tableY) { // pose: prone|supine
    this.setPose(pose); const fat = this.u.uFat.value; this.lieTransform(pose === 'prone' ? 0 : Math.PI, 0); const L = this.skinCPU(this.lo, true);
    // 取躯干最低点决定下沉
    let mn = 9; const tint = this.lo.attributes.aTint; for (let i = 0; i < L.p.length / 3; i++) { const p = Math.round(tint.getZ(i) * 255 / 16); if (p >= 1 && p <= 4) mn = Math.min(mn, L.p[i * 3 + 1]); }
    const sink = .014 + (pose === 'prone' ? fat * fat * .055 : fat * .010), y = this.lieY = tableY - mn - sink; this.lieTransform(pose === 'prone' ? 0 : Math.PI, y); this.u.uTable.value = tableY;
    const clamp = a => { for (let i = 0; i < a.p.length; i += 3) { const lim = tableY + .0015; let Y = a.p[i + 1] += y, dd = Y - lim; if (dd < .022) { const ny = lim + .022 * Math.exp((dd - .022) / .022); const sq = Math.max(ny - Y, 0); a.p[i + 1] = ny; a.p[i] += a.n[i] * sq * .35; a.p[i + 2] += a.n[i + 2] * sq * .35; } } }; clamp(L);
    const hi = this.skinCPU(this.geo, true); for (let i = 1; i < hi.p.length; i += 3) hi.p[i] -= y; clamp(hi); this.wp = hi.p; this.wn = hi.n;
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(L.p, 3)); rg.setIndex(new THREE.BufferAttribute(this.lo.index.array.slice(), 1)); rg.boundsTree = new MeshBVH(rg, { targetLeafSize: 12 }); this.rayMesh.geometry = rg;
    // 高度场
    const H = this.H = new Float32Array(GX * GZ).fill(-1), cnt = new Uint32Array(GX * GZ + 1), cell = this.cell = new Int32Array(this.nv);
    const sp = (a, c) => { for (let i = 0; i < a.length / 3; i++) { const cx = Math.floor((a[i * 3] - X00) / CELL), cz = Math.floor((a[i * 3 + 2] - Z00) / CELL), k = cx < 0 || cz < 0 || cx >= GX || cz >= GZ ? -1 : cz * GX + cx; if (k >= 0 && a[i * 3 + 1] > H[k]) H[k] = a[i * 3 + 1]; if (c) { c[i] = k; if (k >= 0) cnt[k + 1]++; } } }; sp(L.p); sp(this.wp, cell);
    for (let k = 0; k < GX * GZ; k++) cnt[k + 1] += cnt[k]; const fillp = cnt.slice(), items = this.items = new Uint32Array(cnt[GX * GZ]); for (let i = 0; i < this.nv; i++) if (cell[i] >= 0) items[fillp[cell[i]]++] = i; this.start = cnt;
    this.mask = new Uint8Array(GX * GZ); for (let k = 0; k < H.length; k++) if (H[k] > tableY + .004) this.mask[k] = 1; const xt = .985, zt = .365; for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { const k = j * GX + i; if (H[k] < 0) { const x = X00 + (i + .5) * CELL, z = Z00 + (j + .5) * CELL; let s = 0, c = 0; for (const d of [1, -1, GX, -GX]) if (H[k + d] > 0 && this.mask[k + d]) { s += H[k + d]; c++; } H[k] = c >= 3 ? s / c : Math.abs(x) < xt && Math.abs(z) < zt ? tableY : 0; } }
    // 平滑一份给手和水用
    const HS = this.HS = H.slice(), t2 = H.slice(); for (let it = 0; it < 3; it++) { for (let j = 1; j < GZ - 1; j++) for (let i = 1; i < GX - 1; i++) { const k = j * GX + i; if (HS[k] < .1) { t2[k] = HS[k]; continue; } let s = HS[k] * 2, w = 2; for (const d of [1, -1, GX, -GX]) if (HS[k + d] > .1) { s += HS[k + d]; w++; } t2[k] = s / w; } HS.set(t2); }
    // 这一面够得着的皮肤
    this.reach = this.reach || {}; const R = [], parts = {}; for (let i = 0; i < this.nv; i++) { const p = this.part[i]; if (p < 1 || p > 10 || cell[i] < 0) continue; const Y = this.wp[i * 3 + 1]; if (this.wn[i * 3 + 1] < .28 || Y < tableY + .018 || Y < H[cell[i]] - .02 || this.g0[i] < .05) continue; R.push(i); (parts[p] ||= []).push(i); } this.reach[pose] = { all: Uint32Array.from(R), parts };
    this.side = pose;
  }
  height(x, z, smooth = true) { const H = smooth ? this.HS : this.H, u = (x - X00) / CELL - .5, v = (z - Z00) / CELL - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= GX - 1 || j >= GZ - 1) return 0; const a = u - i, b = v - j, k = j * GX + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + GX] * (1 - a) + H[k + GX + 1] * a) * b; }
  normalAt(x, z, e, o) { const f = (a, b) => { const h = this.height(a, b); return h < .3 ? null : h; }, c = this.height(x, z), l = f(x - e, z) ?? c - e, r = f(x + e, z) ?? c - e, d = f(x, z - e) ?? c - e, u = f(x, z + e) ?? c - e; return o.set(l - r, 2 * e, d - u).normalize(); }
  // 对半径内的顶点回调 fn(i, 距离平方)
  near(x, y, z, r, fn) { const i0 = Math.max(0, Math.floor((x - r - X00) / CELL)), i1 = Math.min(GX - 1, Math.floor((x + r - X00) / CELL)), j0 = Math.max(0, Math.floor((z - r - Z00) / CELL)), j1 = Math.min(GZ - 1, Math.floor((z + r - Z00) / CELL)), P = this.wp, r2 = r * r; for (let j = j0; j <= j1; j++) for (let a = this.start[j * GX + i0], b = this.start[j * GX + i1 + 1]; a < b; a++) { const v = this.items[a], dx = P[v * 3] - x, dy = P[v * 3 + 1] - y, dz = P[v * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < r2) fn(v, d); } }
  put(i) { const a = this.a1.array, b = this.a2.array, S = this.S, T = this.S2; for (let k = i * 4; k < i * 4 + 4; k++) { const v = S[k], w = T[k]; a[k] = v < 0 ? 0 : v > 1 ? 255 : v * 255; b[k] = w < 0 ? 0 : w > 1 ? 255 : w * 255; } this.dirty = true; }
  progress(pose = this.side) { const R = this.reach?.[pose]; if (!R) return { all: 0, parts: {} }; const S = this.S, f = (l, st) => { let a = 0, b = 0; for (let k = 0; k < l.length; k += st) { const i = l[k], w = this.wArea[i]; a += Math.max(0, S[i * 4] - .10) * w; b += Math.max(.02, this.g0[i] - .10) * w; } return b ? 1 - a / b : 1; }; const parts = {}; for (const p in R.parts) if (R.parts[p].length > 300) parts[p] = f(R.parts[p], 7); return { all: f(R.all, 11), parts }; }
  residue(ch, pose = this.side) { const l = this.reach?.[pose]?.all; if (!l) return 0; const A = ch < 4 ? this.S : this.S2, c = ch & 3; let s = 0, n = 0; for (let k = 0; k < l.length; k += 13) { s += A[l[k] * 4 + c]; n++; } return s / n; }
  // ---- 每帧 ----
  update(dt, t) {
    if (!this.ready) return; const u = this.u, f = this.face, k = 1 - Math.exp(-dt * 7); for (const c in f) f[c] += (this.faceT[c] - f[c]) * k; let open = f.open; if (this.talk > 0) { this.talk -= dt; open = Math.max(open, .25 + .55 * Math.abs(Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1))); }
    u.uFace.value.set(f.frown, f.smile, open, f.brow); u.uT.value = t; this.breathT = (this.breathT ?? this.t) + dt * (this.breathRate ?? 1.35); u.uBreath.value = Math.sin(this.breathT) * .5 + .5;
    this.blink -= dt; const bl = this.blink < .12 ? 0 : 1; if (this.blink < 0) this.blink = 2 + Math.random() * 3.5; this.eye += (this.eyeT * bl - this.eye) * Math.min(1, dt * 26); u.uEye.value = this.eye < .06 ? 0 : this.eye; u.uLook.value.lerp(this.look, k);
    if (this.S && this.side) { // 慢慢变干：分帧处理
      const N = 10, i0 = this.rr = ((this.rr ?? -1) + 1) % N, S = this.S, T = this.S2, a = this.a1.array, b = this.a2.array, d = dt * N, dry = d * .0022, rd = Math.exp(-d * .012), fl = Math.exp(-d * 1.7), fo = d * .004;
      for (let i = i0; i < this.nv; i += N) { const j = i * 4; if (S[j + 3] > .10) { S[j + 3] -= dry; a[j + 3] = S[j + 3] * 255; } if (S[j + 2] > .01) { S[j + 2] *= rd; a[j + 2] = Math.min(255, S[j + 2] * 255); } if (T[j + 2] > .004) { T[j + 2] *= fl; b[j + 2] = Math.min(255, T[j + 2] * 255); } if (T[j] > .02) { T[j] -= fo; b[j] = Math.max(0, Math.min(255, T[j] * 255)); } }
      this.dirty = true; }
    if (this.dirty) { this.a1.needsUpdate = this.a2.needsUpdate = true; this.dirty = false; }
  }
  walkPose(ph, amt) { const s = Math.sin(ph), c = Math.cos(ph), b = this.bones; const A = poseQuats(POSES.stand, this.axis); for (const k in A) b[k].quaternion.copy(A[k]); const leg = (S, v, w) => { b['thigh' + S].quaternion.copy(q(-v * .42 * amt, 0, 0)); b['shank' + S].quaternion.copy(q(Math.max(0, w) * .75 * amt + .05, 0, 0)); b['foot' + S].quaternion.copy(q((v > 0 ? -.10 : .16) * amt, 0, 0)); b['uarm' + S].quaternion.copy(q(v * .32 * amt + .05, 0, S === 'L' ? -.43 : .43)); }; leg('L', s, c); leg('R', -s, -c); b.pelvis.quaternion.copy(q(0, s * .07 * amt, c * .03 * amt)); b.chest.quaternion.copy(q(.03, -s * .10 * amt, -c * .02 * amt)); this.bob = Math.abs(c) * .018 * amt; }
  dispose() { this.group.removeFromParent(); this.rayMesh?.removeFromParent(); this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose?.(); } }); this.skel.dispose(); }
}
