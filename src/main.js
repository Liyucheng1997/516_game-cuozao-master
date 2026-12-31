import * as THREE from 'three';
import { createEngine } from './engine.js';
import { buildBathhouse, TABLE_Y, POOL_Y } from './world/bathhouse.js';
import { Person } from './character/person.js';
import { loadModel } from './character/loader.js';
import { Session } from './play/session.js';
import { Fluid, FluidPass } from './play/fluid.js';
import { Rolls } from './play/rolls.js';
import { makeHands } from './play/hands.js';
import { UI } from './game/ui.js';
import { Game } from './game/game.js';
import { audio } from './audio/audio.js';

const L = document.getElementById('load'), bar = L.querySelector('i'), msg = L.querySelector('p'), prog = async (v, t) => { bar.style.width = v * 100 + '%'; if (t) msg.textContent = t; await new Promise(r => setTimeout(r, 16)); };
(async () => {
  try { Object.assign(audio.vol, JSON.parse(localStorage.getItem('cuozao.vol') || '{}')); } catch { }
  await prog(.08, '正在烧水'); const E = createEngine(document.getElementById('c')); const uq = +localStorage.getItem('cuozao.q'); if (uq) { E.userQ = E.quality = uq; E.resize(); }
  await prog(.2, '擦瓷砖'); const W = buildBathhouse(E.scene);
  await prog(.42, '叠毛巾'); const hands = await makeHands(E.scene), fluid = new Fluid(), rolls = new Rolls(E.scene), S = new Session(E, W, hands, fluid, rolls); E.addFluid(new FluidPass(fluid, E.camera, () => E.ao.beautyRenderTarget.depthTexture, E.cubeTex)); E.resize();
  await prog(.6, '池子里已经有人了'); const npc = []; for (const o of [{ type: 'fat', tone: 0xd6a283, hair: 'buzz', seed: 3, at: [-2.25, -.70, -4.02, .10], pose: 'soak', eye: 0 }, { type: 'oldman', tone: 0xcb9674, hair: 'ring', hairColor: 0xc9c5bc, seed: 5, at: [.55, -.72, -3.98, -.25], pose: 'soak', eye: .8 }, { type: 'slim', tone: 0xdba98a, hair: 'short', seed: 8, at: [-3.62, -.355, -.75, 1.45], pose: 'sit', eye: .9, shorts: 0x6a4a3a }]) { const p = await new Person({ ...o, lod: true, noShadow: o.pose === 'soak' }).load(); p.root.position.set(o.at[0], o.at[1], o.at[2]); p.root.rotation.y = o.at[3]; p.setPose(o.pose); p.eyeT = o.eye; p.u.uGrimeCol.value.set(0); E.scene.add(p.group); npc.push(p); }
  await prog(.8, '摆好搓澡床'); const ui = new UI(document.getElementById('ui')), game = new Game({ E, W, S, ui }); E.camera.position.set(-1, 1.55, 1.75); E.camera.lookAt(.75, .95, -1.6);
  E.bakeEnv([hands.R.root, hands.L.root, S.ladle, ...npc.map(n => n.group)]); Promise.all(['normal', 'strong', 'fat', 'oldman', 'slim'].flatMap(t => [loadModel('body_' + t), loadModel('lo_' + t)])).catch(() => { });
  // 预编译客人材质，避免第一位进门时卡顿
  await prog(.9); { const w = await new Person({ type: 'slim' }).load(); w.root.position.set(0, 0, -1); E.scene.add(w.group); S.ladle.visible = true; E.render(0); S.ladle.visible = false; for (const k of ['flat', 'cup', 'grip', 'mitt']) { hands.R.show(k); hands.L.show(k === 'mitt' ? 'flat' : k); hands.R.root.position.set(0, 1, 0); hands.L.root.position.set(0, 1, 0); E.render(0); } w.dispose(); }
  const vis = v => { hands.R.root.visible = hands.L.root.visible = v; }; let last = performance.now(), t = 0;
  const frame = dt => { t += dt; W.update(dt, t); if (!game.paused) { fluid.step(dt, game.P?.side ? game.P : null); const work = S.cam.mode === 'work'; vis(work); if (work) S.update(dt, t); else { S.ladle.visible = false; S.updPuffs?.(dt); audio.scrub(0, 0, 0, 0); audio.rub(0); audio.pour(0, fluid.floorHits); } rolls.step(dt, game.P?.side ? game.P : null); game.update(dt, t); game.P?.update(dt, t); } npc.forEach((n, i) => { n.update(dt, t); n.bones.head.rotation.y = Math.sin(t * .23 + i * 2) * .35; n.bones.head.rotation.x = -.08 + Math.sin(t * .31 + i) * .06; }); audio.update(); E.render(t); };
  const loop = now => { requestAnimationFrame(loop); if (window.__manual) return; const raw = (now - last) / 1000; last = now; E.tick(raw); frame(Math.max(0, Math.min(raw, .05))); }; requestAnimationFrame(loop);
  await prog(1); L.style.opacity = 0; setTimeout(() => L.remove(), 700); if (import.meta.env.DEV) window.__g = { E, W, S, game, fluid, rolls, npc, audio, frame, THREE }; game.title(); window.ready = 1;
})().catch(e => { console.error(e); msg.textContent = '出错了：' + e.message; });
