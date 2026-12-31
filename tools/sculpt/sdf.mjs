// 雕刻用的 SDF 工具：放样体 + 圆锥胶囊 + 椭球 + “笔触”（高斯凸起/凹陷）
export const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

export function rcone(a, b, r1, r2) {
  const ba = V.sub(b, a), l2 = V.dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const yy = px * ba[0] + py * ba[1] + pz * ba[2], zz = yy - l2;
    const qx = px * l2 - ba[0] * yy, qy = py * l2 - ba[1] * yy, qz = pz * l2 - ba[2] * yy;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
}
export const sphere = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;

// 旋转框架：绕 XYZ 欧拉角（弧度），返回世界->局部
export function frame(c, e = [0, 0, 0]) {
  const [a, b, g] = e, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  const m = [cb * cg, -cb * sg, sb, ca * sg + sa * sb * cg, ca * cg - sa * sb * sg, -sa * cb, sa * sg - ca * sb * cg, sa * cg + ca * sb * sg, ca * cb];
  return (x, y, z, o) => {
    x -= c[0]; y -= c[1]; z -= c[2];
    o[0] = m[0] * x + m[3] * y + m[6] * z; o[1] = m[1] * x + m[4] * y + m[7] * z; o[2] = m[2] * x + m[5] * y + m[8] * z;
  };
}
export function unframe(c, e = [0, 0, 0]) { // 局部->世界
  const f = frame([0, 0, 0], e), r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; f(1, 0, 0, r[0]); f(0, 1, 0, r[1]); f(0, 0, 1, r[2]);
  return (x, y, z) => [c[0] + r[0][0] * x + r[0][1] * y + r[0][2] * z, c[1] + r[1][0] * x + r[1][1] * y + r[1][2] * z, c[2] + r[2][0] * x + r[2][1] * y + r[2][2] * z];
}
export function ellipsoid(c, r, e) {
  const f = frame(c, e), o = [0, 0, 0], mr = Math.min(...r);
  return (x, y, z) => {
    f(x, y, z, o);
    const k0 = Math.hypot(o[0] / r[0], o[1] / r[1], o[2] / r[2]);
    if (k0 < 1e-4) return -mr;
    const k1 = Math.hypot(o[0] / (r[0] * r[0]), o[1] / (r[1] * r[1]), o[2] / (r[2] * r[2]));
    return Math.max(k0 * (k0 - 1) / k1, -mr);
  };
}

// 三次插值查找表
function lut(keys, col, N = 256) {
  const t = keys.map(k => k[0]), v = keys.map(k => k[col]), n = t.length, m = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) m.push((v[1] - v[0]) / (t[1] - t[0]));
    else if (i === n - 1) m.push((v[n - 1] - v[n - 2]) / (t[n - 1] - t[n - 2]));
    else {
      const d0 = (v[i] - v[i - 1]) / (t[i] - t[i - 1]), d1 = (v[i + 1] - v[i]) / (t[i + 1] - t[i]);
      m.push((d0 * (t[i + 1] - t[i]) + d1 * (t[i] - t[i - 1])) / (t[i + 1] - t[i - 1]));
    }
  }
  const T0 = t[0], T1 = t[n - 1], out = new Float32Array(N + 1);
  let j = 0;
  for (let i = 0; i <= N; i++) {
    const x = T0 + (T1 - T0) * i / N; while (j < n - 2 && x > t[j + 1]) j++;
    const h = t[j + 1] - t[j], u = (x - t[j]) / h, u2 = u * u, u3 = u2 * u;
    out[i] = (2 * u3 - 3 * u2 + 1) * v[j] + (u3 - 2 * u2 + u) * h * m[j] + (-2 * u3 + 3 * u2) * v[j + 1] + (u3 - u2) * h * m[j + 1];
  }
  return x => { const f = clamp((x - T0) / (T1 - T0), 0, 1) * N, i = Math.min(f | 0, N - 1); return out[i] + (out[i + 1] - out[i]) * (f - i); };
}
// 放样：keys = [t, 外侧半径, 内侧半径, 前半径, 后半径, (cx, cz, n)]；t 是沿 A->B 的 0..1
export function loft(A, B, keys, zhint = [0, 0, 1], endRound = 0.02) {
  const Y = V.norm(V.sub(B, A)), L = V.len(V.sub(B, A));
  const Z = V.norm(V.sub(zhint, V.mul(Y, V.dot(zhint, Y))));
  let X = V.cross(Y, Z); if (X[0] < 0) X = V.mul(X, -1);
  const ks = keys.map(k => [k[0], k[1], k[2], k[3], k[4], k[5] ?? 0, k[6] ?? 0, k[7] ?? 2]);
  const [xp, xm, zp, zm, cx, cz, nn] = [1, 2, 3, 4, 5, 6, 7].map(c => lut(ks, c));
  const t0 = ks[0][0], t1 = ks[ks.length - 1][0];
  const fn = (x, y, z) => {
    const px = x - A[0], py = y - A[1], pz = z - A[2];
    const t = (px * Y[0] + py * Y[1] + pz * Y[2]) / L;
    const tc = clamp(t, t0, t1);
    const lx = px * X[0] + py * X[1] + pz * X[2] - cx(tc), lz = px * Z[0] + py * Z[1] + pz * Z[2] - cz(tc);
    const a = lx > 0 ? xp(tc) : xm(tc), b = lz > 0 ? zp(tc) : zm(tc), n = nn(tc);
    const ux = Math.abs(lx / a) + 1e-9, uz = Math.abs(lz / b) + 1e-9;
    let d;
    if (n < 2.02) {
      const k0 = Math.sqrt(ux * ux + uz * uz), k1 = Math.sqrt(ux * ux / (a * a) + uz * uz / (b * b));
      d = k0 * (k0 - 1) / k1;
    } else {
      const s = Math.pow(ux, n) + Math.pow(uz, n), k0 = Math.pow(s, 1 / n), c = Math.pow(k0, 1 - n);
      const gx = c * Math.pow(ux, n - 1) / a, gz = c * Math.pow(uz, n - 1) / b;
      d = (k0 - 1) / Math.sqrt(gx * gx + gz * gz);
    }
    d = Math.max(d, -Math.min(a, b));
    const q1 = d + endRound, q2 = Math.max(t0 - t, t - t1) * L + endRound;
    d = Math.min(Math.max(q1, q2), 0) + Math.hypot(Math.max(q1, 0), Math.max(q2, 0)) - endRound;
    return d;
  };
  fn.local = (x, y, z) => { const px = x - A[0], py = y - A[1], pz = z - A[2]; return (px * Y[0] + py * Y[1] + pz * Y[2]) / L; };
  fn.at = (t, lx, lz) => V.add(V.add(V.add(A, V.mul(Y, t * L)), V.mul(X, lx)), V.mul(Z, lz));
  return fn;
}

// 笔触：沿折线的高斯凸起（amp>0）或凹陷（amp<0）。点 = [x,y,z,r,amp]
export function stroke(pts) {
  let R = 0; const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of pts) { R = Math.max(R, p[3]); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } }
  R *= 2.6;
  const fn = (x, y, z) => {
    if (x < lo[0] - R || y < lo[1] - R || z < lo[2] - R || x > hi[0] + R || y > hi[1] + R || z > hi[2] + R) return 0;
    let best = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
      const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t, r = a[3] + (b[3] - a[3]) * t, amp = a[4] + (b[4] - a[4]) * t;
      const v = amp * Math.exp(-(dx * dx + dy * dy + dz * dz) / (r * r));
      if (Math.abs(v) > Math.abs(best)) best = v;
    }
    return best;
  };
  fn.box = [lo[0] - R, lo[1] - R, lo[2] - R, hi[0] + R, hi[1] + R, hi[2] + R]; return fn;
}
export function blob(c, r, amp, e) {
  const f = frame(c, e), o = [0, 0, 0], R = Math.max(...r) * 2.6;
  const fn = (x, y, z) => {
    if (Math.abs(x - c[0]) > R || Math.abs(y - c[1]) > R || Math.abs(z - c[2]) > R) return 0;
    f(x, y, z, o); const q = (o[0] / r[0]) ** 2 + (o[1] / r[1]) ** 2 + (o[2] / r[2]) ** 2;
    return q > 7 ? 0 : amp * Math.exp(-q);
  };
  fn.box = [c[0] - R, c[1] - R, c[2] - R, c[0] + R, c[1] + R, c[2] + R]; return fn;
}

// 笔触空间索引：3cm 一格
export function strokeField(B, cell = .03) {
  const M = new Map(), key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512), none = [];
  for (const b of B) { const q = b.box.map(v => Math.floor(v / cell)); for (let i = q[0]; i <= q[3]; i++) for (let j = q[1]; j <= q[4]; j++) for (let k = q[2]; k <= q[5]; k++) { const h = key(i, j, k); let l = M.get(h); if (!l) M.set(h, l = []); l.push(b); } }
  return (x, y, z) => { const l = M.get(key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell))); if (!l) return 0; let s = 0; for (let i = 0; i < l.length; i++) s += l[i](x, y, z); return s; };
}
