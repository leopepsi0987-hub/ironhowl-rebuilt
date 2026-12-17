import * as THREE from 'three';
import { A } from './assets.js';

export const LAUNCH_SECONDS = 10;
const clamp = THREE.MathUtils.clamp;
export function launchTiming(elapsed) {
  const t = clamp(elapsed,0,LAUNCH_SECONDS);
  const opening = clamp((t-5)/1.15,0,1);
  return { left:Math.ceil(LAUNCH_SECONDS-t), door:opening*opening*(3-2*opening), cinematic:t>=5, done:t===LAUNCH_SECONDS };
}

// Flight bay. +X is the departure axis. Reuse the arena material library.
// Keep its collision and decorative meshes separate.
export function makeLaunchBay() {
  const visual = new THREE.Group(), collision = new THREE.Group();
  const basic = color=>new THREE.MeshBasicMaterial({color});
  const colors={floor:basic(0xa8b2bd),deep:basic(0x425c6c),panel:basic(0x9aabb7), beam:basic(0xa0b9c2),glass:basic(0x114957),light:basic(0x73dec5),mark:basic(0xf5b354),white:basic(0xe0e8dc)};
  const collider=basic(0x000000);
  const box=(root,mat,w,h,d,x,y,z)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);root.add(mesh);return mesh;
  };
  const tiled = {
    floor:['road',5], panel:['container',2.8], beam:['concrete',1.4], deep:['concrete',3],
  };
  function applyTextures(){
    for (const [label,[key]] of Object.entries(tiled)) {
      const t=A.data['arena_tex_'+key];if(!t||colors[label].map===t)continue;
      t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;
      colors[label].map=t;colors[label].needsUpdate=true;
    }
  }
  const b=(m,w,h,d,x,y,z)=>{
    const mesh=box(visual,colors[m],w,h,d,x,y,z); const config=tiled[m];
    if(config){const tile=config[1],uv=mesh.geometry.getAttribute('uv'),dims=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
      for(let f=0;f<6;f++)for(let v=0;v<4;v++){const i=4*f+v;uv.setXY(i,uv.getX(i)*dims[f][0]/tile,uv.getY(i)*dims[f][1]/tile);}}
    return mesh;
  };
  const col=(w,h,d,x,y,z)=>box(collision,collider,w,h,d,x,y,z);
  b('floor',30,.4,18,14.5,-.2,0);col(30,.4,18,14.5,-.2,0);
  b('deep',30,.35,18,14.5,6.3,0);col(30,.35,18,14.5,6.3,0);
  b('panel',.35,6.2,18,-.5,3.1,0);col(.4,6.2,18,-.5,3.1,0);
  for(const side of [-1,1]) {
    b('panel',30,6.2,.35,14.5,3.1,side*9);col(30,6.2,.4,14.5,3.1,side*9);
    b('deep',30,.55,.6,14.5,.275,side*8.7);
    b('beam',30,.18,.35,14.5,4.45,side*8.6);
    b('light',29,.07,.11,14.5,4.38,side*8.37);
    b('mark',28,.012,.09,14,.01,side*3.35);
    b('beam',28,.14,.18,14.8,5.58,side*4.8);
    b('light',24,.09,.13,13.9,5.5,side*4.8);
    for (const x of [2,8,14,20,26]) {
      b('beam',.32,5.8,.48,x,3.1,side*8.6);
      b('deep',1.8,1.55,.16,x+1.35,1.9,side*8.78);
    }
  }
  for(const z of [-5.4,5.4]) {
    b('deep',1.6,1.02,2.7,17.6,.51,z);col(1.6,1.02,2.7,17.6,.51,z);
    b('glass',1.55,.09,2.65,17.6,1.04,z);
    b('light',.07,.05,2,16.84,1.1,z);
  }
  for(const x of [3,9,15,21,27]) {
    b('beam',.28,.19,17.4,x,6.03,0);
    b('deep',.08,.01,16,x,.008,0);
  }
  // View-facing bay mouth, framing a distinct slotted twin shutter.
  b('panel',.65,6.2,5.6,28.85,3.1,-6.2);b('panel',.65,6.2,5.6,28.85,3.1,6.2);
  b('deep',.8,1.15,7.6,28.88,5.72,0);
  b('mark',.4,.09,6.9,28.4,.035,0);
  col(.6,6.5,18,29.0,3.25,0); // queue remains sealed to players even once the cinematic starts
  for(const z of [-3.55,3.55]) {b('beam',.9,4.8,.31,28.45,2.4,z);b('light',.071,3.9,.11,27.96,2.5,z);}
  const doors=[-1,1].map(side=>{
    const shutter=new THREE.Group();visual.add(shutter);
    box(shutter,colors.deep,.22,4.7,3.37,28.83,2.41,0);
    box(shutter,colors.panel,.09,4.35,3.08,28.68,2.41,0);
    for(const y of [.48,1.5,3.3,4.35])box(shutter,colors.beam,.09,.08,3.07,28.59,y,0);
    box(shutter,colors.mark,.06,1.12,.095,28.58,2.43,-side*1.42);
    return {shutter,side};
  });
  // Across the bay mouth there is only open air. The former dark boxes were
  // the flared decorative guide rails, not collision or island objects.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(240,144),new THREE.ShaderMaterial({
    vertexShader:`varying vec2 uvSky;
      void main(){uvSky=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 uvSky;
      float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise2(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
        return mix(mix(hash2(i),hash2(i+vec2(1,0)),u.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),u.x),u.y);}
      void main(){
        float y=uvSky.y;
        vec3 blue=mix(vec3(.74,.87,.97),vec3(.22,.52,.80),smoothstep(.28,.79,y));
        vec2 p=uvSky*vec2(13.,19.)+vec2(3.2,7.8);
        float n=.61*noise2(p)+.27*noise2(p*2.13)+.12*noise2(p*4.31);
        float envelope=smoothstep(.22,.39,y)*(1.-smoothstep(.61,.72,y));
        float cloud=smoothstep(.41,.66,n)*envelope;
        vec3 white=mix(vec3(.72,.83,.90),vec3(.99,.98,.95),smoothstep(.36,.63,y));
        gl_FragColor=vec4(mix(blue,white,cloud*.89),1.);
      }`,
  }));
  backdrop.name='Open sky backdrop';
  backdrop.position.set(95,0,0);backdrop.rotation.y=-Math.PI/2;visual.add(backdrop);

  // Canvas pixel updates are keyed by the real progress label / countdown.
  const cv=document.createElement('canvas');cv.width=768;cv.height=352;
  const ctx=cv.getContext('2d');const texture=new THREE.CanvasTexture(cv);texture.colorSpace=THREE.SRGBColorSpace;
  const monitor=new THREE.Group();monitor.position.set(24.35,4.12,0);monitor.rotation.y=-Math.PI/2;visual.add(monitor);
  box(monitor,colors.deep,7.15,3.35,.24,0,0,0);
  const display=new THREE.Mesh(new THREE.PlaneGeometry(6.85,3.11),new THREE.MeshBasicMaterial({map:texture,toneMapped:false}));display.position.z=.135;monitor.add(display);
  // This hanging screen stays above head height; player turns and walks freely below.
  let last='';
  function show({ phase='loading', progress, left, solo=false }={}) {
    const pct=Number.isFinite(progress)?Math.min(99,Math.floor(progress*100)):null;
    const key=[phase,pct,left,solo].join(':');if(key===last)return;last=key;
    ctx.fillStyle='#0b2330';ctx.fillRect(0,0,768,352);
    ctx.strokeStyle='#31645e';ctx.lineWidth=2;ctx.strokeRect(18,18,732,316);
    ctx.font='700 20px system-ui';ctx.fillStyle='#82dccc';ctx.fillText('IRONHOWL  /  LAUNCH CONTROL',44,58);
    ctx.fillStyle='#ecc794';ctx.font='750 63px system-ui';
    ctx.fillText(phase==='launch'?`${left}`:phase==='build'?'BUILDING MAP':'PREPARING MAP',44,174);
    ctx.font='600 22px system-ui';ctx.fillStyle='#bdd1d4';
    ctx.fillText(phase==='launch'?(left<=5?'BAY OPENING  /  STAND CLEAR':'DEPLOYMENT COUNTDOWN'):(solo?'SOLO TEST':'OFFLINE MATCH'),46,211);
    ctx.fillStyle='#203e46';ctx.fillRect(46,269,676,8);ctx.fillStyle='#82dccc';
    if(phase==='launch')ctx.fillRect(46,269,676*left/10,8);else if(pct!==null)ctx.fillRect(46,269,676*pct/100,8);
    if(pct!==null&&phase==='loading')ctx.fillText(`${pct}%`,46,310);
    texture.needsUpdate=true;
  }
  function step(elapsed=0) {
    const timing=launchTiming(elapsed);for(const {side,shutter} of doors)shutter.position.z=side*(1.7+timing.door*3.28);return timing;
  }
  function fly(camera, elapsed) {
    const u=clamp((elapsed-5)/5,0,1);
    const approach=clamp(u/.25,0,1);
    const exit=clamp((u-.25)/.75,0,1);
    camera.position.set(25.15+2.8*approach+37*exit*exit,1.62+.14*approach-3.2*exit, .035*Math.sin(u*43)*(1+exit));
    camera.lookAt(camera.position.x+14,1.9-6*exit,0);
  }
  function dispose(){
    const mats=new Set(),geos=new Set();
    for(const root of [visual,collision])root.traverse(o=>{
      if(o.isMesh){mats.add(o.material);geos.add(o.geometry);}
    });
    for(const geo of geos){geo.disposeBoundsTree?.();geo.dispose();}
    for(const mat of mats)mat.dispose();
    texture.dispose();
  }
  applyTextures();show();step();return {visual,collision,show,step,fly,dispose,applyTextures};
}
