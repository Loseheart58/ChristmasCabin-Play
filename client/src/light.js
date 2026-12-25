// 烘焙光照：离线算好的光场（tools/light/bake.cjs 生成），记录小屋内外每一处从各个方向来的反射光。
// 炉火、室内灯、夜空、室外灯分组存放，运行时可以分别调亮度，墙角和家具底下的暗部也在里面
import * as THREE from '../vendor/three.bundle.js'

const col = (r, g, b) => ({ value: new THREE.Color(r, g, b) })
export const LIT = {
  uBk0: { value: null }, uBk1: { value: null }, uBk2: { value: null }, uBkOn: { value: 0 },
  uBkFire: col(1, 0.42, 0.14), uBkLamp: col(2, 1.2, 0.58), uBkSky: col(0.09, 0.15, 0.3), uBkOut: col(1.18, 0.67, 0.32)
}
let info = null

export async function loadLight(name = 'models/cabin_light.bin') {
  const r = await fetch(new URL('../' + name, import.meta.url).href); if (!r.ok) throw new Error('光场没有载入')
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(buf).getUint32(0, true)
  info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))
  const [w, h, d] = info.size, len = w * h * d * 4
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Data3DTexture(new Uint8Array(buf, 4 + n + i * len, len), w, h, d); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true
    LIT['uBk' + i].value = t
  }
  LIT.uBkOn.value = 1
}

const f = v => Number(v).toFixed(5), v3 = a => `vec3(${a.map(f).join()})`
function glsl() {
  const [A, B] = info.vols, [w, h, d] = info.size
  // 每组光：a 是平均亮度的平方根，rgb 是主方向
  return /* glsl */`
uniform highp sampler3D uBk0,uBk1,uBk2;uniform vec3 uBkFire,uBkLamp,uBkSky,uBkOut;uniform float uBkOn;
float bkS(highp sampler3D t,vec3 c,vec3 n,float m){vec4 s=texture(t,c);float a=s.a*s.a*m;vec3 d=(s.rgb*2.-1.)*a;return max(a+2.*dot(d,n),a*.12);}
float bkIn(vec3 p){return step(${f(info.room[0])},p.x)*step(p.x,${f(info.room[1])})*step(abs(p.z),${f(info.room[2])})*step(${f(info.room[3])},p.y);}
// 返回朝 n 方向的表面收到的反射光（已除以 π），w 为光场在此处的权重
vec3 bakeAt(vec3 p,vec3 n,vec3 g,out float w){
  vec3 q=p+g*.1;float r=bkIn(q);w=uBkOn;
  if(r>.5){vec3 c=(q-${v3(A.lo)})/${v3(A.cell)};c=clamp(c,vec3(.5),${v3(A.n.map(k => k - 0.5))});c.z+=${f(A.z)};c/=${v3([w, h, d])};
    return uBkFire*bkS(uBk0,c,n,${f(info.max[0])})+uBkLamp*bkS(uBk1,c,n,${f(info.max[1])})+uBkSky*bkS(uBk2,c,n,${f(info.max[2])});}
  q=p+g*.16;vec3 c=(q-${v3(B.lo)})/${v3(B.cell)},e=min(c,${v3(B.n)}-c);w*=smoothstep(.5,6.,min(e.x,e.z))*smoothstep(-2.,2.,${f(B.n[1])}-c.y);
  c=clamp(c,vec3(.5),${v3(B.n.map(k => k - 0.5))});c.z+=${f(B.z)};c/=${v3([w, h, d])};
  return uBkOut*bkS(uBk0,c,n,${f(info.max[3])})+uBkSky*bkS(uBk2,c,n,${f(info.max[4])});
}`
}
// 让一种材质使用光场。amb：离开光场范围后的环境光；gain：反光强弱
export function useBake(m) {
  if (m.userData.baked || !info || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) return m
  m.userData.baked = true
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), lam = !!m.isMeshLambertMaterial
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); Object.assign(s.uniforms, LIT)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + glsl())
      .replace('#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
      {mat3 bkR=transpose(mat3(viewMatrix));vec3 bkP=cameraPosition-bkR*vViewPosition,bkN=normalize(bkR*geometryNormal),bkG=normalize(cross(dFdx(bkP),dFdy(bkP)));float bkW;
      if(dot(bkG,bkR*vViewPosition)<0.)bkG=-bkG;
      vec3 bk=bakeAt(bkP,bkN,bkG,bkW);
      ${lam ? 'irradiance=mix(irradiance,bk*PI,bkW);' : `irradiance=mix(irradiance,bk*PI,bkW);
      #if defined(USE_ENVMAP)&&defined(RE_IndirectSpecular)
      float bkL=dot(bk,vec3(.3,.5,.2));radiance*=mix(1.,clamp(bkL*7.,.04,2.2),bkW);
      #ifdef USE_CLEARCOAT
      clearcoatRadiance*=mix(1.,clamp(bkL*7.,.04,2.2),bkW);
      #endif
      #endif
      `}}`)
    if (lam) s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance+=diffuseColor.rgb*uAmb;', 'vec3 ambOut=uAmb*3.14159;').replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n' + (s.uniforms.uAmb ? 'irradiance=ambOut;' : ''))
  }
  m.customProgramCacheKey = () => key() + '|bake'
  return m
}
export function bakeAll(root) { root.traverse(o => { if (o.material) for (const m of [].concat(o.material)) useBake(m) }) }
