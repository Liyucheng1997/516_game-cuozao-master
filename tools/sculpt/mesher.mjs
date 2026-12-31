// Surface Nets + 牛顿投影 + 切向松弛
export function surfaceNets(f, lo, hi, h, cull = 1.5) {
  // warp(j)->{y, s}：可选，沿 y 变化的横向尺度
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => (k * ny + j) * nx + i;
  const X = i => lo[0] + i * h, Y = j => lo[1] + j * h, Z = k => lo[2] + k * h;
  const B = 8;
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const c = f(X(bi + 3.5), Y(bj + 3.5), Z(bk + 3.5)), rad = h * B * 0.9 + 0.012;
    const ei = Math.min(bi + B, nx), ej = Math.min(bj + B, ny), ek = Math.min(bk + B, nz);
    if (Math.abs(c) > rad * cull) { for (let k = bk; k < ek; k++) for (let j = bj; j < ej; j++) for (let i = bi; i < ei; i++) F[id(i, j, k)] = c; continue; }
    for (let k = bk; k < ek; k++) for (let j = bj; j < ej; j++) for (let i = bi; i < ei; i++) F[id(i, j, k)] = f(X(i), Y(j), Z(k));
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  const g = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { g[c] = F[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (g[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) { if ((g[a] < 0) === (g[b] < 0)) continue; const t = g[a] / (g[a] - g[b]);
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    vid[id(i, j, k)] = P.length / 3; P.push(X(i + x / n), Y(j + y / n), Z(k + z / n));
  }
  const I = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, k)] < 0;
    if (s !== F[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s);
    if (s !== F[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s);
    if (s !== F[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s);
  }
  return { P: new Float32Array(P), I: new Uint32Array(I) };
}
export function grad(f, x, y, z, e, o) {
  o[0] = f(x + e, y, z) - f(x - e, y, z); o[1] = f(x, y + e, z) - f(x, y - e, z); o[2] = f(x, y, z + e) - f(x, y, z - e);
  o[3] = Math.hypot(o[0], o[1], o[2]) / (2 * e) || 1; const l = o[3] * 2 * e; o[0] /= l; o[1] /= l; o[2] /= l;
}
export function refine(f, m, h, relax = 3) {
  const { P, I } = m, n = P.length / 3, g = [0, 0, 0, 0], N = new Float32Array(P.length);
  const proj = i => { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; const d = f(x, y, z); grad(f, x, y, z, h * 0.3, g);
    const s = Math.max(-h, Math.min(h, d / g[3])); P[i * 3] -= g[0] * s; P[i * 3 + 1] -= g[1] * s; P[i * 3 + 2] -= g[2] * s; N[i * 3] = g[0]; N[i * 3 + 1] = g[1]; N[i * 3 + 2] = g[2]; };
  // 边界顶点不参与松弛
  const edge = new Map(); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3], k = a < b ? a * n + b : b * n + a; edge.set(k, (edge.get(k) || 0) + 1); }
  const bd = new Uint8Array(n); for (const [k, c] of edge) if (c === 1) { bd[Math.floor(k / n)] = 1; bd[k % n] = 1; }
  for (let it = 0; it < relax; it++) {
    for (let i = 0; i < n; i++) proj(i);
    const S = new Float32Array(P.length), C = new Float32Array(n);
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; for (let c = 0; c < 3; c++) { S[a * 3 + c] += P[b * 3 + c]; S[b * 3 + c] += P[a * 3 + c]; } C[a]++; C[b]++; }
    for (let i = 0; i < n; i++) { if (bd[i] || !C[i]) continue; const dx = S[i * 3] / C[i] - P[i * 3], dy = S[i * 3 + 1] / C[i] - P[i * 3 + 1], dz = S[i * 3 + 2] / C[i] - P[i * 3 + 2];
      const q = dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2]; P[i * 3] += 0.5 * (dx - q * N[i * 3]); P[i * 3 + 1] += 0.5 * (dy - q * N[i * 3 + 1]); P[i * 3 + 2] += 0.5 * (dz - q * N[i * 3 + 2]); }
  }
  for (let i = 0; i < n; i++) { proj(i); proj(i); }
  // 平滑法线：用稍大的步长再取一次梯度，去掉网格级噪声
  m.N = N; return m;
}
export function merge(list) {
  let nv = 0, ni = 0; for (const m of list) { nv += m.P.length / 3; ni += m.I.length; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), I = new Uint32Array(ni); let v = 0, q = 0;
  for (const m of list) { P.set(m.P, v * 3); N.set(m.N, v * 3); for (let i = 0; i < m.I.length; i++) I[q + i] = m.I[i] + v; v += m.P.length / 3; q += m.I.length; }
  return { P, N, I };
}
export function compact(m, keepTri) {
  const map = new Int32Array(m.P.length / 3).fill(-1), I = []; let n = 0;
  for (let t = 0; t < m.I.length; t += 3) if (keepTri(m.I[t], m.I[t + 1], m.I[t + 2])) for (let e = 0; e < 3; e++) { const a = m.I[t + e]; if (map[a] < 0) map[a] = n++; I.push(map[a]); }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  for (let i = 0; i < map.length; i++) if (map[i] >= 0) for (let c = 0; c < 3; c++) { P[map[i] * 3 + c] = m.P[i * 3 + c]; N[map[i] * 3 + c] = m.N[i * 3 + c]; }
  return { P, N, I: new Uint32Array(I) };
}
