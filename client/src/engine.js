// 渲染器、后期与环境光照
import * as THREE from '../vendor/three.bundle.js'
import { U, LEVELS, noiseTex, SCAN, SKY_PHOTO } from './core.js'
import { HOUSE as HO, WINDOWS } from './land.js'

// 照不到的灯直接跳过：超出范围、背光或已熄灭的灯不再参与逐像素计算
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', 'if ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0. ) RE_Direct( directLight,')

export function createEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
  renderer.toneMapping = THREE.NoToneMapping // 色调映射放在最后一个 pass 里做
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x050a14, 0.009)
  const camera = new THREE.PerspectiveCamera(50, 1, 0.08, 700)
  camera.layers.enable(1) // 1 层：不进湖面倒影的东西

  let q = LEVELS[2], dpr = 1, out = 1, W = 1, H = 1, scale = 1
  // 每像素 32 位的高动态范围格式，占用的显存带宽是半浮点的一半，核显受益最大
  const packed = renderer.getContext().getExtension('EXT_color_buffer_float') ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType }
  const target = (depthBuffer = false) => new THREE.WebGLRenderTarget(4, 4, { ...packed, depthBuffer })
  const rt = target(true), vol = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), quadScene = new THREE.Scene(); quadScene.add(quad); quad.frustumCulled = false
  rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)
  const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
  const pass = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, ...o })
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(quadScene, quadCam) }

  // 时间累积：每帧把画面挪动不到一个像素再画，按镜头和人物的运动把历史帧对齐后叠加。
  // 低分辨率渲染几帧就能攒出高于屏幕像素的细节，同时去掉锯齿，不再需要多重采样
  const movers = Array.from({ length: 4 }, () => ({ p: new THREE.Vector4(0, -99, 0, 0), d: new THREE.Vector3() }))
  const hist = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })), vp = new THREE.Matrix4(), vpInv = new THREE.Matrix4(), vpOld = new THREE.Matrix4(), eye = new THREE.Vector3(0, -999, 0), jit = new THREE.Vector2(), hs = new THREE.Vector2(), cs = new THREE.Vector2()
  let hi = 0, tick = 0, fresh = true
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }
  const resolve = pass({ tCur: { value: null }, tAo: { value: null }, uAo: { value: 1 }, tDepth: { value: rt.depthTexture }, tHist: { value: null }, uInv: { value: vpInv }, uOld: { value: vpOld }, uJit: { value: jit }, uCs: { value: cs }, uHs: { value: hs }, uFresh: { value: 1 }, uWho: { value: movers.map(m => m.p) }, uMove: { value: movers.map(m => m.d) } }, /* glsl */`
    uniform sampler2D tCur,tHist,tAo;uniform float uAo;uniform highp sampler2D tDepth;uniform mat4 uInv,uOld;uniform vec2 uJit,uCs,uHs;uniform float uFresh;uniform vec4 uWho[4];uniform vec3 uMove[4];varying vec2 vUv;
    vec3 Y(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
    vec3 R(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
    vec3 H(vec2 uv){vec2 p=uv*uHs,c=floor(p-.5)+.5,f=p-c,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),d=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),m=b+d;
      vec2 l=(c-1.)/uHs,h=(c+2.)/uHs,k=(c+d/m)/uHs;float w0=m.x*a.y,w1=a.x*m.y,w2=m.x*m.y,w3=e.x*m.y,w4=m.x*e.y;
      return max((texture2D(tHist,vec2(k.x,l.y)).rgb*w0+texture2D(tHist,vec2(l.x,k.y)).rgb*w1+texture2D(tHist,k).rgb*w2+texture2D(tHist,vec2(h.x,k.y)).rgb*w3+texture2D(tHist,vec2(k.x,h.y)).rgb*w4)/(w0+w1+w2+w3+w4),0.);}
    void main(){
      vec2 sp=(vUv+uJit)*uCs;ivec2 ct=ivec2(floor(sp)),mx=ivec2(uCs)-1;vec3 sum=vec3(0.),m1=vec3(0.),m2=vec3(0.);float ws=0.,best=0.,z=1.;ivec2 zo=ivec2(0);
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 q=clamp(ct+ivec2(x,y),ivec2(0),mx);vec3 c=max(texelFetch(tCur,q,0).rgb,0.);c=Y(c/(1.+c));vec2 d=vec2(q)+.5-sp;float w=exp(-2.4*dot(d,d));sum+=c*w;ws+=w;best=max(best,w);m1+=c;m2+=c*c;
        if((x+y&1)==0){float k=texelFetch(tDepth,q,0).r;if(k<z){z=k;zo=ivec2(x,y);}}}
      vec3 cur=sum/ws;m1/=9.;if(uAo>.5){vec2 ae=1./vec2(textureSize(tAo,0)),au=vUv+uJit;float o=mix((texture2D(tAo,au+ae*vec2(.9,.4)).r+texture2D(tAo,au+ae*vec2(-.4,.9)).r+texture2D(tAo,au+ae*vec2(-.9,-.4)).r+texture2D(tAo,au+ae*vec2(.4,-.9)).r)*.25,1.,smoothstep(.3,.75,cur.x));cur*=o;m1*=o;}vec3 sd=sqrt(max(m2/9.-m1*m1,0.));
      vec2 at=vUv+vec2(zo)/uCs;vec4 w=uInv*vec4(at*2.-1.,z*2.-1.,1.);w.xyz/=w.w;w.w=1.;
      for(int i=0;i<4;i++)if(uWho[i].w>.5){vec3 d=w.xyz-uWho[i].xyz;if(dot(d.xz,d.xz)<.5&&d.y>-.05&&d.y<2.1&&z<1.){w.xyz-=uMove[i];break;}}
      vec4 o=uOld*w;vec2 back=vUv+(o.xy/o.w*.5+.5-at);
      float off=step(.5,uFresh)+step(back.x,0.)+step(1.,back.x)+step(back.y,0.)+step(1.,back.y)+step(o.w,0.);
      vec3 h=Y(H(back)),e=sd*1.15+.002;h=clamp(h,min(m1-e,cur),max(m1+e,cur));
      float v=length((back-vUv)*uHs),a=mix(.035,.13,best)+.1*smoothstep(1.,24.,v);if(off>.5)a=1.;
      gl_FragColor=vec4(max(R(mix(h,cur,a)),0.),1.);}`)

  // 环境遮蔽：半分辨率，只看深度，每帧换一组取样方向，由时间累积抹匀。物体贴着地面、夹在角落里的地方会自然变暗
  const aoRt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, format: THREE.RedFormat }), aoT = { value: 0 }
  const ao = pass({ tDepth: { value: rt.depthTexture }, uInvP: { value: camera.projectionMatrixInverse }, uP: { value: camera.projectionMatrix }, uT: aoT, uN: { value: 6 } }, /* glsl */`
    uniform highp sampler2D tDepth;uniform mat4 uInvP,uP;uniform float uT,uN;varying vec2 vUv;
    vec3 at(vec2 u){vec4 v=uInvP*vec4(u*2.-1.,texture2D(tDepth,u).r*2.-1.,1.);return v.xyz/v.w;}
    void main(){vec2 sz=vec2(textureSize(tDepth,0)),e=1./sz,u0=(floor(gl_FragCoord.xy)*2.+.5)*e;vec3 p=at(u0);if(p.z<-45.){gl_FragColor=vec4(1.);return;}
      vec3 r=at(u0+vec2(e.x,0.)),l=at(u0-vec2(e.x,0.)),t=at(u0+vec2(0.,e.y)),b=at(u0-vec2(0.,e.y));
      vec3 n=normalize(cross(abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,abs(t.z-p.z)<abs(b.z-p.z)?t-p:p-b));
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uT*.618034),R=min(.55,.12-p.z*.12),s=0.;vec2 k=vec2(uP[0][0],uP[1][1])*.5*R/-p.z;
      for(float i=0.;i<uN;i++){float a=(i+j)*2.39996+j*6.2832,q=(i+j)/uN;vec3 d=at(u0+vec2(cos(a),sin(a))*k*q)-p;float m=dot(d,d);s+=max(dot(d,n)-.012+p.z*.0012,0.)/(m+.004)*smoothstep(R*R*1.7,0.,m)*R;}
      gl_FragColor=vec4(clamp(1.-s*1.5/uN,0.,1.));}`)

  // 泛光：逐级缩小再逐级叠回，只在四分之一以下的分辨率上计算
  const chain = Array.from({ length: 5 }, () => target()), src = { value: null }, px = { value: new THREE.Vector2() }
  const down = pass({ t: src, px, first: { value: 0 } }, `uniform sampler2D t;uniform vec2 px;uniform float first;varying vec2 vUv;
    vec3 s(vec2 o){vec3 c=texture2D(t,vUv+o*px).rgb;if(first>.5){c=min(c/max(1.-c,.002),vec3(24.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.7,2.6,l);}return c;}
    void main(){vec3 c=s(vec2(0.))*4.+s(vec2(-1.))+s(vec2(1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.));gl_FragColor=vec4(c/8.,1.);}`)
  const upm = pass({ t: src, px }, `uniform sampler2D t;uniform vec2 px;varying vec2 vUv;vec3 s(float x,float y){return texture2D(t,vUv+vec2(x,y)*px).rgb;}
    void main(){vec3 c=s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.)+2.*(s(-1.,1.)+s(1.,1.)+s(1.,-1.)+s(-1.,-1.));gl_FragColor=vec4(c/12.*.62,1.);}`, { blending: THREE.AdditiveBlending, transparent: true })

  // 空气感：四分之一边长计算灯光在雾里的散射（解析积分，不用逐步采样）和贴地流动的薄雾，再叠到画面上
  const NL = 9, lights = Array.from({ length: NL }, () => ({ p: new THREE.Vector4(0, -99, 0, 1), c: new THREE.Vector3() }))
  const air = pass({ tDepth: { value: rt.depthTexture }, uInvP: { value: camera.projectionMatrixInverse }, uCamW: { value: camera.matrixWorld }, uL: { value: lights.map(l => l.p) }, uC: { value: lights.map(l => l.c) }, uTime: U.time, uInside: U.inside, uTree: U.treeColor, uGlow: U.treeGlow, uWin: { value: WINDOWS.map(w => new THREE.Vector4(...w)) }, uN: { value: noiseTex() }, uSteps: { value: 8 }, uMoon: { value: new THREE.Vector3(-0.52, 0.5, -0.69).normalize() } }, /* glsl */`
    uniform highp sampler2D tDepth;uniform mat4 uInvP,uCamW;uniform vec4 uL[${NL}];uniform vec3 uC[${NL}],uTree,uMoon;uniform float uTime,uInside,uGlow,uSteps;uniform vec4 uWin[2];uniform sampler2D uN;varying vec2 vUv;
    // 月光穿过北窗：沿月光方向退回到窗户所在的墙面，落在窗格里的才亮
    float shaft(vec3 p){float t=(p.z-(${HO.z0.toFixed(2)}))/-uMoon.z;if(t<0.)return 0.;vec2 q=p.xy+uMoon.xy*t;float s=0.;
      for(int i=0;i<2;i++){vec4 w=uWin[i];vec2 c=(q-w.xy)/(w.zw-w.xy),e=smoothstep(vec2(0.),vec2(.05),c)*smoothstep(vec2(1.),vec2(.95),c);float b=smoothstep(.0,.03,abs(c.x-.333)-.012)*smoothstep(.0,.03,abs(c.x-.667)-.012)*smoothstep(.0,.04,abs(c.y-.5)-.015);s+=e.x*e.y*b;}return s;}
    void main(){
      float z=texture2D(tDepth,vUv).r;vec4 v=uInvP*vec4(vUv*2.-1.,z*2.-1.,1.);v.xyz/=v.w;float t=min(length(v.xyz),90.);
      vec3 o=uCamW[3].xyz,d=normalize(mat3(uCamW)*v.xyz),c=vec3(0.);
      for(int i=0;i<${NL};i++){vec3 q=uL[i].xyz-o;float b=dot(q,d),h=sqrt(max(dot(q,q)-b*b,0.)+uL[i].w*uL[i].w);c+=uC[i]*(atan((t-b)/h)+atan(b/h))/h;}
      c=mix(vec3(dot(c,vec3(.3,.5,.2))),c,.62);
      if(uInside>.01&&uSteps>.5){
        float n=uSteps*1.5,far=min(t,10.),j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+uTime*7.3),m=0.;
        for(float i=0.;i<n;i++){vec3 p=o+d*far*(i+j)/n;if(p.x>${HO.x0.toFixed(1)}&&abs(p.z)<${HO.z1.toFixed(1)})m+=shaft(p)*(.6+.8*texture2D(uN,p.xy*.11+vec2(uTime*.006,p.z*.09)).b);}
        c+=vec3(.2,.34,.62)*m*far/n*.085*uInside;}
      float a=1.;
      if(uInside<.99&&uSteps>.5){
        // 贴地薄雾：沿视线走几步，浓度随高度迅速变淡，被树灯和月光照亮
        float far=min(t,34.),n=uSteps,j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));vec3 m=vec3(0.);
        float ph=pow(max(dot(d,uMoon),0.),6.);
        for(float i=0.;i<n;i++){float s=(i+j)/n;s*=s;vec3 p=o+d*far*s;float ds=far*(2.*sqrt(s)/n+1./(n*n));
          float w=texture2D(uN,p.xz*.018+vec2(uTime*.0045,p.y*.03)).b*texture2D(uN,p.xz*.047-vec2(uTime*.009,uTime*.003)).b*4.;
          float e=smoothstep(.55,1.5,w)*exp(-max(p.y,0.)*1.25)*.04*smoothstep(.4,3.,far*s)*(1.-smoothstep(16.2,17.2,p.x)*step(p.x,29.)*step(abs(p.z),4.8));
          float k=exp(-e*ds);float rr=dot(p.xz,p.xz);
          m+=a*(1.-k)*(vec3(.05,.085,.16)*(1.+ph*2.)+mix(uTree,vec3(.62),.35)*uGlow*1.35/(1.+rr*.022));a*=k;}
        a=mix(a,1.,uInside);c+=m*(1.-uInside);
      }
      gl_FragColor=vec4(c,1.);}`.replace('gl_FragColor=vec4(c,1.);', 'gl_FragColor=vec4(c,a);'))

  const grade = pass({ uAir: { value: 1 }, uVp: { value: new THREE.Vector2() }, tVol: { value: vol.texture }, tDiffuse: { value: null }, tBloom: { value: null }, px, uTime: U.time, uExp: { value: 1.5 }, uFade: { value: 0 }, uInside: U.inside, uAspect: { value: 1 }, uSharp: { value: 0.3 }, uBloom: { value: 0.3 } }, /* glsl */`
    uniform sampler2D tDiffuse,tBloom,tVol;uniform vec2 px;uniform float uAir;uniform vec2 uVp;uniform float uTime,uExp,uFade,uInside,uAspect,uSharp,uBloom;varying vec2 vUv;
    // AgX 色调映射：亮部自然褪色，不会像动画片那样越亮越艳
    vec3 agx(vec3 v){
      v=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956)*v;
      v=mat3(.856627,.137319,.111898,.095121,.761242,.076799,.048252,.101439,.811302)*v;
      v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);vec3 x=v*v,y=x*x;
      v=15.5*y*x-40.14*y*v+31.96*y-6.868*x*v+.4298*x+.1191*v-.00232;
      float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.62));l=pow(max(l,0.),1.62);v=l+(v-l)*1.12;
      v=mat3(1.127101,-.14133,-.14133,-.110607,1.157824,-.110607,-.016494,-.016494,1.251936)*v;v=pow(max(v,0.),vec3(2.2));
      return clamp(mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187)*v,0.,1.);}
    vec3 s(vec2 o){return texture2D(tDiffuse,vUv+o*px).rgb;}
    void main(){
      vec2 q=vUv-.5;float r2=dot(q*vec2(min(uAspect,1.6)/1.6+.2,1.),q*vec2(min(uAspect,1.6)/1.6+.2,1.));
      // 锐化：只在邻近像素的明暗范围内加强，不出白边
      vec3 c=s(vec2(0.)),n=s(vec2(0.,1.)),e=s(vec2(1.,0.)),w=s(vec2(-1.,0.)),d=s(vec2(0.,-1.));
      vec3 lo=min(c,min(min(n,d),min(e,w))),hi=max(c,max(max(n,d),max(e,w)));
      c=clamp(c+(c*4.-n-e-w-d)*uSharp,lo,hi);c=c/max(1.-c,.002);
      // 雾：取周围四点抹平抖动
      if(uAir>.5){vec2 vp=uVp;vec4 f=(texture2D(tVol,vUv+vp)+texture2D(tVol,vUv-vp)+texture2D(tVol,vUv+vec2(vp.x,-vp.y))+texture2D(tVol,vUv+vec2(-vp.x,vp.y)))*.25;
      c=c*f.a+f.rgb;}
      vec3 bl=texture2D(tBloom,vUv).rgb;c=mix(c,bl*vec3(1.08,.96,.88)*2.2,.07)+bl*uBloom*vec3(1.05,.97,.9);
      c*=uExp*mix(1.,smoothstep(.72,.06,r2),.5);
      c=agx(c);
      float l=dot(c,vec3(.2126,.7152,.0722));
      c=mix(c,c*vec3(.92,.99,1.1),(1.-smoothstep(0.,.3,l))*(1.-uInside));
      c=pow(max(c,0.),vec3(1./2.2));
      c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.008;
      gl_FragColor=vec4(c*(1.-uFade),1.);}`)

  function resize() {
    W = innerWidth; H = innerHeight
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(q.px * 1e6 / (W * H))) * scale
    camera.aspect = W / H
    camera.fov = W < H ? 62 : 50
    camera.updateProjectionMatrix()
    out = Math.max(dpr, Math.min(devicePixelRatio || 1, 2, Math.sqrt(q.out * 1e6 / (W * H))))
    renderer.setPixelRatio(out); renderer.setSize(W, H, false)
    const w = Math.max(2, Math.floor(W * dpr)), h = Math.max(2, Math.floor(H * dpr))
    rt.setSize(w, h); cs.set(w, h); hs.set(Math.floor(W * out), Math.floor(H * out)); for (const t of hist) t.setSize(hs.x, hs.y); aoRt.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); fresh = true; grade.uniforms.uVp.value.set(3 / w, 3 / h); vol.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); air.uniforms.uSteps.value = q.mist; grade.uniforms.uAir.value = q.mist ? 1 : 0; chain.forEach((c, i) => c.setSize(Math.max(2, w >> i + 2), Math.max(2, h >> i + 2)))
    grade.uniforms.uAspect.value = W / H; grade.uniforms.uSharp.value = 0.3
    U.pixel.value = H * dpr / (2 * Math.tan(camera.fov * Math.PI / 360))
    api.onResize?.(w, h)
  }
  // 显卡每帧实际耗时。浏览器支持计时查询时才有，不支持就保持 0
  const gl = renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), pending = []
  let query = null, gpuMs = 0
  function begin() {
    if (!timer) return
    while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) { const p = pending.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6; gpuMs += (ms - gpuMs) * (gpuMs ? 0.06 : 1) } gl.deleteQuery(p) }
    if (pending.length < 4) { query = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, query) }
  }
  function end() { if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); pending.push(query); query = null } }
  const api = {
    lights, movers, begin, end, get gpuMs() { return gpuMs }, get outSize() { return [Math.floor(W * out), Math.floor(H * out)] },
    renderer, scene, camera, rt, resize, onResize: null,
    get dpr() { return dpr }, get level() { return q }, get size() { return [rt.width, rt.height] },
    setLevel(i, s = 1) { q = LEVELS[i]; scale = s; gpuMs = 0; resize() },
    render() {
      tick++; const P = camera.projectionMatrix.elements, k = tick % 16 + 1, jx = (halton(k, 2) - 0.5) / rt.width, jy = (halton(k, 3) - 0.5) / rt.height
      camera.updateMatrixWorld(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); vpInv.copy(vp).invert()
      if (eye.distanceTo(camera.position) > 2.5) fresh = true; eye.copy(camera.position)
      const p8 = P[8], p9 = P[9]; P[8] -= jx * 2; P[9] -= jy * 2; jit.set(jx, jy)
      renderer.setRenderTarget(rt); renderer.render(scene, camera); P[8] = p8; P[9] = p9
      if (q.ao) { aoT.value = tick % 64; ao.uniforms.uN.value = q.ao; draw(ao, aoRt) } resolve.uniforms.tAo.value = aoRt.texture; resolve.uniforms.uAo.value = q.ao ? 1 : 0; resolve.uniforms.tCur.value = rt.texture; resolve.uniforms.tHist.value = hist[hi].texture; resolve.uniforms.uFresh.value = fresh ? 1 : 0; if (fresh) vpOld.copy(vp); hi ^= 1; draw(resolve, hist[hi]); vpOld.copy(vp); fresh = false
      let from = hist[hi]
      for (let i = 0; i < q.bloom; i++) { src.value = from.texture; px.value.set(1 / from.width, 1 / from.height); down.uniforms.first.value = i ? 0 : 1; draw(down, chain[i]); from = chain[i] }
      const auto = renderer.autoClear; renderer.autoClear = false
      for (let i = q.bloom - 1; i > 0; i--) { src.value = chain[i].texture; px.value.set(1 / chain[i].width, 1 / chain[i].height); draw(upm, chain[i - 1]) }
      renderer.autoClear = auto
      if (q.mist) draw(air, vol)
      grade.uniforms.tDiffuse.value = hist[hi].texture; grade.uniforms.tBloom.value = chain[0].texture; px.value.set(1 / hs.x, 1 / hs.y); draw(grade, null)
    }
  }
  return api
}

// 用几块发光面拼出环境，再预过滤成 IBL。比单纯环境光多了方向和颜色变化
export function createEnvironments(renderer) {
  const pm = new THREE.PMREMGenerator(renderer)
  const emit = (c, k) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.set(c).multiplyScalar(k); return m }
  const box = (s, w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); s.add(b) }
  const night = new THREE.Scene()
  // 室外环境光直接来自实拍天空，地平线以下是雪面反光
  night.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uPhoto: { value: SCAN.sky } }, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 vD;${SKY_PHOTO}void main(){vec3 d=normalize(vD);vec3 c=d.y>0.?photoSky(d)*vec3(.05,.075,.13):vec3(.03,.05,.092);gl_FragColor=vec4(min(c,vec3(6.)),1.);}` })))
  box(night, 30, 6, 4, 0, 26, -28, emit('#2fd0a0', 0.55))
  box(night, 5, 5, 5, -24, 26, -30, emit('#b9ccff', 5))

  const bokeh = new THREE.Scene()
  bokeh.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), emit('#08183a', 0.4)))
  box(bokeh, 80, 1, 80, 0, -22, 0, emit('#142b52', 0.6))
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, y = -14 + (i * 7.3) % 40, s = 1.2 + (i % 4)
    box(bokeh, s, s, s, Math.cos(a) * 30, y, Math.sin(a) * 30, emit(['#ffbf63', '#ffd9a0', '#7fd0ff', '#ff6a55'][i % 4], 7))
  }

  const room = new THREE.Scene()
  room.add(new THREE.Mesh(new THREE.BoxGeometry(18, 10, 16), emit('#4a2812', 0.34)))
  box(room, 18, 0.2, 16, 0, -4.8, 0, emit('#5a3216', 0.3))
  box(room, 0.4, 3, 4, 8.6, -2.6, 0, emit('#ff7a22', 6.5))
  box(room, 3, 0.4, 3, 0, 4, 0, emit('#ffc98a', 4.5))
  box(room, 0.3, 3.4, 5, -8.8, 0, 0, emit('#27508f', 0.7))
  const out = {
    night: pm.fromScene(night, 0.02).texture,
    bokeh: pm.fromScene(bokeh, 0.012).texture,
    room: pm.fromScene(room, 0.02).texture
  }
  pm.dispose()
  return out
}
