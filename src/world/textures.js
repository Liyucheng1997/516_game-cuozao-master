import * as THREE from 'three';
// 可平铺噪声与程序化贴图
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export { rng };
export function vnoise(size, fx, fy, seed) { // 周期值噪声（五次插值）
  const r = rng(seed), g = new Float32Array(fx * fy); for (let i = 0; i < g.length; i++) g[i] = r();
  const o = new Float32Array(size * size), X0 = new Int32Array(size), X1 = new Int32Array(size), TX = new Float32Array(size);
  for (let x = 0; x < size; x++) { const u = x / size * fx, i = Math.floor(u), t = u - i; X0[x] = i % fx; X1[x] = (i + 1) % fx; TX[x] = t * t * t * (t * (t * 6 - 15) + 10); }
  for (let y = 0; y < size; y++) { const v = y / size * fy, j = Math.floor(v), t = v - j, ty = t * t * t * (t * (t * 6 - 15) + 10), a = (j % fy) * fx, b = ((j + 1) % fy) * fx;
    for (let x = 0; x < size; x++) { const p = g[a + X0[x]], q = g[a + X1[x]], r2 = g[b + X0[x]], s = g[b + X1[x]], tx = TX[x]; const m = p + (q - p) * tx, n = r2 + (s - r2) * tx; o[y * size + x] = m + (n - m) * ty; } }
  return o;
}
export function fbm(size, f, oct, seed, fy = f, gain = .5) {
  const o = new Float32Array(size * size); let a = 1, s = 0;
  for (let k = 0; k < oct; k++) { const n = vnoise(size, f << k, fy << k, seed + k * 17); for (let i = 0; i < o.length; i++) o[i] += n[i] * a; s += a; a *= gain; if ((f << (k + 1)) > size) break; }
  for (let i = 0; i < o.length; i++) o[i] /= s; return o;
}
const cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export function tex(size, data, srgb = false, aniso = 8) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
export function normalData(h, size, k, alpha) { // 高度 -> 法线（alpha 通道可放高度或其他）
  const d = new Uint8Array(size * size * 4), m = size - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x;
    const dx = (h[y * size + ((x + 1) & m)] - h[y * size + ((x - 1) & m)]) * k, dy = (h[((y + 1) & m) * size + x] - h[((y - 1) & m) * size + x]) * k, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    d[i * 4] = (-dx * l * .5 + .5) * 255; d[i * 4 + 1] = (-dy * l * .5 + .5) * 255; d[i * 4 + 2] = (l * .5 + .5) * 255; d[i * 4 + 3] = alpha ? cl(alpha[i]) * 255 : 255; }
  return d;
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// 瓷砖：n×n 块；返回 map/normalMap/roughnessMap
export function tileSet({ size = 1024, n = 8, colors, grout = [150, 148, 138], gap = .018, bevel = .035, tilt = .5, dirt = .5, rough = .12, seed = 1, wet = 0, speck = 0, chip = .02 }) {
  const r = rng(seed), N = n * n, col = [], tx = [], ty = [], sh = []; for (let i = 0; i < N; i++) { col.push(colors[Math.floor(r() * colors.length)]); tx.push((r() - .5) * tilt); ty.push((r() - .5) * tilt); sh.push(.94 + r() * .1); }
  const lo = fbm(size, 4, 5, seed + 3), hi = fbm(size, 48, 3, seed + 9), wv = fbm(size, n * 2, 2, seed + 21), pud = fbm(size, 3, 4, seed + 31), sp = speck ? vnoise(size, 256, 256, seed + 41) : null;
  const C = new Uint8Array(size * size * 4), R = new Uint8Array(size * size * 4), H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, u = x / size * n, v = y / size * n, iu = Math.floor(u), iv = Math.floor(v), k = iv * n + iu, fu = u - iu, fv = v - iv;
    const e = Math.min(fu, fv, 1 - fu, 1 - fv) + (hi[i] - .5) * .012, t = ss(gap, gap + .012, e), b = ss(gap, gap + bevel, e);
    const stain = cl((lo[i] - .42) * 2.2) * dirt, edge = (1 - ss(gap, gap + .16, e)) * stain;
    let c = mix3(col[k], [col[k][0] * .72, col[k][1] * .66, col[k][2] * .52], edge * .8 + stain * .13); const s = sh[k] * (1 - speck * ((sp ? (ss(.55, .85, sp[i]) * .30 - ss(.45, .15, sp[i]) * .14) : 0) + (lo[i] - .5) * .35));
    const g = .65 + lo[i] * .6 - stain * .35; c = mix3([grout[0] * g, grout[1] * g, grout[2] * g * (1 - stain * .2)], [c[0] * s, c[1] * s, c[2] * s], t);
    C[i * 4] = cl(c[0] / 255) * 255; C[i * 4 + 1] = cl(c[1] / 255) * 255; C[i * 4 + 2] = cl(c[2] / 255) * 255; C[i * 4 + 3] = 255;
    const pw = wet ? ss(.47, .56, pud[i] + (1 - t) * .05) * wet : 0;
    H[i] = (b * .030 + t * ((fu - .5) * tx[k] + (fv - .5) * ty[k]) * .02 + wv[i] * .004 * t) * (1 - pw * .85) + hi[i] * .0025 * (speck ? 1 - pw : .3);
    const ro = (1 - t) * .75 + t * (rough + stain * .22 + hi[i] * .10); R[i * 4] = 255; R[i * 4 + 1] = cl(ro * (1 - pw) + .035 * pw) * 255; R[i * 4 + 2] = 0; R[i * 4 + 3] = 255;
  }
  return { map: tex(size, C, true), normalMap: tex(size, normalData(H, size, size * .055)), roughnessMap: tex(size, R) };
}
export function woodSet(size = 512, base = [150, 98, 54], seed = 5) {
  const w = fbm(size, 3, 4, seed), f = fbm(size, 4, 5, seed + 5, 64), C = new Uint8Array(size * size * 4), H = new Float32Array(size * size), R = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { const x = i % size / size; const g = .5 + .5 * Math.sin((x * 14 + w[i] * 9) * 6.283 * .5), v = .62 + g * .22 + f[i] * .35; H[i] = f[i] * .05 + g * .015; for (let c = 0; c < 3; c++) C[i * 4 + c] = cl(base[c] / 255 * v * (c === 2 ? .9 + g * .1 : 1)) * 255; C[i * 4 + 3] = 255; R[i * 4 + 1] = (.42 + f[i] * .3) * 255; R[i * 4 + 3] = 255; }
  return { map: tex(size, C, true), normalMap: tex(size, normalData(H, size, 40)), roughnessMap: tex(size, R) };
}
export function leatherNormal(size = 512, seed = 8) { // 皮革：细胞状纹
  const c = cells(size, 34, seed), f = fbm(size, 8, 5, seed + 2), H = new Float32Array(size * size); for (let i = 0; i < H.length; i++) H[i] = ss(0, .35, c[i]) * .5 + f[i] * .25; return tex(size, normalData(H, size, 3));
}
export function cells(size, n, seed) { // Worley F2-F1
  const r = rng(seed), P = new Float32Array(n * n * 2); for (let i = 0; i < P.length; i++) P[i] = r(); const o = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x / size * n, v = y / size * n, iu = Math.floor(u), iv = Math.floor(v); let a = 9, b = 9;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const k = ((iv + dj + n) % n) * n + (iu + di + n) % n, dx = iu + di + P[k * 2] - u, dy = iv + dj + P[k * 2 + 1] - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    o[y * size + x] = Math.sqrt(b) - Math.sqrt(a); }
  return o;
}
// ---- 皮肤用 ----
export function skinTex(size = 1024) { // rgb 法线, a = 斑驳
  const c1 = cells(size, 72, 11), c2 = cells(size, 34, 12), f = fbm(size, 8, 5, 13), H = new Float32Array(size * size);
  for (let i = 0; i < H.length; i++) H[i] = ss(0, .28, c1[i]) * .55 + ss(0, .2, c2[i]) * .35 + f[i] * .35; return tex(size, normalData(H, size, 1.5, f));
}
export function crumbTex(size = 1024) { // 泥屑：横向小泥条。rgb 法线, a = 高度/阈值
  const H = new Float32Array(size * size), r = rng(77), m = size - 1;
  const stamp = (cx, cy, L, w, an, bend, top) => { const ca = Math.cos(an), sa = Math.sin(an), R = Math.ceil(L + w + 2); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const u = i * ca + j * sa; let v = -i * sa + j * ca; if (Math.abs(u) > L + w) continue; v -= Math.sin(u / L * 2.2) * bend; const taper = w * Math.sqrt(Math.max(.05, 1 - (u / (L + w)) ** 2)) * (1 + .22 * Math.sin(u * .9 + cx)); const q = 1 - (v / taper) ** 2; if (q <= 0) continue; const k = ((cy + j) & m) * size + ((cx + i) & m), h = top * (.55 + .45 * Math.sqrt(q)); if (h > H[k]) H[k] = h; } };
  for (let i = 0; i < 2600; i++) { const top = .15 + .85 * Math.pow(r(), .8), big = r(); stamp((r() * size) | 0, (r() * size) | 0, 3 + big * big * 22, 1.6 + big * 2.6 + r(), (r() - .5) * .9, (r() - .5) * 6, top); }
  const f = fbm(size, 64, 3, 5), G = H.slice(); for (let i = 0; i < G.length; i++) G[i] = H[i] * (1 + (f[i] - .5) * .5); return tex(size, normalData(G, size, 3.2, H));
}
export function foamTex(size = 512) { // 泡沫：多层气泡
  const H = new Float32Array(size * size); [[14, 1, 91], [30, .7, 92], [64, .45, 93]].forEach(([n, a, s]) => { const r = rng(s), P = new Float32Array(n * n * 3); for (let i = 0; i < P.length; i++) P[i] = r();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x / size * n, v = y / size * n, iu = Math.floor(u), iv = Math.floor(v); let b = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const k = (((iv + dj + n) % n) * n + (iu + di + n) % n) * 3, R = .35 + P[k + 2] * .4, d = ((iu + di + P[k] - u) ** 2 + (iv + dj + P[k + 1] - v) ** 2) / (R * R); if (d < 1) b = Math.max(b, Math.sqrt(1 - d) * R); } H[y * size + x] = Math.max(H[y * size + x], b * a); } });
  const f = fbm(size, 4, 4, 95); return tex(size, normalData(H, size, 9, f));
}
export function dropTex(size = 1024) { // 皮肤上的水珠。rgb 法线, a = 水珠遮罩
  const H = new Float32Array(size * size), A = new Float32Array(size * size), r = rng(123), m = size - 1;
  for (let i = 0; i < 1500; i++) { const cx = (r() * size) | 0, cy = (r() * size) | 0, R = 2 + Math.pow(r(), 4) * 15, el = 1 + r() * .5; for (let y = -R * 1.6 | 0; y <= R * 1.6; y++) for (let x = -R | 0; x <= R; x++) { const d = (x * x + (y / el) ** 2) / (R * R); if (d >= 1) continue; const k = ((cy + y) & m) * size + ((cx + x) & m); H[k] = Math.max(H[k], Math.sqrt(1 - d) * R); A[k] = 1; } }
  return tex(size, normalData(H, size, .55, A));
}
export function softDot(size = 128, pow = 2) { const d = new Uint8Array(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const r = Math.hypot(x - size / 2 + .5, y - size / 2 + .5) / (size / 2), i = (y * size + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.pow(cl(1 - r), pow) * 255; } return tex(size, d); }
export function smokeTex(size = 256, seed = 40) { const f = fbm(size, 3, 6, seed), d = new Uint8Array(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const r = Math.hypot(x / size - .5, y / size - .5) * 2, i = y * size + x, a = cl((f[i] - .32) * 2.1) * Math.pow(cl(1 - r), 1.25); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = a * 255; } return tex(size, d); }
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
