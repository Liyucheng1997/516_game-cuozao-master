import * as THREE from 'three';
const cache = new Map();
export function loadModel(name) {
  if (!cache.has(name)) cache.set(name, (async () => {
    const r = await fetch(`${import.meta.env.BASE_URL}models/${name}.bin`);
    if (!r.ok) throw new Error('模型加载失败 ' + name);
    let buf = await r.arrayBuffer();
    const h = new Uint8Array(buf, 0, 2);
    if (h[0] === 0x1f && h[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const hl = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
    let o = 4 + hl; const { nv, ni } = meta;
    const di = new Int32Array(buf, o, ni); o += ni * 4;
    const idx = new Uint32Array(ni); let p = 0; for (let i = 0; i < ni; i++) idx[i] = p += di[i];
    const tint = new Uint8Array(buf, o, nv * 4); o += nv * 4; const si = new Uint8Array(buf, o, nv * 4); o += nv * 4; const sw = new Uint8Array(buf, o, nv * 4); o += nv * 4;
    const q = new Int16Array(buf, o, nv * 3); o += nv * 6; const qn = new Int16Array(buf, o, nv * 3);
    const pos = new Float32Array(nv * 3); for (let i = 0; i < nv * 3; i++) pos[i] = q[i] / 32767 * 2;
    return { meta, idx, tint, si, sw, pos, qn };
  })());
  return cache.get(name);
}
// 取其中若干分块，组成 BufferGeometry
export function makeGeometry(m, filter = () => true) {
  const gs = m.meta.groups.filter(g => filter(g.name)); let nv = 0, ni = 0; for (const g of gs) { nv += g.vCount; ni += g.iCount; }
  const pos = new Float32Array(nv * 3), nrm = new Int16Array(nv * 3), tint = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), idx = new Uint32Array(ni);
  let v = 0, q = 0;
  for (const g of gs) {
    const a = g.vStart, b = a + g.vCount;
    pos.set(m.pos.subarray(a * 3, b * 3), v * 3); nrm.set(m.qn.subarray(a * 3, b * 3), v * 3); tint.set(m.tint.subarray(a * 4, b * 4), v * 4); si.set(m.si.subarray(a * 4, b * 4), v * 4); sw.set(m.sw.subarray(a * 4, b * 4), v * 4);
    for (let i = 0; i < g.iCount; i++) idx[q + i] = m.idx[g.iStart + i] - a + v;
    v += g.vCount; q += g.iCount;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); return geo;
}
