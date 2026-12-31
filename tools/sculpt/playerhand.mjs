// 搓澡师傅自己的手：掌心朝 -Y，手指朝 -Z，拇指朝 -X（右手），手腕在原点，小臂沿 +Z
import { V, clamp, sstep, smin, loft, rcone, blob, stroke } from './sdf.mjs';
import { makeHand } from './body.mjs';
import { surfaceNets, refine, merge } from './mesher.mjs';
export const HANDS = ['flat', 'cup', 'grip', 'mitt'];
export function makePlayerHand(pose, h) {
  const W = [0, 0, 0], Y = [0, 0, -1], Z = [-1, 0, 0], P = (a, z, n) => [-z, n, -a];
  const cfg = { flat: { curl: [2, 3, 3], spread: 1.3 }, mitt: { curl: [2, 3, 3], spread: .6 }, cup: { curl: [20, 16, 12], spread: .1 }, grip: { curl: [58, 78, 46], spread: .1, thumb: -1.2 } }[pose];
  const hand = makeHand(P, W, Y, Z, { ...cfg, fat: .25 });
  const farm = loft([0, 0, 0], [0, .006, .30], [[-.06, .029, .027, .0185, .0185], [.08, .0285, .027, .020, .019], [.25, .031, .030, .025, .023], [.5, .040, .040, .034, .031], [.75, .048, .046, .041, .038], [.90, .046, .044, .042, .039], [1.02, .0445, .0425, .041, .042], [1.18, .0455, .0435, .043, .045], [1.45, .050, .048, .052, .050], [1.75, .054, .051, .056, .053], [2.1, .060, .055, .059, .057], [2.8, .064, .060, .064, .060]], [0, 1, 0]);
  const S = [blob([.026, .012, .020], [.010, .010, .011], .005), blob([.012, .040, .305], [.016, .012, .022], .006), stroke([[.040, .02, .33, .016, -.002], [.044, .02, .45, .018, -.003]]), stroke([[-.012, .022, .02, .008, .0015], [-.02, .032, .14, .012, .002]]), stroke([[.004, -.019, .015, .004, .002], [.004, -.022, .09, .006, .001]])];
  // 手背青筋
  if (pose !== 'grip') S.push(stroke([[-.020, .016, -.075, .0030, .0014], [-.006, .0175, -.040, .0030, .0018], [-.012, .0195, .0, .0034, .0018], [-.022, .026, .08, .004, .0018], [-.02, .034, .16, .005, .001]]), stroke([[.018, .0155, -.078, .0028, .0012], [.006, .0175, -.045, .0030, .0016], [-.008, .0185, -.015, .003, .0010]]));
  const f = (x, y, z) => { let d = smin(hand(x, y, z), farm(x, y, z), .014); if (d < .03) for (const s of S) d -= s(x, y, z); return d; };
  const lo = [-.085, -.10, pose === 'mitt' ? -.006 : -.215], hi = [.085, .085, .78];
  // 手掌细、小臂粗
  const cut = .012, a = surfaceNets(f, lo, [hi[0], hi[1], cut + .0025], h), b = surfaceNets(f, [lo[0], -.085, cut], hi, h * 1.7);
  refine(f, a, h, 3); refine(f, b, h * 1.7, 3);
  const list = [a, b], cloth = [];
  if (pose === 'mitt') { // 搓澡巾：一只扁口袋
    const pal = loft([0, 0, .012], [0, 0, -.196], [[-.3, .050, .049, .027, .0245, 0, 0, 2.5], [0, .047, .046, .024, .0215, 0, 0, 2.6], [.12, .046, .045, .0215, .020, 0, 0, 2.7], [.4, .053, .052, .0205, .019, 0, 0, 3.0], [.75, .054, .052, .0165, .0155, 0, 0, 3.2], [.93, .050, .048, .0135, .0135, 0, 0, 3.0], [1, .043, .042, .0115, .0115, 0, 0, 2.6]], [0, 1, 0], .012);
    const th = rcone([-.036, -.008, -.040], [-.056, -.010, -.104], .0175, .0140);
    const kn = [[-.03, -.094], [-.01, -.099], [.011, -.095], [.03, -.086]].map(([x, z]) => blob([x, .018, z], [.010, .010, .012], .0030));
    const g = (x, y, z) => { let d = smin(pal(x, y, z), th(x, y, z), .018); for (const k of kn) d -= k(x, y, z);
      d -= .0011 * Math.sin(z * 210 + Math.sin(x * 70) * 1.6) * sstep(-.05, .0, z) + .0009 * Math.sin(x * 120 + z * 90) * sstep(-.1, -.02, z) + .0016 * sstep(-.004, .000, z);
      const seam = .0012 * Math.exp(-((y + .001) ** 2) / .000003) * sstep(.0, -.01, z); return d - seam; };
    const c = surfaceNets(g, [-.092, -.045, -.235], [.075, .05, .0105], h * 1.05); refine(g, c, h * 1.05, 2); list.push(c); cloth.push(c.P.length / 3);
  }
  const m = merge(list), n = m.P.length / 3, nSkin = n - (cloth[0] || 0);
  const tint = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]], ff = f;
    let ao = 0; for (const d of [.004, .01, .022]) ao += clamp(ff(x + m.N[i * 3] * d, y + m.N[i * 3 + 1] * d, z + m.N[i * 3 + 2] * d) / d, 0, 1) / 3; if (i >= nSkin) ao = 1;
    const w = sstep(-.02, .035, z), w2 = sstep(.235, .365, z); si[i * 4] = 0; si[i * 4 + 1] = 1; sw[i * 4] = Math.round((1 - w) * 255); sw[i * 4 + 2] = Math.round(w2 * 255); sw[i * 4 + 1] = 255 - sw[i * 4] - sw[i * 4 + 2];
    const kn = Math.exp(-((z + .09) ** 2) / .0002) * (y > .004 ? .6 : .2), tip = sstep(-.13, -.17, z) * .6;
    tint[i * 4] = clamp(kn + tip + (y < -.008 && z < 0 ? .45 : 0), 0, 1) * 255; tint[i * 4 + 1] = i < nSkin ? hand.nail(x, y, z) * 255 : 0; tint[i * 4 + 2] = i >= nSkin ? 240 : 144; tint[i * 4 + 3] = ao * 255;
  }
  return { P: m.P, N: m.N, I: m.I, tint, si, sw, extra: { nSkin } };
}
