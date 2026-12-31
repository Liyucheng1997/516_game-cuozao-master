import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { TYPES, makeBody, J } from './body.mjs';
import { surfaceNets, refine, merge, compact, grad } from './mesher.mjs';
import { V, clamp, sstep } from './sdf.mjs';
import { makePlayerHand, HANDS } from './playerhand.mjs';

export const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'uarmL', 'farmL', 'handL', 'thighL', 'shankL', 'footL', 'uarmR', 'farmR', 'handR', 'thighR', 'shankR', 'footR'];
const __file = fileURLToPath(import.meta.url), OUT = path.resolve(path.dirname(__file), '../../public/models');

// ---- 分块：主体粗，头/手/脚细 ----
const CH = {
  main: { lo: [-.56, .085, -.19], hi: [.56, 1.500, .30], h: 1 }, head: { lo: [-.105, 1.494, -.135], hi: [.105, 1.74, .135], h: .46 },
  handL: { lo: [.40, .68, -.07], hi: [.62, .925, .12], h: .56 }, handR: { lo: [-.62, .68, -.07], hi: [-.40, .925, .12], h: .56 },
  footL: { lo: [.06, -.01, -.11], hi: [.26, .095, .22], h: .62 }, footR: { lo: [-.26, -.01, -.11], hi: [-.06, .095, .22], h: .62 },
  shorts: { lo: [-.30, .668, -.26], hi: [.30, 1.01, .36], h: .9 },
};
const SLABS = { main: 8, head: 3 };
function runChunk({ type, chunk, h, lod, slab }) {
  if (type.startsWith('hand:')) return makePlayerHand(type.slice(5), h);
  const B = makeBody(type), c = CH[chunk], hh = h * (lod ? 1 : c.h);
  const f = chunk === 'shorts' ? B.fShorts : B.f;
  const top = B.waistTop, clip = { main: (x, y) => { const ax = Math.abs(x); return ax > .40 ? y > .900 : true; } }[chunk];
  // 主体块在手腕处截断：远离身体且低于腕部的格子当作空
  const ff = clip ? (x, y, z) => { const d = f(x, y, z); return d; } : f;
  const lo = [...c.lo], hi = [...c.hi]; if (chunk === 'shorts') hi[1] = top;
  if (slab !== undefined) { const n = Math.ceil((hi[1] - lo[1]) / hh), a = Math.round(n * slab / SLABS[chunk]), b = Math.round(n * (slab + 1) / SLABS[chunk]), y0 = lo[1]; lo[1] = y0 + a * hh; hi[1] = y0 + (slab === SLABS[chunk] - 1 ? b : b + 1) * hh - hh * .01; }
  let m = surfaceNets(ff, lo, hi, hh, chunk === 'shorts' ? 4 : 1.5);
  if (clip) m = compact(Object.assign(m, { N: new Float32Array(m.P.length) }), (a, b, d) => clip(m.P[a * 3], m.P[a * 3 + 1]) && clip(m.P[b * 3], m.P[b * 3 + 1]) && clip(m.P[d * 3], m.P[d * 3 + 1]));
  refine(f, m, hh, 3);
  if (chunk === 'shorts') for (let i = 0; i < m.P.length; i += 3) { const y = m.P[i + 1]; if (y > top - hh * 1.2) m.P[i + 1] = top; else if (y < lo[1] + hh * 1.2) m.P[i + 1] = lo[1] + hh * .5; }
  if (chunk === 'main') m = compact(m, (a, b, d) => { // 浴裤盖住的皮肤直接去掉
    const y = Math.min(m.P[a * 3 + 1], m.P[b * 3 + 1], m.P[d * 3 + 1]), Y = Math.max(m.P[a * 3 + 1], m.P[b * 3 + 1], m.P[d * 3 + 1]), x = Math.abs(m.P[a * 3]);
    return !(y > .735 && Y < top - .035 && x < .26 && B.fArm(x, y, m.P[a * 3 + 2]) > .02); });
  // 逐顶点：AO、毛发、权重、部位
  const n = m.P.length / 3, tint = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  const bi = Object.fromEntries(BONES.map((b, i) => [b, i]));
  for (let i = 0; i < n; i++) {
    const X = m.P[i * 3], y = m.P[i * 3 + 1], z = m.P[i * 3 + 2], x = Math.abs(X), L = X >= 0 ? 'L' : 'R', nx = m.N[i * 3], ny = m.N[i * 3 + 1], nz = m.N[i * 3 + 2];
    let ao = 0, wt = 0; for (const d of [.006, .014, .03, .06]) { const k = 1 / (d * 40 + .6); ao += k * clamp(f(X + nx * d, y + ny * d, z + nz * d) / d, 0, 1); wt += k; } ao /= wt;
    // 权重
    const W = {}; const add = (b, w) => { if (w > .003) W[b] = (W[b] || 0) + w; };
    const fa = B.fArm(x, y, z), fl = B.fLeg(x, y, z), ft = B.fTorso(x, y, z);
    const ta = B.uarm.local(x, y, z), tf = B.farm.local(x, y, z), tl = B.thigh.local(x, y, z), ts = B.shank.local(x, y, z);
    let arm = x < .10 ? 0 : sstep(-.03, .035, Math.min(ft, .2) - Math.min(fa, .2)) * sstep(-.08, .22, ta + .05); if (y < 1.12 && fa < fl && fa < ft) arm = 1; if (ta > .55 && fa < ft) arm = 1; if (y < 1.12 && fl < fa) arm = 0;
    let leg = chunk === 'shorts' ? sstep(.92, .80, y) : sstep(.955, .80, y); leg *= sstep(0, .05, x + (0.82 - y) * .5);
    if (arm > 0) { const e = sstep(.90, 1.10, ta) , w = sstep(.93, 1.10, tf); add('uarm' + L, arm * (1 - e)); add('farm' + L, arm * e * (1 - w)); add('hand' + L, arm * e * w); }
    const r = 1 - arm;
    if (r > 0) {
      const kn = sstep(.90, 1.10, tl), an = sstep(.90, 1.06, ts); const lg = r * leg;
      add('thigh' + L, lg * (1 - kn)); add('shank' + L, lg * kn * (1 - an)); add('foot' + L, lg * kn * an);
      const q = r * (1 - leg);
      const s1 = sstep(.98, 1.12, y), s2 = sstep(1.13, 1.30, y), nk = sstep(1.42, 1.49, y), hd = sstep(1.485, 1.56, y + (z < 0 ? -.01 : .02));
      add('pelvis', q * (1 - s1)); add('spine', q * s1 * (1 - s2)); add('chest', q * s2 * (1 - nk)); add('neck', q * nk * (1 - hd)); add('head', q * hd);
    }
    const ws = Object.entries(W).sort((a, b) => b[1] - a[1]).slice(0, 4), sm = ws.reduce((a, b) => a + b[1], 0); let left = 255;
    ws.forEach(([b, v], k) => { const q = k === ws.length - 1 ? left : Math.min(left, Math.round(v / sm * 255)); left -= q; si[i * 4 + k] = bi[b]; sw[i * 4 + k] = q; });
    // 发际线：耳上、额角、后颈
    let hair = 0;
    if (y > 1.50 && chunk !== 'shorts') { const hl = z > .03 ? 1.668 - sstep(.030, .060, x) * .012 - sstep(.055, .068, x) * .03 * sstep(.085, .04, z) : z > -.03 ? 1.628 + (z > 0 ? 0 : 0) : 1.556; const h0 = z > .03 ? hl : hl + (1.628 - 1.556) * sstep(-.055, -.03, z) * (z < -.03 ? 1 : 0);
      hair = sstep(h0 - .004, h0 + .008, y); if (x > .070 && z > -.045 && z < .02 && y < 1.622) hair = 0; }
    if (chunk.startsWith('hand')) hair = B.hand.nail(x, y, z);
    // 泛红：关节、膝、肘、脚跟、耳、鼻头、手指
    const nr = (p, rr) => Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (rr * rr));
    let red = nr(J.knee, .06) * .5 + nr(J.elbow, .05) * .6 + nr([J.ankle[0], .02, -.05], .05) * .8 + nr([0, 1.562, .105], .016) * .8 + nr([.08, 1.59, -.01], .03) * .7 + nr([.045, 1.573, .07], .022) * .5;
    if (tf > 1.35 && x > .35) red += .5; else if (tf > 1.05 && x > .35) red += .22; if (y < .05 && z > .08) red += .5;
    // 部位：0 其他 1 背 2 腰 3 胸 4 腹 5 臂 6 大腿 7 小腿 8 脚 9 手 10 颈 11 头
    let part = 0; if (chunk === 'shorts') part = 12; else if (arm > .5) part = tf > 1.04 ? 9 : 5; else if (y > 1.505) part = 11; else if (y > 1.43) part = 10; else if (y > 1.17) part = nz < 0 ? 1 : 3; else if (y > .88) part = nz < 0 ? 2 : 4; else if (y > .478) part = 6; else if (y > .095) part = 7; else part = 8;
    tint[i * 4] = clamp(red, 0, 1) * 255; tint[i * 4 + 1] = hair * 255; tint[i * 4 + 2] = part * 16; tint[i * 4 + 3] = ao * 255;
  }
  return { P: m.P, N: m.N, I: m.I, tint, si, sw };
}

export function pack(ms, names, extra) {
  let nv = 0, ni = 0; for (const m of ms) { nv += m.P.length / 3; ni += m.I.length; }
  const pos = new Int16Array(nv * 3), nrm = new Int16Array(nv * 3), tint = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), idx = new Int32Array(ni);
  let v = 0, q = 0, prev = 0; const groups = [];
  ms.forEach((m, g) => { const n = m.P.length / 3; groups.push({ name: names[g], vStart: v, vCount: n, iStart: q, iCount: m.I.length });
    for (let i = 0; i < n * 3; i++) { pos[(v * 3) + i] = Math.round(m.P[i] / 2 * 32767); nrm[(v * 3) + i] = Math.round(m.N[i] * 32767); }
    tint.set(m.tint, v * 4); si.set(m.si, v * 4); sw.set(m.sw, v * 4);
    for (let i = 0; i < m.I.length; i++) { const a = m.I[i] + v; idx[q + i] = a - prev; prev = a; } v += n; q += m.I.length; });
  const head = Buffer.from(JSON.stringify({ nv, ni, groups, bones: BONES, joints: J, ...extra })); const pad = Buffer.alloc((4 - (head.length + 4) % 4) % 4, 32);
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length);
  const bufs = [len, head, pad]; for (const a of [idx, tint, si, sw, pos, nrm]) bufs.push(Buffer.from(a.buffer));
  return zlib.gzipSync(Buffer.concat(bufs), { level: 7 });
}

if (!isMainThread) { const r = runChunk(workerData); parentPort.postMessage(r); }
else if (process.argv[1] === __file) {
  const only = process.argv[2]?.split(',').filter(Boolean), H = +(process.argv[3] || 4.2) / 1000; fs.mkdirSync(OUT, { recursive: true });
  const jobs = []; const want = t => !only?.length || only.includes('all') || only.includes(t);
  for (const t of Object.keys(TYPES)) if (want(t)) { for (const c of Object.keys(CH)) if (SLABS[c]) for (let k = 0; k < SLABS[c]; k++) jobs.push({ file: 'body_' + t, type: t, chunk: c, h: H, slab: k }); else jobs.push({ file: 'body_' + t, type: t, chunk: c, h: H }); if (!process.argv.includes('nolo')) for (const c of Object.keys(CH)) jobs.push({ file: 'lo_' + t, type: t, chunk: c, h: c === 'head' ? .0055 : c.startsWith('hand') || c.startsWith('foot') ? .0065 : .012, lod: 1 }); }
  for (const p of HANDS) if (want('hands')) jobs.push({ file: 'hand_' + p, type: 'hand:' + p, chunk: 'hand', h: .0019 });
  const res = {}; let next = 0, t0 = Date.now();
  const run = () => new Promise((ok, no) => { const j = jobs[next++]; if (!j) return ok(); const w = new Worker(__file, { workerData: j }); w.on('message', m => { const o = (res[j.file] ||= {}); if (j.slab === undefined) o[j.chunk] = m; else (o[j.chunk] ||= [])[j.slab] = m; }); w.on('error', no); w.on('exit', () => run().then(ok, no)); });
  await Promise.all(Array.from({ length: 18 }, run));
  for (const cs of Object.values(res)) for (const c in cs) if (Array.isArray(cs[c])) { const l = cs[c], m = merge(l), cat = k => { const o = new Uint8Array(m.P.length / 3 * 4); let q = 0; for (const x of l) { o.set(x[k], q); q += x[k].length; } return o; }; cs[c] = { ...m, tint: cat('tint'), si: cat('si'), sw: cat('sw') }; }
  if (process.argv.includes('stat')) for (const [f, cs] of Object.entries(res)) console.log(f, Object.entries(cs).map(([c, m]) => c + ':' + m.P.length / 3).join(' '));
  for (const [file, cs] of Object.entries(res)) { const names = Object.keys(CH).filter(c => cs[c]).concat(cs.hand ? ['hand'] : []); const ms = names.map(n => cs[n]); const b = pack(ms, names, cs.hand?.extra); fs.writeFileSync(path.join(OUT, file + '.bin'), b); console.log(file, ms.reduce((a, m) => a + m.P.length / 3, 0), 'verts', (b.length / 1e6).toFixed(2), 'MB'); }
  console.log('done', ((Date.now() - t0) / 1000).toFixed(1), 's');
}
