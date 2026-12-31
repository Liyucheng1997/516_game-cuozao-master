import * as THREE from 'three';
import { skinTex, crumbTex, foamTex, dropTex, canvasTex } from '../world/textures.js';

let shared = null;
export function skinTextures() { return shared ||= { skin: skinTex(), crumb: crumbTex(), foam: foamTex(), drop: dropTex() }; }

// 手压在身上的形变：两只手，局部系椭圆压痕 + 沿搓动方向的拖拽 + 四周隆起 + 惯性抖动
export const DEFORM_UNI = () => ({
  uH0: { value: new THREE.Vector4(0, -9, 0, 0) }, uH1: { value: new THREE.Vector4(0, -9, 0, 0) }, // xyz 位置, w 压深(m)
  uHN0: { value: new THREE.Vector3(0, 1, 0) }, uHN1: { value: new THREE.Vector3(0, 1, 0) }, uHF0: { value: new THREE.Vector3(0, 0, -1) }, uHF1: { value: new THREE.Vector3(0, 0, -1) },
  uDrag: { value: new THREE.Vector3() }, uJig: { value: new THREE.Vector4(0, -9, 0, 0) }, uJigP: { value: new THREE.Vector4(0, 1, 0, 0) }, uShove: { value: new THREE.Vector3() }, uBreath: { value: 0 }, uTable: { value: -9 }, uFace: { value: new THREE.Vector4() }, uFat: { value: .3 },
});
export const DEFORM_PARS = /* glsl */`
uniform vec4 uH0,uH1,uJig,uJigP,uFace; uniform vec3 uHN0,uHN1,uHF0,uHF1,uDrag,uShove; uniform float uBreath,uTable,uFat;
vec3 pressOne(vec3 p, vec4 h, vec3 n, vec3 f, float drag){
  if(h.w<.0002) return vec3(0.); vec3 r=p-h.xyz; float d2=dot(r,r); if(d2>.09) return vec3(0.);
  vec3 s=normalize(cross(n,f)); float a=dot(r,s)/.068, b=(dot(r,f)-.052)/.112, c=dot(r,n)/.075; float q=a*a+b*b; float e=exp(-q*1.15)*exp(-c*c*.8);
  float ring=q*exp(-q*.62)*exp(-c*c*.6)*.42;
  float body=exp(-d2/.022)*exp(-c*c*.4);
  return -n*h.w*(e-ring*.55) + uDrag*drag*(e*.55+body*.45); }
vec3 deformW(vec3 p, vec3 nW){
  vec3 o=pressOne(p,uH0,uHN0,uHF0,1.)+pressOne(p,uH1,uHN1,uHF1,.15);
  float jd=distance(p,uJig.xyz); if(uJig.w>0.&&jd<.42){ float w=uJigP.x*exp(-uJig.w*5.5)*exp(-jd*7.)*sin(uJig.w*46.-jd*62.)*smoothstep(0.,.05,uJig.w*.6+.05-jd*.12+.02); o+=nW*w; }
  o+=uShove*smoothstep(-.02,.10,p.y-uTable); return o; }
vec3 faceRest(vec3 p){ // 表情（静止姿态）：x 皱眉/疼 y 笑 z 张嘴 w 抬眉
  if(p.y<1.49||p.z<.02) return p; float ax=abs(p.x), sg=sign(p.x);
  float mc=exp(-(pow(ax-.0245,2.)+pow(p.y-1.535,2.))/.00012), br=exp(-(pow(ax-.022,2.)/.0005+pow(p.y-1.620,2.)/.00012)), ck=exp(-(pow(ax-.040,2.)+pow(p.y-1.572,2.))/.00030), jaw=smoothstep(1.5352,1.529,p.y)*smoothstep(.0,.05,p.z);
  p+=vec3(sg*.0035,.0045,-.001)*mc*uFace.y+vec3(0.,.0035,.002)*ck*uFace.y; p+=vec3(-sg*.0035,-.0030,.0012)*br*uFace.x+vec3(sg*.002,-.003,0.)*mc*uFace.x+vec3(0.,.002,.0015)*ck*uFace.x; p.y+=br*.004*uFace.w; p+=vec3(0.,-.0085,-.002)*jaw*uFace.z; return p; }
vec3 breathRest(vec3 p, vec3 n){ float c=exp(-pow((p.y-1.24)/.12,2.))*.0045+exp(-pow((p.y-1.06)/.09,2.))*(.004+.003*uFat); return p+n*c*uBreath*smoothstep(.36,.16,abs(p.x)); }
`;
const TABLE_CLAMP = `
  { float ty=uTable; float lim=ty+.0015; float dd=wp.y-lim; if(dd<.022){ float k=.022; float y=lim+k*exp((dd-k)/k)*1.0; float sq=max(y-wp.y,0.); wp.y=y; wp.xz+=wn.xz*sq*.35; } }`;

export function makeSkinMaterial(o = {}) {
  const T = skinTextures();
  const u = { ...DEFORM_UNI(), tSkin: { value: T.skin }, tCrumb: { value: T.crumb }, tFoam: { value: T.foam }, tDrop: { value: T.drop }, uTone: { value: new THREE.Color(o.tone ?? 0xd8a686) }, uGrimeCol: { value: new THREE.Color(o.grime ?? 0x4d4338) }, uT: { value: 0 },
    uInspect: { value: 0 }, uAge: { value: o.age ?? 0 }, uHairCol: { value: new THREE.Color(o.hair ?? 0x15120f) }, uScalp: { value: o.scalp ?? .6 }, uEye: { value: 0 }, uLook: { value: new THREE.Vector2() }, uTat: { value: o.tattoo ?? null }, uTatOn: { value: o.tattoo ? 1 : 0 }, uStubble: { value: o.stubble ?? .35 }, uTableOn: { value: 1 } };
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .5, clearcoat: 1, clearcoatRoughness: .1, specularIntensity: .8, ior: 1.42 });
  m.userData.u = u; const states = o.states !== false;
  m.defines = { ...m.defines, ...(states ? { USE_STATES: '' } : {}), ...(o.tattoo ? { USE_TAT: '' } : {}), ...(o.hand ? { IS_HAND: '' } : {}) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aTint; varying vec4 vTint; varying vec3 vRest, vRN;
      #ifdef USE_STATES
      attribute vec4 aState, aState2; varying vec4 vState, vState2;
      #endif
      ${DEFORM_PARS}`)
      .replace('#include <begin_vertex>', `vRest=position; vRN=normal; vTint=aTint;
      #ifdef USE_STATES
      vState=aState; vState2=aState2;
      #endif
      vec3 transformed=breathRest(faceRest(position),normal);`)
      .replace('#include <project_vertex>', `
      { vec4 wp4=modelMatrix*vec4(transformed,1.); vec3 wp=wp4.xyz; vec3 wn=normalize(mat3(modelMatrix)*objectNormal);
        ${TABLE_CLAMP}
        wp+=deformW(wp,wn); wDef=wp; }
      vec4 mvPosition=viewMatrix*vec4(wDef,1.); gl_Position=projectionMatrix*mvPosition;`)
      .replace('void main() {', 'void main() { vec3 wDef;').replace('#include <worldpos_vertex>', `vec4 worldPosition=vec4(wDef,1.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vTint; varying vec3 vRest, vRN; uniform sampler2D tSkin,tCrumb,tFoam,tDrop; uniform vec3 uTone,uGrimeCol,uHairCol; uniform float uT,uInspect,uAge,uScalp,uEye,uTatOn,uStubble; uniform vec2 uLook;
      #ifdef USE_TAT
      uniform sampler2D uTat;
      #endif
      #ifdef USE_STATES
      varying vec4 vState, vState2;
      #endif
      vec3 gTW; vec4 tri(sampler2D t, float k){ vec3 p=vRest*k; return texture2D(t,p.zy)*gTW.x+texture2D(t,p.xz)*gTW.y+texture2D(t,p.xy)*gTW.z; }
      vec3 triN(sampler2D t, float k, float amt, inout float a){ vec3 p=vRest*k; vec4 x=texture2D(t,p.zy),y=texture2D(t,p.xz),z=texture2D(t,p.xy); a=x.a*gTW.x+y.a*gTW.y+z.a*gTW.z; vec2 nx=(x.xy*2.-1.)*amt,ny=(y.xy*2.-1.)*amt,nz=(z.xy*2.-1.)*amt; return vec3(0.,nx.y,nx.x)*gTW.x+vec3(ny.x,0.,ny.y)*gTW.y+vec3(nz.x,nz.y,0.)*gTW.z; }
      float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      vec3 gBump; float gWet,gRough,gCC; vec3 gCCBump;`)
      .replace('#include <color_fragment>', `
      gTW=pow(abs(normalize(vRN)),vec3(5.)); gTW/=gTW.x+gTW.y+gTW.z; float ha,ca=0.,fa=0.,da=0.;
      vec3 sN=triN(tSkin,9.,.32+uAge*.25,ha); float ha2; vec3 sN2=triN(tSkin,2.2,.10+uAge*.25,ha2);
      gBump=sN+sN2; float ao=vTint.a; vec3 tone=uTone; float big=vn(vRest*9.), mid=vn(vRest*34.), fine=vn(vRest*150.);
      vec3 col=tone*(.90+.13*big+.09*(ha-.5)*1.4+.05*mid);
      col=mix(col,col*vec3(1.05,.72,.64),vTint.r*.55+max(0.,big-.55)*.12); col*=mix(vec3(1.),vec3(.93,.80,.74),(1.-ao)*.75);
      float mole=smoothstep(.052,.03,length(fract(vRest*7.+vec3(vn(floor(vRest*7.)),vn(floor(vRest*7.)+9.),vn(floor(vRest*7.)+17.))*.6)-.5)*(1.+.8*vn(floor(vRest*7.)+3.)))*step(.72,vn(floor(vRest*7.)*3.7)); 
      gRough=.50+.10*(ha-.5); gWet=0.; gCC=0.; gCCBump=vec3(0.);
      #ifndef IS_HAND
      col=mix(col,col*vec3(.38,.27,.23),mole*.75);
      { float ax=abs(vRest.x);
        if(vRest.y>1.49){ float yy=vRest.y; vec3 p=vec3(ax,yy,vRest.z);
          float lip=1.-smoothstep(.75,1.08,length(vec2(ax/.0240,(yy-(1.5345+.0018*exp(-pow((ax-.0065)/.005,2.))))/(.0088*(1.-ax/.040))))); if(vRest.z>.06) col=mix(col,tone*vec3(.86,.50,.47),lip*.72);
          float ml=1.-smoothstep(.0005,.0016+uFace_z*.004,abs(yy-1.5350-.0005*sin(ax*300.))); if(vRest.z>.07&&ax<.0240) col=mix(col,vec3(.14,.045,.04),ml*(.65+.3*uFace_z));
          float st=smoothstep(1.565,1.548,yy+ax*.12)*smoothstep(1.488,1.503,yy)*smoothstep(-.005,.03,vRest.z)*(1.-lip)*uStubble; col=mix(col,mix(uHairCol,tone,.35),st*(.28+.45*step(.55,vn(vRest*1500.))));
          float hs=vTint.g*uScalp; col=mix(col,mix(uHairCol,tone*.7,.18),hs*.95); gRough=mix(gRough,.62,hs);
          // 眼睛：闭眼一条睫毛线，睁眼画出眼白和虹膜
          vec2 e=vec2(ax-.0315,yy-1.5985); float up=.0051*(1.-pow(abs(e.x)/.0148,2.2))*uEye, lo=-.0032*(1.-pow(abs(e.x)/.0148,2.))*max(uEye,.0)-.0036*(1.-uEye)*(1.-pow(abs(e.x)/.0150,2.)); float upC=mix(lo,up,uEye);
          if(vRest.z>.055&&abs(e.x)<.0165&&abs(e.y)<.014){ float ins=smoothstep(.0004,-.0004,e.y-upC)*smoothstep(-.0004,.0004,e.y-lo)*step(abs(e.x),.0148)*step(.05,uEye);
            vec2 ic=vec2(sign(vRest.x)*uLook.x*.0045,uLook.y*.0025+.0010); float ir=length(e-ic); vec3 ey=vec3(.80,.76,.72)*(1.-.35*smoothstep(.004,.0145,abs(e.x))); ey=mix(ey,vec3(.095,.045,.022)*(1.+1.2*smoothstep(.0055,.002,ir)),smoothstep(.0061,.0055,ir)); ey=mix(ey,vec3(.008),smoothstep(.0027,.0022,ir)); ey*=.55+.45*smoothstep(0.,.0035,upC-e.y); ey+=vec3(.9)*smoothstep(.0011,.0006,length(e-ic-vec2(-.0016,.0018)));
            col=mix(col,ey,ins); gRough=mix(gRough,.07,ins); gBump*=1.-ins; float ln=(1.-smoothstep(.0005,.0017,abs(e.y-upC)))*smoothstep(.0162,.0140,abs(e.x)); col=mix(col,vec3(.045,.028,.022),ln*.85); float l2=(1.-smoothstep(.0002,.0010,abs(e.y-lo)))*step(abs(e.x),.0148)*uEye; col=mix(col,vec3(.25,.12,.10),l2*.5); } }
        // 乳晕（男性，小而淡）
        if(vRest.z>.05&&vRest.y>1.2&&vRest.y<1.32){ float a=length(vec2(ax-.098,vRest.y-uNip)); col=mix(col,tone*vec3(.66,.42,.36),smoothstep(.0135,.0100,a+mid*.0025)*.75); } }
      #endif
      { float nl=0.;
        #ifdef IS_HAND
        nl=vTint.g;
        #else
        if(vRest.y<1.) nl=vTint.g;
        #endif
        col=mix(col,vec3(.90,.66,.58),nl*.65); gRough=mix(gRough,.26,nl); gBump*=1.-nl; }
      #ifdef USE_TAT
      { vec2 tu=vec2(-vRest.x/.30+.5,(vRest.y-1.115)/.30); if(vRest.z<-.03&&tu.x>0.&&tu.x<1.&&tu.y>0.&&tu.y<1.){ vec4 tt=texture2D(uTat,tu); 
        #ifdef USE_STATES
        float keep=smoothstep(.05,.6,vState.x+.25*vn(vRest*60.)); 
        #else
        float keep=1.;
        #endif
        col=mix(col,tt.rgb,tt.a*.86*keep*uTatOn); } }
      #endif
      #ifdef USE_STATES
      { float g=vState.x, cr=vState.y, rd=vState.z; gWet=vState.w; float fo=vState2.x, milk=vState2.y, flow=vState2.z, cup=vState2.w;
        // 泛红
        float blot=.72+.5*vn(vRest*24.)-.18*fine; col=mix(col,col*vec3(1.10,.56,.50),clamp(rd*blot,0.,1.)*.80); col=mix(col,col*vec3(.70,.24,.30),cup*.85*blot);
        // 泥膜：暗、黄灰、斑驳
        float pn=vn(vRest*24.)*.14+vn(vRest*85.)*.36+vn(vRest*230.)*.50; float patchy=smoothstep(.02,.95,g*(.72+.56*pn)); vec3 gcol=mix(col*vec3(.62,.60,.56),uGrimeCol*(.9+.35*mid),.34+.26*g); float pore=vn(vRest*420.)*.22; col=mix(col,gcol,clamp(patchy*(.62+pore)+g*.10,0.,.88)); gRough=mix(gRough,.80,patchy*.6);
        // 搓起来的泥屑
        float ch; vec3 cN=triN(tCrumb,5.2,1.35,ch); float th=1.-cr*.80; float c1=smoothstep(th,th+.10,ch)*step(.02,cr); col=mix(col,mix(col*.55,uGrimeCol,.72)*mix(1.0,1.75,smoothstep(th,1.,ch))*(.9+.3*fine),c1*.95); gBump=mix(gBump,cN,c1); gRough=mix(gRough,.86,c1);
        // 湿：变深、清漆层、水珠
        col*=1.-.13*gWet; float dm; vec3 dN=triN(tDrop,4.4,.9,dm); float dk=smoothstep(.35,.9,gWet)*dm*(1.-c1*.7)*step(.18,vn(vRest*21.)+gWet*.35); gCC=clamp(gWet*.62+dk*.4+flow,0.,1.)*(1.-c1*.6)*(1.-patchy*.25); float fl1=vn(vRest*vec3(60.,22.,60.)+vec3(0.,uT*1.6,uT*2.2))-.5; gCCBump=dN*dk+gBump*(.35-.25*flow)+vec3(fl1,0.,-fl1)*flow*.55; gRough=mix(gRough,.36,gWet*.6*(1.-c1));
        col=mix(col,vec3(.78,.77,.72),milk*(.30+.35*smoothstep(.4,.65,vn(vRest*13.))));
        // 泡沫
        if(fo>.01){ float fh,fh2; vec3 fN=triN(tFoam,10.,1.1,fh); vec3 fN2=triN(tFoam,27.,.8,fh2); float cov=smoothstep(.52,.80,fo*1.05+(vn(vRest*20.)-.5)*.55+(fh-.5)*.3); float thin=smoothstep(.05,.5,fo)*.35; col=mix(col,vec3(.70,.72,.72)*(.72+.34*fh2),max(cov*.96,thin*fh)); gBump=mix(gBump,fN+fN2,max(cov,thin)); gRough=mix(gRough,.32,cov); gCC*=1.-cov*.7; }
        // 巡检高亮
        float ins=uInspect*smoothstep(.10,.45,g)*(.6+.4*sin(uT*5.+vRest.y*30.)); col=mix(col,vec3(1.,.55,.08),ins*.62); 
      }
      #endif
      diffuseColor.rgb=col;`.replaceAll('uFace_z', 'uFaceF.z'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,.05,1.);')
      .replace('#include <normal_fragment_maps>', `
        { vec3 gn=normalize(vRN); vec3 b=gBump-gn*dot(gBump,gn); vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition),rx=dFdx(vRest),ry=dFdy(vRest);
          // 用 静止空间->视空间 的切平面映射把扰动带过去
          vec3 rn=normalize(cross(rx,ry)); float det=dot(rn,cross(rx,ry)); vec3 g1=cross(ry,rn)/det, g2=cross(rn,rx)/det; gB=(dpx*dot(b,g1)+dpy*dot(b,g2)); vec3 cb=gCCBump-gn*dot(gCCBump,gn); gCB=(dpx*dot(cb,g1)+dpy*dot(cb,g2)); if(any(isnan(gB))||any(isinf(gB))) gB=vec3(0.); if(any(isnan(gCB))||any(isinf(gCB))) gCB=vec3(0.);
          normal=normalize(normal+clamp(gB,-1.5,1.5)); }`)
      .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal=normalize(clearcoatNormal+clamp(gCB,-1.5,1.5));')
      .replace('void main() {', `uniform vec4 uFace; uniform float uFat; vec3 gB,gCB;\n void main() { vec4 uFaceF=uFace; float uNip=1.272-uFat*.015-uAge*.01;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat=saturate(gCC*.85); material.clearcoatRoughness=.09+.10*(1.-gWet);`)
      .replace('#include <aomap_fragment>', `{ float a=mix(1.,vTint.a,.75); reflectedLight.indirectDiffuse*=mix(vec3(a),vec3(1.),vec3(.22,.06,.03)); float so=saturate(pow(saturate(dot(normal,geometryViewDir))+a,exp2(-16.*material.roughness-1.))-1.+a); reflectedLight.indirectSpecular*=so; clearcoatSpecularIndirect*=so; }`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance *', `
        vec3 sssW=vec3(.30,.10,.05); float ndl=dot(geometryNormal,directLight.direction); vec3 sssI=saturate((ndl+sssW)/(1.+sssW)); sssI=sssI*sssI*.35+sssI*.65; reflectedLight.directDiffuse += sssI*directLight.color*`));
  };
  m.customProgramCacheKey = () => 'skin' + (states ? 1 : 0) + (o.tattoo ? 1 : 0) + (o.hand ? 1 : 0);
  return m;
}
// 浴裤/毛巾等随身布料：同样的形变
export function patchCloth(m, u, { clamp = true } = {}) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${DEFORM_PARS}`).replace('#include <begin_vertex>', 'vRest=position; vec3 transformed=breathRest(position,normal);').replace('void main() {', 'void main() { vec3 wDef;')
      .replace('#include <project_vertex>', `{ vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz; vec3 wn=normalize(mat3(modelMatrix)*objectNormal); ${clamp ? TABLE_CLAMP : ''} wp+=deformW(wp,wn); wDef=wp; } vec4 mvPosition=viewMatrix*vec4(wDef,1.); gl_Position=projectionMatrix*mvPosition;`).replace('#include <worldpos_vertex>', 'vec4 worldPosition=vec4(wDef,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest; uniform float uClothWet; float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ float w=sin(vRest.x*2600.)*sin(vRest.y*2600.); diffuseColor.rgb*=.94+.08*w; float band=smoothstep(.0012,.0,abs(fract(vRest.y*0.)-.5)); float side=smoothstep(.006,.004,abs(abs(atan(vRest.x-sign(vRest.x)*.05,vRest.z+.02))-1.62)*.12); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85),side*.9); diffuseColor.rgb*=mix(1.,.62,uClothWet*(.7+.3*vn(vRest*20.))); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.92,.45,uClothWet);'); };
  m.customProgramCacheKey = () => 'cloth' + clamp; return m;
}
export function makeDepthMaterial(u) { // 阴影里也要同样的形变，否则压下去的地方会自己挡自己
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DEFORM_PARS}`).replace('#include <beginnormal_vertex>', '').replace('#include <begin_vertex>', `vec3 objectNormal=normal; vec3 transformed=breathRest(position,normal);`)
    .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n#ifdef USE_SKINNING\n mat4 sm=mat4(0.); sm+=skinWeight.x*boneMatX; sm+=skinWeight.y*boneMatY; sm+=skinWeight.z*boneMatZ; sm+=skinWeight.w*boneMatW; objectNormal=(bindMatrixInverse*sm*bindMatrix*vec4(objectNormal,0.)).xyz;\n#endif`)
    .replace('#include <project_vertex>', `vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz; vec3 wn=normalize(mat3(modelMatrix)*objectNormal); ${TABLE_CLAMP} wp+=deformW(wp,wn); vec4 mvPosition=viewMatrix*vec4(wp,1.); gl_Position=projectionMatrix*mvPosition;`); };
  m.customProgramCacheKey = () => 'skindepth'; return m;
}
export function tattooTexture() { // 后背“精忠报国”贴纸纹身
  return canvasTex(512, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#1d2a3a'; g.font = 'bold 205px "STXingkai","华文行楷","KaiTi",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('精', 372, 140); g.fillText('忠', 372, 372); g.fillText('报', 140, 140); g.fillText('国', 140, 372); });
}
