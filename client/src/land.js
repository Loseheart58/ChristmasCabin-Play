// 夜空、极光、雪原、镜湖与松林
import * as THREE from '../vendor/three.bundle.js'
import { U, NOISE, NOISE_CELLS, noiseTex, SCAN, SKY_PHOTO, rng, fbm, noise2, smooth, matte } from './core.js'

export const HOUSE = { x0: 19, x1: 28.5, z0: -4.2, z1: 4.2, floor: 0.5, eave: 3.5, ridge: 6.4, porch: 16.7 }
// 北墙两扇窗：x0, y0, x1, y1。月光从这里照进屋
export const WINDOWS = [[20.6, 1.35, 22.4, 2.75], [24.3, 1.35, 26.1, 2.75]]
export const MOON_DIR = new THREE.Vector3(-0.52, 0.5, -0.69).normalize()

export function lakeEdge(a) {
  return 11.7 + 0.95 * Math.sin(a * 3 + 1.1) + 0.6 * Math.sin(a * 5 - 0.6) + 0.3 * Math.sin(a * 9) - 0.9 * Math.exp(-Math.pow(a / 0.5, 2))
}
export function groundHeight(x, z) {
  const r = Math.hypot(x, z), d = r - lakeEdge(Math.atan2(z, x))
  let h = -0.45 + 0.8 * smooth(-2.2, 2.6, d)
  h += smooth(0, 5, d) * (fbm(x * 0.35, z * 0.35, 3) - 0.45) * 0.35
  h += smooth(6, 34, d) * (fbm(x * 0.05 + 9, z * 0.05, 4) * 11 - 1.4)
  // 小屋周围压平
  const hx = Math.max(HOUSE.porch - 1.5 - x, 0, x - HOUSE.x1), hz = Math.max(HOUSE.z0 - z, 0, z - HOUSE.z1)
  const k = 1 - smooth(0.5, 9, Math.hypot(hx, hz))
  if (d <= 0) return h
  h += (0.3 - h) * k
  // 屋墙外堆起的雪，和从湖边踩到门口的小路
  const wx = Math.max(HOUSE.x0 - x, 0, x - HOUSE.x1 - 1.2), wz = Math.max(HOUSE.z0 - 0.2 - z, 0, z - HOUSE.z1 - 0.2), wd = Math.hypot(wx, wz)
  if (Math.abs(z) > 4.3 || x > HOUSE.x1) h += (0.3 + 0.34 * noise2(x * 0.8, z * 0.8)) * Math.exp(-wd * wd / 0.55) * smooth(HOUSE.porch + 0.4, HOUSE.x0 + 0.6, x)
  const pz = z - PATH(x), on = smooth(9, 11, x) * (1 - smooth(16.1, 16.6, x)); if (on > 0) h += on * (-0.1 * Math.exp(-Math.pow(pz / 0.62, 4)) * (0.65 + 0.7 * noise2(x * 3.4, z * 3.4)) + 0.075 * Math.exp(-Math.pow((Math.abs(pz) - 0.95) / 0.3, 2)) * (0.4 + noise2(x * 2.1, z * 2.1 + 5)))
  // 台阶前扫开的一块
  h += (0.2 - h) * smooth(15.7, 16.1, x) * (1 - smooth(1.5, 2, Math.abs(z))) * (x < 17.5 ? 1 : 0)
  return h
}
export const PATH = x => Math.sin((x - 16) * 0.75) * 0.55

const SKY = /* glsl */`
uniform float uTime,uAur;uniform vec3 uMoon;
${NOISE}
${SKY_PHOTO}
float band(vec2 p,float t){
  p.x+=sin(p.y*.55+t*.13)*1.1+sin(p.y*1.7-t*.09)*.35;
  float n=fbm(vec2(p.x*.75,p.y*.16+t*.03));
  float l=1.-abs(n-.47)*7.5;
  float rays=.55+.45*vn(vec2(p.x*7.+p.y*1.2,t*.35));
  return pow(max(l,0.),1.7)*rays;
}
vec3 skyColor(vec3 d){
  float y=max(d.y,0.);
  vec3 c=mix(vec3(.009,.019,.042),vec3(.0014,.003,.0095),pow(y,.42));
  // 云：实拍云层压成月夜的亮度，月亮附近透光
  vec3 ph=photoSky(normalize(vec3(d.x,max(d.y,.004)*.92,d.z)));float cl=dot(ph,vec3(.33));
  float veil=smoothstep(.28,.95,cl);
  c+=ph*vec3(.026,.032,.044)*pow(min(cl,6.),.9);
  // 银河
  vec3 ax=normalize(vec3(.62,.35,-.7));float g=dot(d,ax);
  vec2 q=vec2(atan(d.x,d.z)*2.,d.y*3.);
  float mw=exp(-g*g*16.)*(.35+fbm(q*2.3));
  float dust=smoothstep(.42,.75,fbm(q*3.1+4.));
  c+=mix(vec3(.03,.045,.1),vec3(.075,.05,.085),fbm(q))*mw*(1.-.75*dust)*.6*(1.-veil);
  // 极光：把视线投到一层层的高度上累积
  if(d.y>.02&&uAur>.01){
    vec3 a=vec3(0.);
    for(int i=0;i<AUR;i++){
      float f=float(i)/float(AUR);
      float jitter=h21(d.xz*917.+f)*.6/float(AUR);
      vec2 p=d.xz/(d.y+.16)*(1.+(f+jitter)*.75);
      float b=band(p*1.35+vec2(1.3,.4),uTime);
      vec3 col=mix(vec3(.08,.95,.55),vec3(.12,.45,.95),smoothstep(.1,.5,f));
      col=mix(col,vec3(.62,.2,.85),smoothstep(.5,1.,f));
      a+=col*b*exp(-f*2.1);
    }
    a=mix(vec3(dot(a,vec3(.3,.55,.15))),a,.72);c+=a*(1.-.6*veil)*(.72/float(AUR))*uAur*smoothstep(.02,.26,d.y)*(1.-smoothstep(.72,1.,d.y)*.6);
  }
  return c;
}`

// 天空很费算力又变化缓慢：每隔几帧重画立方体贴图的一个面，屏幕上在前后两轮之间渐变
export function createSky(renderer) {
  const group = new THREE.Group(), SIZE = 512
  const cubes = Array.from({ length: 3 }, () => new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, depthBuffer: false }))
  const uAur = { value: 0.7 }, uT = { value: 0 }, uFace = { value: 0 }
  const bake = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, defines: { AUR: 14 }, uniforms: { uTime: uT, uAur, uFace, uPhoto: { value: SCAN.sky } },
    vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 vP;uniform int uFace;${SKY}void main(){float s=vP.x,t=vP.y;
      vec3 d=uFace==0?vec3(1.,-t,-s):uFace==1?vec3(-1.,-t,s):uFace==2?vec3(s,1.,t):uFace==3?vec3(s,-1.,-t):uFace==4?vec3(s,-t,1.):vec3(-s,-t,-1.);
      gl_FragColor=vec4(skyColor(normalize(d)),1.);}`
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bake), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad)
  const face = (rt, f) => { const old = renderer.getRenderTarget(); uFace.value = f; renderer.setRenderTarget(rt, f); renderer.render(qs, qc); renderer.setRenderTarget(old) }
  // 每个面切成 4×4 小块，一次只算一小块，花费平摊到每一帧。约一秒换完一轮，中间渐变
  const FACES = [0, 1, 2, 4, 5], N0 = 4, TILES = FACES.length * N0 * N0; let slot = 0, last = 0
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uA: { value: cubes[0].texture }, uB: { value: cubes[1].texture }, uK: { value: 0 }, uMoon: { value: MOON_DIR } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vD;uniform samplerCube uA,uB;uniform float uK;uniform vec3 uMoon;${NOISE}void main(){
      vec3 d=normalize(vD),c=mix(textureCube(uA,d).rgb,textureCube(uB,d).rgb,uK);float m=dot(d,uMoon);
      if(m>.8){c+=vec3(.55,.66,.9)*(pow(m,1400.)*.2+pow(m,40.)*.045);
        float disc=smoothstep(.99962,.99972,m);if(disc>0.)c=mix(c,vec3(1.15,1.2,1.28)*(.72+.35*fbm(d.xy*60.)),disc);}
      gl_FragColor=vec4(c,1.);}`
  })
  for (const [i, c] of cubes.entries()) { uT.value = i * 0.1; for (let f = 0; f < 6; f++) face(c, f) }
  function update(t) {
    const due = Math.min(2, Math.floor((t - last) * TILES)); if (due < 1) return
    last = t - last > 0.1 ? t : last + due / TILES
    for (let i = 0; i < due; i++) {
      if (slot === 0) { uT.value = U.time.value; uAur.value = U.aurora.value }
      const T = SIZE / N0, k = slot % (N0 * N0), c = cubes[2]; c.scissorTest = true; c.scissor.set(k % N0 * T, Math.floor(k / N0) * T, T, T)
      face(c, FACES[Math.floor(slot / (N0 * N0))]); c.scissorTest = false
      mat.uniforms.uK.value = ++slot / TILES
      if (slot === TILES) { slot = 0; cubes.push(cubes.shift()); mat.uniforms.uA.value = cubes[0].texture; mat.uniforms.uB.value = cubes[1].texture; mat.uniforms.uK.value = 0 }
    }
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), mat)
  dome.renderOrder = 10 /* 最后画，被挡住的天空不用算 */; dome.frustumCulled = false
  group.add(dome)

  const r = rng(11), N = 3400, pos = new Float32Array(N * 3), dat = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const y = Math.pow(r(), 0.8), a = r() * 6.283, q = Math.sqrt(1 - y * y)
    pos.set([Math.cos(a) * q * 280, y * 280 + 3, Math.sin(a) * q * 280], i * 3)
    dat.set([Math.pow(r(), 7) * 2.6 + 0.75, r() * 100, r()], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('dat', new THREE.BufferAttribute(dat, 3))
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: U.time, uPx: U.pixel, uPhoto: { value: SCAN.sky } },
    vertexShader: `attribute vec3 dat;uniform float uTime,uPx;varying vec3 vC;${SKY_PHOTO}void main(){
      vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;
      float tw=.62+.38*sin(uTime*(.8+dat.z*2.6)+dat.y);
      gl_PointSize=clamp(dat.x*uPx/520.,1.,6.);
      vC=mix(vec3(1.,.82,.62),vec3(.68,.82,1.),dat.z)*tw*(.35+dat.x*.42)*(1.-.92*smoothstep(.25,.7,dot(photoSky(normalize(position)),vec3(.33))));}`,
    fragmentShader: 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*pow(max(1.-d,0.),1.6),1.);}'
  }))
  stars.frustumCulled = false; stars.renderOrder = -9
  group.add(stars)
  return { group, update, follow: c => group.position.set(c.x, 0, c.z) }
}

// 雪：细颗粒法线、随视角闪烁的冰晶、暗部泛蓝。地面和屋顶积雪共用
export const LAMPS = [[15.3, -2.2], [14.2, 2.0], [15.8, 6.6], [14.6, -6.4]] // 小路灯
export function snowMaterial(opts = {}) {
  return matte([0.034, 0.064, 0.122], { color: 0xd3e4f7, ...opts }, function snow(s) {
    s.uniforms.uSnowN = { value: SCAN.snowN }; s.uniforms.uSnowH = { value: SCAN.snowH }; s.uniforms.uN = { value: noiseTex() }; s.uniforms.uTreeC = U.treeColor; s.uniforms.uGlow = U.treeGlow; s.uniforms.uTime = U.time; s.uniforms.uPl = U.player; s.uniforms.uLan = U.lantern
    s.uniforms.uLamp = { value: [...LAMPS, [17.6, 0]].map(p => new THREE.Vector2(...p)) }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW;uniform sampler2D uSnowN,uSnowH;uniform vec3 uTreeC;uniform vec3 uPl,uLan;uniform vec2 uLamp[5];uniform float uGlow,uTime;uniform sampler2D uN;${NOISE}`)
      .replace('#include <normal_fragment_maps>', `
      vec4 nA=texture2D(uN,(vW.xz+vW.y*.6)*.1215),nB=texture2D(uN,mat2(.8,.6,-.6,.8)*vW.xz*.357);
      // 扫描雪面：大块起伏、风吹的小棱和颗粒三种尺度，错开角度避免重复
      {vec2 q=vW.xz+vW.y*.45,q2=mat2(.78,.62,-.62,.78)*q;vec3 s1=texture2D(uSnowN,q*.21).xyz,s2=texture2D(uSnowN,q2*.83).xyz;float hh=texture2D(uSnowH,q*.21).r,h2=.5+(s2.x-s2.y)*.6;       vec2 g=(s1.xy-.5)*vec2(1.25,-1.25)+(s2.xy-.5)*vec2(1.,-1.)+(nA.rg-.5)*.8;normal=normalize(normal+(viewMatrix*vec4(-g.x,0.,-g.y,0.)).xyz*.9);
       // 走近才看得见的雪粒和风吹出来的细纹
       float eye=length(cameraPosition-vW),nr=smoothstep(9.,1.2,eye),md=smoothstep(17.,4.,eye);
       if(md>0.){vec3 s3=texture2D(uSnowN,q*2.9).xyz,s4=texture2D(uSnowN,q2*9.7).xyz;float wv=texture2D(uN,vec2(q.x*.5+q.y*.16,q.y*2.1-q.x*.5)*.24).b-texture2D(uN,vec2(q.x*.5+q.y*.16,q.y*2.1-q.x*.5+.09)*.24).b;
        vec2 f=(s3.xy-.5)*vec2(1.5,-1.5)*md+(s4.xy-.5)*vec2(1.7,-1.7)*nr+vec2(.45,1.)*wv*.5*md;normal=normalize(normal+(viewMatrix*vec4(-f.x,0.,-f.y,0.)).xyz*.8);
        diffuseColor.rgb*=1.+md*(s3.x-s3.y)*.3+nr*(s4.x-s4.y)*.75;}
       float cav=clamp(.5+hh*.62+(h2-.5)*.5,.35,1.25);diffuseColor.rgb*=cav*mix(vec3(.86,.93,1.06),vec3(1.),clamp(cav,0.,1.))*(.9+.16*nB.b);}`)
      .replace('#include <emissivemap_fragment>', `
      {vec2 cell=floor(vW.xz*46.);vec2 r=h22(cell);
       vec3 V=normalize(cameraPosition-vW);
       float facet=fract(r.x*9.+dot(V,vec3(5.3,7.1,4.7))*2.2);
       float dist=length(cameraPosition-vW);
       float sp=smoothstep(.985,1.,facet)*step(.55,r.y)*smoothstep(.5,.1,length(fract(vW.xz*46.)-.5));
       float near=exp(-length(vW.xz)*.075)*uGlow;
       totalEmissiveRadiance+=sp*(vec3(.35,.5,.8)+uTreeC*near*4.)*smoothstep(24.,3.,dist)*1.5;
       totalEmissiveRadiance+=vec3(.005,.013,.03);
       float tone=.6+.5*nB.b;
       for(int i=0;i<5;i++){float d=length(vW.xz-uLamp[i]);totalEmissiveRadiance+=vec3(.62,.27,.08)*exp(-d*d*(i==4?.09:.42))*tone*.72;}
       totalEmissiveRadiance+=uLan*.42*exp(-dot(vW-uPl,vW-uPl)*.38)*tone;}`)
  })
}

export function createGround(snowMat) {
  // 极坐标网格贴着湖岸线走，岸边细、远处粗，水陆交界不会出现锯齿
  const A = 460, R = 104, P = [], I = []
  for (let j = 0; j <= R; j++) {
    const k = j / R, off = k < 0.55 ? -2 + k / 0.55 * 11 : 9 + Math.pow((k - 0.55) / 0.45, 1.8) * 88
    for (let i = 0; i < A; i++) { const a = i / A * Math.PI * 2 - Math.PI, r = lakeEdge(a) + off, x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(x, groundHeight(x, z), z) }
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + (i + 1) % A, c = a + A, d = b + A; I.push(a, b, c, b, d, c) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals()
  if (g.attributes.normal.getY(A * 45) < 0) { I.reverse(); g.setIndex(I); g.computeVertexNormals() }
  const m = new THREE.Mesh(g, snowMat)
  m.receiveShadow = true; m.renderOrder = 8; m.userData.ground = true
  return m
}

// 远山：真实起伏的山脊地形，山谷里有雾，陡处露出岩壁，低处是松林。月光的自投影在载入时算进顶点
const peak = (x, z) => {
  const r = Math.hypot(x, z), u = x * 0.0125 + 3.7, v = z * 0.0125 + 8.1, wx = fbm(u * 1.3 + 4, v * 1.3, 2) * 0.7, wz = fbm(u * 1.3, v * 1.3 + 9, 2) * 0.7
  let s = 0, a = 1, w = 1, f = 1; for (let i = 0; i < 5; i++) { const q = noise2((u + wx) * f + i * 5.3, (v + wz) * f + i * 2.7) * 2 - 1; let n = 1.04 - Math.sqrt(q * q + 0.0016 * (1 + i * 2)); n *= n * w; w = Math.min(1, n * 1.9); s += n * a; a *= 0.44; f *= 2.07 }
  return -7 + smooth(100, 205, r) * (5 + s * 39 + fbm(u * 0.8 + 20, v * 0.8, 2) * 14) - smooth(235, 290, r) * 25
}
export function createMountains() {
  const A = 560, R = 66, P = [], S = [], I = [], M = MOON_DIR, H = new Float32Array(A * (R + 1)), at = (i, j) => { const a = i / A * Math.PI * 2, r = 98 + 187 * Math.pow(j / R, 0.92); return [Math.cos(a) * r, Math.sin(a) * r] }
  for (let j = 0; j <= R; j++) for (let i = 0; i < A; i++) H[j * A + i] = peak(...at(i, j))
  // 风化：单独冒尖的石柱削低，山脊保留
  for (let n = 0; n < 14; n++) for (let j = 1; j < R; j++) for (let i = 0; i < A; i++) { const k = j * A + i, a = H[j * A + (i + 1) % A], b = H[j * A + (i + A - 1) % A], c = H[k - A], d = H[k + A]; H[k] = Math.min(H[k], (Math.max(a, b) + Math.max(c, d)) / 2 + 0.35) }
  for (let j = 0; j <= R; j++) for (let i = 0; i < A; i++) {
    const [x, z] = at(i, j), y = H[j * A + i]; P.push(x, y, z)
    let lit = 1; for (let k = 1; k < 9; k++) { const t = k * k * 1.15, q = y + M.y * t - peak(x + M.x * t, z + M.z * t); lit = Math.min(lit, smooth(-1.5, 2.5, q + 0.8)) } S.push(lit)
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + (i + 1) % A, c = a + A, d = b + A; I.push(a, b, c, b, d, c) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('lit', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); g.computeVertexNormals()
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false, uniforms: { uMoon: { value: MOON_DIR }, uN: { value: noiseTex() }, uSnowN: { value: SCAN.snowN } },
    vertexShader: 'attribute float lit;varying vec3 vP,vN;varying float vL;void main(){vP=position;vN=normal;vL=lit;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vP,vN;varying float vL;uniform vec3 uMoon;uniform sampler2D uN,uSnowN;void main(){
      vec3 n=normalize(vN);if(n.y<0.)n=-n;
      vec2 side=vec2(atan(vP.x,vP.z)*34.,vP.y*.16);vec3 d1=texture2D(uSnowN,side*.32).xyz-.5,d2=texture2D(uSnowN,vP.xz*.045).xyz-.5;float n1=texture2D(uN,vP.xz*.021).b,n2=texture2D(uN,side*.19).b,n3=texture2D(uN,vP.xz*.11).b;
      float steep=1.-n.y,rock=smoothstep(.36,.54,steep+(n2-.5)*.62+(n1-.5)*.3);
      n=normalize(n+vec3(d1.x+d2.x,0.,d1.y+d2.y)*mix(.7,1.9,rock));
      float l=max(dot(n,uMoon),0.)*mix(.12,1.,vL);
      vec3 snow=vec3(.2,.27,.4)*l*1.15+vec3(.02,.034,.066)*(.55+.45*n.y),stone=vec3(.05,.058,.075)*(l*1.3+.22)*(.55+n2);
      vec3 c=mix(snow,stone,rock);
      float wood=smoothstep(17.,4.,vP.y+(n1-.5)*26.)*smoothstep(.36,.56,n3+(n1-.5)*.6)*.88;c=mix(c,vec3(.007,.014,.023)*(1.+l*1.5),wood);
      // 山谷里的雾，越远越淡
      float far=smoothstep(110.,285.,length(vP.xz)),mist=clamp(far*.5+smoothstep(20.,-4.,vP.y)*(.5+.5*n1),0.,.86);
      gl_FragColor=vec4(mix(c,vec3(.019,.033,.064),mist),1.);}`
  }))
  m.renderOrder = 9
  return m
}

// 镜湖：真实平面反射 + 冰裂纹 + 脚下漾开的光纹
export function createLake() {
  const g = new THREE.CircleGeometry(14.6, 96)
  const ripples = Array.from({ length: 10 }, () => new THREE.Vector3(0, 0, -99))
  const lake = new THREE.Reflector(g, {
    textureWidth: 256,
    textureHeight: 256,
    clipBias: 0.002, multisample: 0,
    shader: {
      name: 'MirrorLake',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: `uniform mat4 textureMatrix;varying vec4 vUv;varying vec3 vW;void main(){vUv=textureMatrix*vec4(position,1.);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D tDiffuse;varying vec4 vUv;varying vec3 vW;
      uniform float uTime,uGlow;uniform vec3 uTreeC,uRip[10],uPl,uLan;uniform sampler2D uN;
      float fbm(vec2 p){return texture2D(uN,p/${NOISE_CELLS}.).b;}
      float crack(vec2 p){return texture2D(uN,p/8.).a*.25;}
      void main(){
        vec3 warm=mix(uTreeC,vec3(dot(uTreeC,vec3(.3,.5,.2))),.4);
        vec2 p=vW.xz;float r=length(p);
        vec3 V=normalize(cameraPosition-vW);
        float dist=length(cameraPosition-vW);
        // 从树根一圈圈荡开的细波
        float wave=sin(r*3.6-uTime*1.5+fbm(p*.6)*3.)*exp(-r*.1);
        vec2 dir=p/max(r,.001);
        vec2 dis=dir*wave*.007+(vec2(fbm(p*3.+uTime*.12),fbm(p*3.+9.-uTime*.1))-.45)*.012;
        float ring=0.;
        for(int i=0;i<10;i++){float t=uTime-uRip[i].z;if(t<0.||t>2.6)continue;
          vec2 q=p-uRip[i].xy;float d=length(q);float w=exp(-pow((d-t*1.15)*7.,2.))*exp(-t*1.5);ring+=w;dis+=q/max(d,.01)*w*.02;}
        vec2 uv=vUv.xy/vUv.w+dis;
        // 冰面越远越散，纵向拉长；被风打磨过的地方更糙
        float rough=fbm(p*.9+3.);vec3 c=vec3(0.);float s=0.;float blur=.004+.012*rough*rough,side=blur*.4*(fbm(p*9.)+.3);
        for(int i=0;i<5;i++){float f=(float(i)-2.)/2.;float w=1.-abs(f)*.6;
          c+=min(texture2D(tDiffuse,uv+vec2(f*side,f*blur*2.6)).rgb,vec3(5.))*w;s+=w;}
        c/=s;
        float fr=.06+.94*pow(1.-max(V.y,0.),4.);
        // 冰层里的裂隙：同一张裂纹按不同深度错开，走动时有视差
        vec2 par=V.xz/max(V.y,.22);
        float fade=smoothstep(24.,3.,dist),wob=fbm(p*1.9)*.55,cr=0.,mist=0.;
        float fq=fbm(p*.9);
        for(int i=0;i<2;i++){float k=float(i),dp=.05+k*.24;vec2 q=p-par*dp;float e=crack(q*(.42+k*.23)+wob*.35+k*3.7);float wd=.0035+.006*fq;
          cr+=smoothstep(wd,0.,e)*(.75-.2*k);mist+=smoothstep(.09+.05*k,0.,e)*fbm(q*3.5+k)*(.34-.08*k);}
        float bub=smoothstep(.735,.8,fbm((p-par*.22)*6.5))*.4;
        vec3 lit=vec3(.03,.045,.075)+uTreeC*uGlow*.5/(1.+r*r*.028)+uLan*.45*exp(-length(p-uPl.xz)*1.3);
        vec3 base=vec3(.0025,.0065,.0125)+vec3(.004,.011,.017)*fbm(p*.33);
        base+=(cr*.75+mist*.5+bub*.4)*lit*fade;
        base+=lit*.05*(1.-fr);
        vec3 col=base+c*(fr*.95+.05);
        // 风吹出的薄霜和残雪，边缘被细颗粒打碎
        float grain=fbm(p*8.3),g2=fbm(p*23.);
        float sn=smoothstep(.62,.95,fbm(p*.36+2.)+smoothstep(10.8,16.5,r)*.5+(grain-.5)*.34+(g2-.5)*.16);
        float dust=smoothstep(.45,.8,fbm(p*1.1+7.)+(g2-.5)*.5)*.07;
        vec3 snow=(vec3(.045,.066,.115)+warm*uGlow*.75/(1.+r*r*.035)+uLan*.55*exp(-length(p-uPl.xz)*1.1))*(.72+.5*grain);
        col=mix(col,snow,clamp(sn*.86+dust,0.,1.));
        col+=ring*mix(vec3(.2,.36,.5),uTreeC,.5)*.4;
        col=mix(col,vec3(.012,.024,.05),1.-exp(-dist*dist*.00012));
        gl_FragColor=vec4(col,1.);}`
    }
  })
  Object.assign(lake.material.uniforms, { uN: { value: noiseTex() }, uTime: U.time, uGlow: U.treeGlow, uTreeC: U.treeColor, uRip: { value: ripples }, uPl: U.player, uLan: U.lantern })
  lake.rotation.x = -Math.PI / 2; lake.renderOrder = 7
  let ri = 0
  lake.addRipple = (x, z) => { ripples[ri].set(x, z, U.time.value); ri = (ri + 1) % ripples.length }
  lake.setSize = (w, h, k) => lake.getRenderTarget().setSize(Math.round(w * k), Math.round(h * k))
  return lake
}

// 松林：每根枝条是一张带积雪的细针叶贴图
export function createForest(count, blocked) {
  const r = rng(77), H = 9
  // 近处的树用细枝，三十多米外换成又少又大的枝片，轮廓几乎一样
  const crown = (quads, wide, seg) => {
  const geos = []
  for (let i = 0; i < quads; i++) {
    const t = 1 - Math.pow(1 - i / quads, 1.3), y = H * (0.1 + 0.87 * t), L = (1 - Math.pow(t, 1.25)) * 2.2 * (0.62 + r() * 0.62) + 0.5, a = i * 2.399 + r() * 0.5
    const q = new THREE.PlaneGeometry(L * 0.8 * wide, L * (wide > 1 ? 1.12 : 1), 1, seg)
    q.translate(0, L / 2, 0)
    { const p = q.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getY(k) / L; p.setZ(k, (u * u * 0.2 + Math.abs(p.getX(k)) * 0.22) * L * (1 - t * 0.6)) } } // 枝条被雪压弯，两侧下垂
    q.rotateX(Math.PI / 2 + 0.34 + r() * 0.3 - t * 0.7)
    q.rotateZ((r() - 0.5) * 0.3)
    q.rotateY(a); q.translate(0, y, 0)
    // 法线朝外，整棵树受光更柔和
    const p = q.attributes.position, n = q.attributes.normal
    for (let k = 0; k < p.count; k++) {
      const v = new THREE.Vector3(p.getX(k), 0.9 + (p.getY(k) - y) * 0.4, p.getZ(k)).normalize()
      n.setXYZ(k, v.x, v.y, v.z)
    }
    geos.push(q)
  }
  return THREE.mergeGeometries(geos)
  }
  const leaf = crown(168, 1.12, 2), leafFar = crown(64, 1.65, 1)
  const needles = SCAN.fir, leafMat = new THREE.MeshLambertMaterial({ map: needles, alphaTest: 0.24, side: THREE.DoubleSide, emissive: 0x223250, emissiveMap: needles, emissiveIntensity: 0.32 }) // 层层叠叠的枝叶用最省的光照
  // 贴近镜头的枝叶逐渐隐去，不会糊住画面
  leafMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nfloat nd=length(vViewPosition);if(nd<2.6&&nd<.7+1.9*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))))discard;') }
  const trunk = new THREE.CylinderGeometry(0.008, 0.19, H * 0.97, 9).translate(0, H * 0.485, 0); { const u = trunk.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i), u.getY(i) * 6) }
  const A = new THREE.InstancedMesh(leaf, leafMat, count), F = new THREE.InstancedMesh(leafFar, leafMat, count), B = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x8a8078, roughness: 1, map: SCAN.bark, normalMap: SCAN.barkN }), count)
  const o = new THREE.Object3D(), c = new THREE.Color(), solids = [], order = []
  let n = 0, guard = 0
  while (n < count && guard++ < 9000) {
    const a = r() * 6.283, d = 16.2 + Math.pow(r(), 1.3) * 62, x = Math.cos(a) * d, z = Math.sin(a) * d
    if (blocked(x, z) || solids.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < 5.5)) continue
    const s = 0.62 + r() * 0.85 + smooth(30, 80, d) * 0.6
    o.position.set(x, groundHeight(x, z) - 0.15, z); o.rotation.set((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06); o.scale.set(s, s * (0.9 + r() * 0.35), s)
    o.updateMatrix(); A.setMatrixAt(n, o.matrix); B.setMatrixAt(n, o.matrix)
    const v = 0.55 + r() * 0.4; A.setColorAt(n, c.setRGB(v, v, v))
    solids.push({ x, z, r: 0.95 * s }); order.push([d, n]); n++
  }
  A.castShadow = F.castShadow = true
  const g = new THREE.Group(); g.add(A, F, B); for (const m of [A, F, B]) { m.frustumCulled = false; m.renderOrder = 2 }
  F.setColorAt(0, c)
  order.sort((p, q) => p[0] - q[0])
  const ma = A.instanceMatrix.array.slice(), ca = A.instanceColor.array.slice(), at = order.map(([, i]) => [ma[i * 16 + 12], ma[i * 16 + 14], i])
  let limit = n
  // 每帧只提交镜头前方的树；倒影和主画面左右范围相同，可以共用。all 用于烘焙月影
  function cull(camera, all = false) {
    const e = camera.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz), wide = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.max(camera.aspect, 1)) + 0.12, cos = Math.cos(wide), sin = Math.sin(wide), full = all || fl < 0.75
    let na = 0, nf = 0, nb = 0
    for (let k = 0; k < limit; k++) {
      const [x, z, i] = at[k], dx = x - e[12], dz = z - e[14]
      if (!full) { const f = (dx * fx + dz * fz) / fl, s = Math.abs(dx * fz - dz * fx) / fl; if (f * sin - s * cos < -4.5) continue }
      const m = ma.subarray(i * 16, i * 16 + 16), far = dx * dx + dz * dz > 1100 && !all, q = far ? F : A, j = far ? nf++ : na++
      q.instanceMatrix.array.set(m, j * 16); q.instanceColor.array.set(ca.subarray(i * 3, i * 3 + 3), j * 3); B.instanceMatrix.array.set(m, nb++ * 16)
    }
    A.count = na; F.count = nf; B.count = nb
    for (const m of [A, F, B]) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true } }
  }
  return { cull, setCount(k) { limit = Math.round(n * k) }, group: g, solids: solids.filter(s => Math.hypot(s.x, s.z) < 46) }
}
