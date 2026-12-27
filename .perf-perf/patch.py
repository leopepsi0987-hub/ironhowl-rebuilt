#!/usr/bin/env python3
"""Build 125 phone perf URL flags: ?lowshadow=off|512|1024, ?lowenv=off, ?dynres=1, ?lowfx=1.
Patches main.js, lobby-scene.js and items.js in the repo tree (cwd by default)."""
import sys, os

root = sys.argv[1] if len(sys.argv) > 1 else '.'
base = os.path.join(root, 'editor/builds/125-finished-game-v15-audio')

def patch(name, subs):
    p = os.path.join(base, name)
    s = open(p, encoding='utf-8').read()
    for old, new in subs:
        c = s.count(old)
        assert c == 1, '%s: expected 1 match, got %d for: %s' % (name, c, old[:90].replace('\n', ' '))
        s = s.replace(old, new)
    open(p, 'w', encoding='utf-8').write(s)
    print('patched', name)

# ---------------- main.js ----------------
main = []

main.append((
r'''const HQ = URLQ.has('hq'); // real-GPU test captures (cloud browser): full quality''',
r'''const HQ = URLQ.has('hq'); // real-GPU test captures (cloud browser): full quality
// Build 125 phone perf A/B flags (URL-only; unset = unchanged behaviour)
const PERF_SHADOW_Q = (() => { const v = (URLQ.get('lowshadow') || '').toLowerCase(); return v === 'off' || v === '512' || v === '1024' ? v : null; })();
const PERF_ENV_OFF_Q = (URLQ.get('lowenv') || '').toLowerCase() === 'off';
const PERF_DYNRES_Q = URLQ.get('dynres') === '1';
const PERF_LOWFX_Q = URLQ.get('lowfx') === '1';'''
))

main.append((
r'''function applyRenderScale(inMatch) {
  const low = G.quality === 'low';
  const ratio = low ? (inMatch && (world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'ffbay') ? 0.65 : 1) : Math.min(devicePixelRatio, 2);
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
}
applyRenderScale(false);''',
r'''// Dynamic resolution (?dynres=1): frame-time driven, layered on top of the
// quality preset's base ratio from applyRenderScale. Reset on match exit or
// quality change (both go through applyRenderScale again).
const DYN_MIN_RATIO = 0.55;
const dynRes = { base: 1, mult: 1, active: false, samples: [], overT: 0, underT: 0 };
function dynResEffective() { return dynRes.mult >= 1 ? dynRes.base : Math.max(DYN_MIN_RATIO, dynRes.base * dynRes.mult); }
function dynResReset() { dynRes.mult = 1; dynRes.samples.length = 0; dynRes.overT = 0; dynRes.underT = 0; }
function setRenderRatio(r) {
  if (Math.abs(renderer.getPixelRatio() - r) < 1e-4) return;
  renderer.setPixelRatio(r);
  if (PERF_DYNRES_Q) console.info('[dynres]', +r.toFixed(3));
}
function dynResSample(dtMs) {
  if (!PERF_DYNRES_Q || !dynRes.active) return;
  if (!(dtMs > 0) || dtMs > 500) return; // ignore tab switches and one-off stalls
  const arr = dynRes.samples;
  arr.push(dtMs);
  if (arr.length > 60) arr.shift();
  if (arr.length < 20) return;
  const sorted = arr.slice().sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  if (median > 20) {
    dynRes.overT += dtMs / 1000; dynRes.underT = 0;
    if (dynRes.overT >= 2) {
      dynRes.overT = 0;
      if (dynResEffective() > DYN_MIN_RATIO + 1e-3) {
        dynRes.mult = Math.max(DYN_MIN_RATIO / dynRes.base, dynRes.mult * 0.8);
        arr.length = 0;
        setRenderRatio(dynResEffective());
      }
    }
  } else if (median < 14) {
    dynRes.underT += dtMs / 1000; dynRes.overT = 0;
    if (dynRes.underT >= 4) {
      dynRes.underT = 0;
      if (dynRes.mult < 1) {
        dynRes.mult = Math.min(1, dynRes.mult / 0.8);
        arr.length = 0;
        setRenderRatio(dynResEffective());
      }
    }
  } else { dynRes.overT = 0; dynRes.underT = 0; }
}
function applyRenderScale(inMatch) {
  const low = G.quality === 'low';
  const ratio = low ? (inMatch && (world.mapId === 'verdant' || world.mapId === 'br2' || world.mapId === 'ffbay') ? 0.65 : 1) : Math.min(devicePixelRatio, 2);
  dynRes.base = ratio;
  dynResReset();
  dynRes.active = PERF_DYNRES_Q && inMatch;
  setRenderRatio(dynRes.active ? dynResEffective() : ratio);
}
applyRenderScale(false);'''
))

main.append((
r'''function loop() {
  requestAnimationFrame(loop);
  const raw = clock.getDelta();
  frame(Math.min(raw, 0.05), true, raw);
}''',
r'''function loop() {
  requestAnimationFrame(loop);
  const raw = clock.getDelta();
  if (PERF_DYNRES_Q) dynResSample(raw * 1000);
  frame(Math.min(raw, 0.05), true, raw);
}'''
))

main.append((
r'''    lobby.stage = createLobbyStage(s, { renderer });''',
r'''    lobby.stage = createLobbyStage(s, { renderer, lowShadow: PERF_SHADOW_Q, lowEnv: PERF_ENV_OFF_Q, lowFx: PERF_LOWFX_Q });'''
))

main.append((
r'''    if (!pmremGen) pmremGen = new THREE.PMREMGenerator(renderer); // reused, old env disposed below (review F12)
    if (world.scene.environment) world.scene.environment.dispose();
    world.scene.environment = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
    world.scene.environmentIntensity = 0.8;''',
r'''    if (PERF_ENV_OFF_Q) {
      // ?lowenv=off: skip PMREM generation and env sampling
      if (world.scene.environment) world.scene.environment.dispose();
      world.scene.environment = null;
      world.scene.environmentIntensity = 0;
    } else {
      if (!pmremGen) pmremGen = new THREE.PMREMGenerator(renderer); // reused, old env disposed below (review F12)
      if (world.scene.environment) world.scene.environment.dispose();
      world.scene.environment = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
      world.scene.environmentIntensity = 0.8;
    }'''
))

main.append((
r'''  G.items = makeItems();''',
r'''  G.items = makeItems({ lowFx: PERF_LOWFX_Q });'''
))

main.append((
r'''function addCageEffects(mesh,w,d,tint,exitDir){''',
r'''function addCageEffects(mesh,w,d,tint,exitDir,lowFx=false){'''
))

old_fx = r'''  const fx=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{clock:{value:0},release:{value:0},teamColor:{value:new THREE.Color(tint)}},
    vertexShader:`varying vec2 shellUV;void main(){shellUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float clock,release;uniform vec3 teamColor;varying vec2 shellUV;
      float strand(float d,float w){return 1.-smoothstep(w,w*2.3,abs(d));}
      float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
      void main(){
        float cycle=mod(shellUV.x,4.)*1.570796;
        float y=shellUV.y, t=clock;
        float edge=min(y,1.-y);
        float drift=sin(cycle*3.-t*1.4)*.055+sin(cycle*7.+t*1.7)*.019;
        float tear=sin(cycle*28.-t*3.4)*.019+sin(cycle*63.+t*3.1)*.010;
        float spine=.19+drift+tear;
        float lower=strand(y-spine,.012);
        float upper=strand(y-(1.-spine+.045*sin(cycle*11.+t)),.008);
        float fork=strand(y-(spine+.13+.055*sin(cycle*17.+t*2.3)),.008)*pow(.5+.5*sin(cycle*6.+t),4.);
        float haze=strand(y-spine,.084)*.33+strand(y-(1.-spine),.070)*.22;
        float trace=strand(y-(.38+.15*sin(cycle-t*.82)),.040)*(.2+.26*release);
        vec2 tile=vec2(shellUV.x*19.,y*9.-t*1.4);
        vec2 cell=floor(tile), pt=fract(tile);
        float seed=hash(cell);
        float speck=1.-smoothstep(.045,.22,length((pt-vec2(.19+seed*.55,.38+seed*.21))*vec2(1.,.75)));
        float glint=speck*step(.59,seed)*(.43+.57*sin(t*4.+seed*17.));
        float neon=max(max(lower,upper*.73),fork*.7);
        float frame=strand(edge,.011);
        float alpha=clamp(.028+.28*haze+.25*trace+.80*neon+.55*frame+.41*glint,0.,.91);
        vec3 color=mix(teamColor*.72,vec3(.88,.97,1.),clamp(neon*.79+glint*.76+frame*.43,0.,1.));
        gl_FragColor=vec4(color,alpha*(1.-.63*release));
        #include <colorspace_fragment>
      }`});'''

new_fx = r'''  const cageFxFull=`uniform float clock,release;uniform vec3 teamColor;varying vec2 shellUV;
      float strand(float d,float w){return 1.-smoothstep(w,w*2.3,abs(d));}
      float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
      void main(){
        float cycle=mod(shellUV.x,4.)*1.570796;
        float y=shellUV.y, t=clock;
        float edge=min(y,1.-y);
        float drift=sin(cycle*3.-t*1.4)*.055+sin(cycle*7.+t*1.7)*.019;
        float tear=sin(cycle*28.-t*3.4)*.019+sin(cycle*63.+t*3.1)*.010;
        float spine=.19+drift+tear;
        float lower=strand(y-spine,.012);
        float upper=strand(y-(1.-spine+.045*sin(cycle*11.+t)),.008);
        float fork=strand(y-(spine+.13+.055*sin(cycle*17.+t*2.3)),.008)*pow(.5+.5*sin(cycle*6.+t),4.);
        float haze=strand(y-spine,.084)*.33+strand(y-(1.-spine),.070)*.22;
        float trace=strand(y-(.38+.15*sin(cycle-t*.82)),.040)*(.2+.26*release);
        vec2 tile=vec2(shellUV.x*19.,y*9.-t*1.4);
        vec2 cell=floor(tile), pt=fract(tile);
        float seed=hash(cell);
        float speck=1.-smoothstep(.045,.22,length((pt-vec2(.19+seed*.55,.38+seed*.21))*vec2(1.,.75)));
        float glint=speck*step(.59,seed)*(.43+.57*sin(t*4.+seed*17.));
        float neon=max(max(lower,upper*.73),fork*.7);
        float frame=strand(edge,.011);
        float alpha=clamp(.028+.28*haze+.25*trace+.80*neon+.55*frame+.41*glint,0.,.91);
        vec3 color=mix(teamColor*.72,vec3(.88,.97,1.),clamp(neon*.79+glint*.76+frame*.43,0.,1.));
        gl_FragColor=vec4(color,alpha*(1.-.63*release));
        #include <colorspace_fragment>
      }`;
  // ?lowfx=1: fewer per-pixel sin calls, no hash/speck glints, no fork/trace layers
  const cageFxCheap=`uniform float clock,release;uniform vec3 teamColor;varying vec2 shellUV;
      float strand(float d,float w){return 1.-smoothstep(w,w*2.3,abs(d));}
      void main(){
        float cycle=mod(shellUV.x,4.)*1.570796;
        float y=shellUV.y, t=clock;
        float edge=min(y,1.-y);
        float spine=.19+sin(cycle*3.-t*1.4)*.055;
        float lower=strand(y-spine,.012);
        float upper=strand(y-(1.-spine),.008);
        float haze=strand(y-spine,.084)*.33+strand(y-(1.-spine),.070)*.22;
        float neon=max(lower,upper*.73);
        float frame=strand(edge,.011);
        float alpha=clamp(.028+.28*haze+.80*neon+.55*frame,0.,.91);
        vec3 color=mix(teamColor*.72,vec3(.88,.97,1.),clamp(neon*.79+frame*.43,0.,1.));
        gl_FragColor=vec4(color,alpha*(1.-.63*release));
        #include <colorspace_fragment>
      }`;
  const fx=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{clock:{value:0},release:{value:0},teamColor:{value:new THREE.Color(tint)}},
    vertexShader:`varying vec2 shellUV;void main(){shellUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:lowFx?cageFxCheap:cageFxFull});'''
main.append((old_fx, new_fx))

main.append((
r'''    const effects=modern?addCageEffects(m,effectiveW,effectiveD,tint,Math.sign(world.center.z-cz)||1):null;
    if(modern){''',
r'''    const effects=modern?addCageEffects(m,effectiveW,effectiveD,tint,Math.sign(world.center.z-cz)||1,PERF_LOWFX_Q):null;
    if(modern&&!PERF_LOWFX_Q){'''
))

patch('main.js', main)

# ---------------- items.js ----------------
items = []
items.append((
r'''export function makeItems() {
  return {
    kits: 2, kitHeal: 75, kitTime: 3.0, healing: 0,
    nades: { frag: 2, flash: 2, smoke: 2 }, sel: 'frag',
    live: [],   // { mesh, vel, kind, t, bounced }
    puffs: [],  // { mesh, t, life }
  };
}''',
r'''export function makeItems(opts = {}) {
  return {
    kits: 2, kitHeal: 75, kitTime: 3.0, healing: 0,
    nades: { frag: 2, flash: 2, smoke: 2 }, sel: 'frag',
    live: [],   // { mesh, vel, kind, t, bounced }
    puffs: [],  // { mesh, t, life }
    lowFx: !!opts.lowFx, // ?lowfx=1: cheaper puff spheres and a hard cap on live puffs
  };
}'''
))
items.append((
r'''function explode(G, n, ctx) {
  const { fighters, damage, thrower, uiFlash, playSnd } = ctx;
  const p = n.mesh.position;''',
r'''function capPuffs(G) {
  if (!G.items.lowFx) return;
  while (G.items.puffs.length > 4) {
    const old = G.items.puffs.shift();
    old.mesh.removeFromParent();
  }
}

function explode(G, n, ctx) {
  const { fighters, damage, thrower, uiFlash, playSnd } = ctx;
  const p = n.mesh.position;
  const lowFx = !!G.items.lowFx;'''
))
items.append((
r'''    const boom = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffa94d, transparent: true, opacity: 0.85 }));
    boom.position.copy(p); G.items.puffs.push({ mesh: boom, t: 0, life: 0.35, grow: 14 });
    G.items.puffs[G.items.puffs.length - 1].isBoom = true;''',
r'''    const boom = new THREE.Mesh(new THREE.SphereGeometry(1, lowFx ? 8 : 16, lowFx ? 6 : 12), new THREE.MeshBasicMaterial({ color: 0xffa94d, transparent: true, opacity: 0.85 }));
    boom.position.copy(p); G.items.puffs.push({ mesh: boom, t: 0, life: 0.35, grow: 14 });
    G.items.puffs[G.items.puffs.length - 1].isBoom = true;
    capPuffs(G);'''
))
items.append((
r'''    const fl = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
    fl.position.copy(p); G.items.puffs.push({ mesh: fl, t: 0, life: 0.3, grow: 20 });''',
r'''    const fl = new THREE.Mesh(new THREE.SphereGeometry(1, lowFx ? 8 : 12, lowFx ? 6 : 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
    fl.position.copy(p); G.items.puffs.push({ mesh: fl, t: 0, life: 0.3, grow: 20 });
    capPuffs(G);'''
))
items.append((
r'''function puffSmoke(G, scene, pos) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xc9d2d9, transparent: true, opacity: 0.68, depthWrite: false });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), mat);
  s.position.copy(pos); s.position.y += 0.8;
  G.items.puffs.push({ mesh: s, t: 0, life: 8, grow: 0.9, targetR: 3.4, isSmoke: true });
}''',
r'''function puffSmoke(G, scene, pos) {
  const lowFx = !!G.items.lowFx;
  const mat = new THREE.MeshBasicMaterial({ color: 0xc9d2d9, transparent: true, opacity: 0.68, depthWrite: false });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, lowFx ? 9 : 18, lowFx ? 6 : 12), mat);
  s.position.copy(pos); s.position.y += 0.8;
  G.items.puffs.push({ mesh: s, t: 0, life: 8, grow: 0.9, targetR: 3.4, isSmoke: true });
  capPuffs(G);
}'''
))
patch('items.js', items)

# ---------------- lobby-scene.js ----------------
lob = []
lob.append((
r'''export function createLobbyStage(scene, opts = {}) {
  const renderer = opts.renderer || null;
  if (renderer && renderer.shadowMap) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }''',
r'''export function createLobbyStage(scene, opts = {}) {
  const renderer = opts.renderer || null;
  // Phone perf A/B flags from main.js (?lowshadow=off|512|1024, ?lowenv=off, ?lowfx=1)
  const LOW_SHADOW = opts.lowShadow || null;
  const LOW_ENV_OFF = !!opts.lowEnv;
  const LOW_FX = !!opts.lowFx;
  if (renderer && renderer.shadowMap) {
    if (LOW_SHADOW === 'off') renderer.shadowMap.enabled = false;
    else { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  }'''
))
lob.append((
r'''function glowPlane(size, x, z, color, opacity) {
  const mm = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({''',
r'''function glowPlane(size, x, z, color, opacity) {
  if (LOW_FX) return null; // ?lowfx=1: skip the additive floor-glow overdraw planes
  const mm = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({'''
))
lob.append((
r'''  if (renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(hdr);
    scene.environment = rt.texture;
    pmrem.dispose();
  }
  photoLoaded = true;
}
if (scene.environment == null && skyTex) { skyTex.mapping = THREE.EquirectangularReflectionMapping; scene.environment = skyTex; }''',
r'''  if (renderer && !LOW_ENV_OFF) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(hdr);
    scene.environment = rt.texture;
    pmrem.dispose();
  } else if (LOW_ENV_OFF) {
    scene.environment = null;
  }
  photoLoaded = true;
}
if (scene.environment == null && skyTex && !LOW_ENV_OFF) { skyTex.mapping = THREE.EquirectangularReflectionMapping; scene.environment = skyTex; }'''
))
lob.append((
r'''sunL.castShadow = true;
sunL.shadow.mapSize.set(1024, 1024);''',
r'''if (LOW_SHADOW === 'off') {
  sunL.castShadow = false;
} else {
  sunL.castShadow = true;
  const shadowSize = LOW_SHADOW === '512' ? 512 : 1024;
  sunL.shadow.mapSize.set(shadowSize, shadowSize);
}'''
))
patch('lobby-scene.js', lob)
print('done')