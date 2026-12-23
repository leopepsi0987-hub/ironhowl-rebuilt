import * as THREE from 'three';
import { A } from './assets.js';

export const LAUNCH_SECONDS = 10;
const clamp = THREE.MathUtils.clamp;
export function launchTiming(elapsed, seconds=LAUNCH_SECONDS) {
  const t = clamp(elapsed,0,seconds), doorAt=seconds-5;
  const opening = clamp((t-doorAt)/1.15,0,1);
  return { left:Math.ceil(seconds-t), door:opening*opening*(3-2*opening), cinematic:t>=doorAt, done:t===seconds };
}

// Flight bay. +X is the departure axis. Reuse the arena material library.
// Keep its collision and decorative meshes separate.
export function makeLaunchBay() {
  const visual = new THREE.Group(), collision = new THREE.Group();
  const basic = color=>new THREE.MeshBasicMaterial({color});
  const colors={floor:basic(0xa0a5aa),deep:basic(0x57626c),wall:basic(0xcab4a2),panel:basic(0x87949b), beam:basic(0xa3a7a5),glass:basic(0x114957),light:basic(0x73dec5),mark:basic(0xf5b354),white:basic(0xe0e8dc)};
  const collider=basic(0x000000);
  const box=(root,mat,w,h,d,x,y,z)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);root.add(mesh);return mesh;
  };
  const tiled = {
    floor:['bay-floor',4], wall:['bay-brick',4,2], panel:['bay-steel',3], beam:['concrete',1.4], deep:['concrete',3],
  };
  function applyTextures(){
    for (const [label,[key]] of Object.entries(tiled)) {
      const t=A.data['arena_tex_'+key];if(!t||colors[label].map===t)continue;
      t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;
      colors[label].map=t;colors[label].needsUpdate=true;
    }
  }
  function bayBox(root,m,w,h,d,x,y,z){
    const mesh=box(root,colors[m],w,h,d,x,y,z); const config=tiled[m];
    if(config){const tile=config[1],uv=mesh.geometry.getAttribute('uv'),dims=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
      for(let f=0;f<6;f++)for(let v=0;v<4;v++){const i=4*f+v;uv.setXY(i,uv.getX(i)*dims[f][0]/tile,uv.getY(i)*dims[f][1]/(config[2]??tile));}}
    return mesh;
  }
  const b=(...args)=>bayBox(visual,...args);
  const col=(w,h,d,x,y,z)=>box(collision,collider,w,h,d,x,y,z);
  b('floor',30,.4,18,14.5,-.2,0);col(30,.4,18,14.5,-.2,0);
  b('deep',30,.35,18,14.5,6.3,0);col(30,.35,18,14.5,6.3,0);
  b('wall',.35,6.2,18,-.5,3.1,0);col(.4,6.2,18,-.5,3.1,0);
  for(const side of [-1,1]) {
    b('wall',30,6.2,.35,14.5,3.1,side*9);col(30,6.2,.4,14.5,3.1,side*9);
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
  b('wall',.65,6.2,5.6,28.85,3.1,-6.2);b('wall',.65,6.2,5.6,28.85,3.1,6.2);
  b('deep',.8,1.15,7.6,28.88,5.72,0);
  b('mark',.4,.09,6.9,28.4,.035,0);
  col(.6,6.5,18,29.0,3.25,0); // queue remains sealed to players even once the cinematic starts
  for(const z of [-3.55,3.55]) {b('beam',.9,4.8,.31,28.45,2.4,z);b('light',.071,3.9,.11,27.96,2.5,z);}
  const doors=[-1,1].map(side=>{
    const shutter=new THREE.Group();visual.add(shutter);
    box(shutter,colors.deep,.22,4.7,3.37,28.83,2.41,0);
    bayBox(shutter,'panel',.09,4.35,3.08,28.68,2.41,0);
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

  // Existing game art, presented as flat wall decals: no colliders or new model downloads.
  const decals = [];
  let disposed = false;
  function wallPrint(side,x,y,w,h,src,label,sub,sticker=false){
    const sheet=document.createElement('canvas');sheet.width=512;sheet.height=sticker?192:384;
    const g=sheet.getContext('2d'), t=new THREE.CanvasTexture(sheet);t.colorSpace=THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({map:t,toneMapped:false});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
    mesh.position.set(x,y,side*8.57);mesh.rotation.y=side===1?Math.PI:0;
    mesh.visible=false;visual.add(mesh);decals.push(t);
    const art=new Image();art.onload=()=>{
      if(disposed)return;
      if(sticker){
        g.fillStyle='#f0c779';g.fillRect(0,0,512,192);g.fillStyle='#16262d';g.fillRect(8,8,496,176);
        const k=Math.min(130/art.width,125/art.height);g.drawImage(art,22+(130-art.width*k)/2,30+(125-art.height*k)/2,art.width*k,art.height*k);
        g.fillStyle='#f0c779';g.font='800 32px system-ui';g.fillText(label,158,89);g.fillStyle='#f0efe1';g.font='700 21px system-ui';g.fillText(sub,158,127);
      }else if(art.height>art.width){
        g.fillStyle='#112a35';g.fillRect(0,0,512,384);
        g.drawImage(art,16,12,210,360);
        g.fillStyle='#74d6c5';g.fillRect(241,45,241,5);g.fillRect(241,327,241,5);
        g.fillStyle='#82d8cd';g.font='700 22px system-ui';g.fillText('OPERATIVE FILE',241,104);
        g.fillStyle='#f0c779';g.font='900 70px system-ui';g.fillText(label,234,208);
        g.fillStyle='#eaf0e5';g.font='750 26px system-ui';g.fillText('IRONHOWL',241,265);
      }else{
        g.fillStyle='#112a35';g.fillRect(0,0,512,384);g.fillStyle='#74d6c5';g.fillRect(0,0,512,8);
        const aw=488,ah=260,k=Math.max(aw/art.width,ah/art.height);g.save();g.beginPath();g.rect(12,14,aw,ah);g.clip();g.drawImage(art,12+(aw-art.width*k)/2,14+(ah-art.height*k)/2,art.width*k,art.height*k);g.restore();
        g.fillStyle='#f2f2ec';g.font='800 48px system-ui';g.fillText(label,22,324);g.fillStyle='#82d8cd';g.font='700 20px system-ui';g.fillText(sub,24,358);
      }
      t.needsUpdate=true;mesh.visible=true;
    };art.src=src;
  }
  wallPrint(-1,11,2.85,3.8,2.85,'art/card-new-island-v57.webp','NEW ISLAND','LAST HOWL / DROP ZONE');
  wallPrint(1,17,2.85,3.8,2.85,'art/characters/character-gold.jpg','GOLD','IRONHOWL / OPERATIVE FILE');
  wallPrint(-1,18.5,3.55,2.25,.84,'art/icons/wolf.png','IRONHOWL','LAUNCH BAY 01',true);
  wallPrint(1,10.4,3.55,2.25,.84,'art/icons/wolf.png','IRONHOWL','LAUNCH BAY 01',true);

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
    const launch=phase==='launch', opening=launch&&left<=5;
    const accent=opening?'#ffd180':'#84e5d0';
    ctx.fillStyle='#0a1520';ctx.fillRect(0,0,768,352);
    ctx.fillStyle='#142d3a';ctx.fillRect(18,18,732,50);
    ctx.fillStyle=accent;ctx.fillRect(18,18,5,50);
    ctx.font='800 21px system-ui';ctx.fillStyle='#e8f0ee';ctx.fillText('IRONHOWL',39,49);
    ctx.font='700 17px system-ui';ctx.fillStyle='#a9c8cb';ctx.fillText('FLIGHT OPERATIONS',180,48);
    ctx.fillStyle=accent;ctx.font='800 17px monospace';ctx.fillText('BAY 01',634,48);
    const title=opening?'SHUTTER OPENING':launch?'DEPLOYMENT':phase==='build'?'BUILDING MAP':'PREPARING MAP';
    ctx.font='800 24px system-ui';ctx.fillStyle='#c5dadb';ctx.fillText(title,38,110);
    ctx.font=launch?'900 94px monospace':'900 58px monospace';ctx.fillStyle=accent;
    ctx.fillText(launch?`T–${String(left).padStart(2,'0')}`:pct!==null?`${pct}%`:'STANDBY',32,213);
    ctx.fillStyle='#8aacb6';ctx.font='700 18px system-ui';ctx.fillText(opening?'STAND CLEAR':launch?'SECONDS TO TRANSFER':solo?'SOLO TEST':'OFFLINE MATCH',38,247);
    // The right-hand readout shows the door state without pretending to be a second timer.
    ctx.strokeStyle='#2d4c59';ctx.lineWidth=2;ctx.strokeRect(516,93,216,156);
    ctx.strokeStyle=accent;ctx.strokeRect(560,106,128,89);
    ctx.fillStyle=accent;const leaf=opening?18:62;ctx.globalAlpha=.26;
    ctx.fillRect(562,108,leaf,85);ctx.fillRect(686-leaf,108,leaf,85);ctx.globalAlpha=1;
    ctx.font='800 16px monospace';ctx.fillText(opening?'BAY OPENING':'BAY SEALED',568,225);
    const amount=launch?left/10:(pct??0)/100;
    for(let i=0;i<24;i++){ctx.fillStyle=i<Math.ceil(amount*24)?accent:'#233a48';ctx.fillRect(38+i*29,282,24,9);}
    ctx.fillStyle='#9ebec4';ctx.font='700 15px system-ui';ctx.fillText('LAST HOWL   /   NEW ISLAND',38,325);
    texture.needsUpdate=true;
  }
  // Air moves from outside (+X) into the bay (-X). One small, depth-tested
  // mesh lets the shutters actually mask the gust, instead of overlaying the screen.
  const streakCount=21, gustPos=new Float32Array(streakCount*18), gustAlpha=new Float32Array(streakCount*6);
  const gustGeo=new THREE.BufferGeometry();
  gustGeo.setAttribute('position',new THREE.BufferAttribute(gustPos,3).setUsage(THREE.DynamicDrawUsage));
  gustGeo.setAttribute('aOpacity',new THREE.BufferAttribute(gustAlpha,1).setUsage(THREE.DynamicDrawUsage));
  const gustMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`attribute float aOpacity;varying float vOpacity;
      void main(){vOpacity=aOpacity;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying float vOpacity;void main(){gl_FragColor=vec4(.91,.985,1.,vOpacity);}`,
  });
  const gust=new THREE.Mesh(gustGeo,gustMat);gust.name='Shutter gust';gust.frustumCulled=false;gust.visible=false;visual.add(gust);
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const gustRand=(i,k)=>{const v=Math.sin(i*83.17+k*29.21)*21784.971;return v-Math.floor(v);};
  const streaks=Array.from({length:streakCount},(_,i)=>({
    y:.55+gustRand(i,1)*2.8, z:(gustRand(i,2)-.5)*4.8, phase:gustRand(i,3),
    len:.65+gustRand(i,4)*1.1, rate:.83+gustRand(i,5)*.55, phaseY:gustRand(i,6)*6.28,
  }));
  function showGust(elapsed, open){
    const t=elapsed-5;
    const pulse=clamp((t-.17)/.49,0,1)*(1-.85*clamp((t-1.55)/2.5,0,1));
    gust.visible=open>.07&&elapsed<9.65&&!reduceMotion.matches;
    if(!gust.visible)return;
    for(let i=0;i<streakCount;i++){
      const s=streaks[i], u=(s.phase+t*s.rate)%1;
      const hx=33.1-6.62*u, tx=hx+s.len, hz=s.z*(.72+.42*u), tz=s.z*(.72+.42*Math.max(0,u-.2));
      const hy=s.y+.1*Math.sin(s.phaseY+t*2.7), ty=hy+.09*Math.sin(s.phaseY);
      const thick=.017+.012*gustRand(i,7);
      gustPos.set([hx,hy,hz, tx,ty,tz, hx+.36,hy-thick,hz,
        hx,hy,hz, hx+.36,hy+thick,hz, tx,ty,tz],i*18);
      const a=.8*pulse*Math.min(1,u*7,(1-u)*8);
      gustAlpha.set([a,0,a*.73,a,a*.73,0],i*6);
    }
    gustGeo.attributes.position.needsUpdate=true;gustGeo.attributes.aOpacity.needsUpdate=true;
  }
  function step(elapsed=0,seconds=LAUNCH_SECONDS) {
    const timing=launchTiming(elapsed,seconds);for(const {side,shutter} of doors)shutter.position.z=side*(1.7+timing.door*3.28);showGust(elapsed,timing.door);return timing;
  }
  function frameDoor(camera) {
    camera.position.set(25.8,1.93,0);
    camera.lookAt(55,2.55,0);
  }
  function dispose(){
    disposed=true;
    for(const t of decals)t.dispose();
    const mats=new Set(),geos=new Set();
    for(const root of [visual,collision])root.traverse(o=>{
      if(o.isMesh){mats.add(o.material);geos.add(o.geometry);}
    });
    for(const geo of geos){geo.disposeBoundsTree?.();geo.dispose();}
    for(const mat of mats)mat.dispose();
    texture.dispose();
  }
  applyTextures();show();step();return {visual,collision,show,step,frameDoor,dispose,applyTextures};
}
