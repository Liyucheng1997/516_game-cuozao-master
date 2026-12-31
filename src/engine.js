import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { N8AOPass } from 'n8ao';

export function createEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fb0ae); scene.fog = new THREE.FogExp2(0x93a5a1, .042);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .03, 40);
  const E = { renderer, scene, camera, quality: 1, passes: {} };
  const composer = E.composer = new EffectComposer(renderer);
  const ao = E.ao = new N8AOPass(scene, camera, innerWidth, innerHeight);
  Object.assign(ao.configuration, { aoRadius: .30, distanceFalloff: .6, intensity: 2.6, aoSamples: 16, denoiseSamples: 8, denoiseRadius: 8, halfRes: true, gammaCorrection: false, transparencyAware: false });
  ao.beautyRenderTarget.samples = 4; composer.addPass(ao);
  E.addFluid = pass => { composer.insertPass(pass, 1); E.fluid = pass; };
  const bloom = E.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), .22, .75, 1.0); composer.addPass(bloom);
  const grade = E.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uFade: { value: 0 }, uFog: { value: 0 }, uAsp: { value: 1 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uT,uFade,uFog,uAsp; varying vec2 vUv;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){ vec2 c=vUv-.5; vec3 col=texture2D(tDiffuse,vUv).rgb; float v=dot(c*vec2(uAsp/1.6,1.),c*vec2(uAsp/1.6,1.));
      col=max(col,0.); float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l),col,1.10); col*=mix(vec3(.96,1.0,1.03),vec3(1.03,1.,.96),smoothstep(.0,.9,l));
      col*=1.-v*.62; float fg=uFog*smoothstep(.10,.42,v)*(n(c*7.+uT*.02)*.5+.5); col=mix(col,vec3(.62,.66,.65),fg);
      col+=(h(vUv*913.+fract(uT))-.5)*.012*(l+.15); col*=1.-uFade; gl_FragColor=vec4(col,1.); }` }); composer.addPass(grade);
  composer.addPass(new OutputPass());
  // 场景自捕获环境光：让反射和漫反射都来自这间澡堂
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cube = new THREE.CubeCamera(.05, 30, cubeRT); cube.position.set(0, 1.35, .15); E.cubeTex = cubeRT.texture;
  const pmrem = new THREE.PMREMGenerator(renderer); let last = null;
  E.bakeEnv = hide => { const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const sh = renderer.shadowMap.autoUpdate; const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    for (let k = 0; k < (last ? 1 : 2); k++) { cube.update(renderer, scene); const rt = pmrem.fromCubemap(cubeRT.texture); scene.environment = rt.texture; scene.environmentIntensity = .85; last?.dispose(); last = rt; }
    renderer.toneMapping = tm; hide.forEach((o, i) => o.visible = vis[i]); };
  E.resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 2) * E.quality; renderer.setPixelRatio(pr); renderer.setSize(w, h); composer.setPixelRatio(pr); composer.setSize(w, h); camera.aspect = w / h; camera.fov = w / h < 1.3 ? 62 : 52; camera.updateProjectionMatrix(); grade.uniforms.uAsp.value = w / h; };
  addEventListener('resize', E.resize); E.resize();
  // 掉帧自动降级
  let acc = 0, cnt = 0; E.auto = true;
  E.tick = dt => { if (!E.auto || document.hidden) return; acc += dt; cnt++; if (acc > 3) { const f = cnt / acc; if (f < 38 && E.quality > .5) { E.quality = Math.max(.5, E.quality - .15); E.resize(); } acc = cnt = 0; } };
  E.render = t => { grade.uniforms.uT.value = t % 100; composer.render(); };
  return E;
}
