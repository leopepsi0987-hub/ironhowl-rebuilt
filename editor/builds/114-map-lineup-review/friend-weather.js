import * as T from 'three';
const presets={
 day:  {hemi:0xcfe4ff,ground:0x2e3a47,ambient:.85,sun:0xffe8c8,direct:3.1},
 night:{sky:0x101e38,fog:[54,185],tint:[.35,.48,.70],hemi:0x9cbdfb,ground:0x293552,ambient:.66,sun:0x97b7f6,direct:1.03},
 rain: {sky:0x697b8a,fog:[46,156],tint:[.68,.80,.88],hemi:0xb7cdda,ground:0x414c57,ambient:.91,sun:0xb9cadb,direct:1.13},
};
export const friendWeatherChoices=Object.freeze(Object.keys(presets));
export function makeFriendWeather(scene,hemi,sun) {
  const original={sky:scene.background.getHex(),fog:[scene.fog.near,scene.fog.far]};
  const N=260, pos=new Float32Array(N*6), seed=new Float32Array(N*3);
  let r=15877;
  const rnd=()=>((r=Math.imul(r,1664525)+1013904223)|0)>>>0;
  for(let i=0;i<seed.length;i++)seed[i]=rnd()/4294967296;
  const geo=new T.BufferGeometry(), attr=new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',attr);
  const rain=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xb9d6ed,opacity:.36,transparent:true,depthWrite:false,blending:T.NormalBlending}));
  rain.frustumCulled=false;rain.visible=false;scene.add(rain);
  let current='day',clock=0,roofInterval=0,shelter=false;
  const roofOrigin=new T.Vector3(),up=new T.Vector3(0,1,0);
  const tint=new T.Color();const mapMaterials=new Map();
  function tintMap(){
    const p=presets[current].tint;
    tint.setRGB(...(p||[1,1,1]));
    for(const [mat,c] of mapMaterials)mat.color.copy(c).multiply(tint);
  }
  function attach(map){
    map.traverse(m=>{if(m.isMesh)for(const mat of [].concat(m.material||[]))if(mat.color&&!mapMaterials.has(mat))mapMaterials.set(mat,mat.color.clone());});
    tintMap();
  }
  function set(value) {
    current=Object.hasOwn(presets,value)?value:'day';
    const p=presets[current], bounds=current==='day'?original.fog:p.fog;
    const sky=current==='day'?original.sky:p.sky;
    scene.background.setHex(sky);scene.fog.color.setHex(sky);
    scene.fog.near=bounds[0];scene.fog.far=bounds[1];
    hemi.color.setHex(p.hemi);hemi.groundColor.setHex(p.ground);hemi.intensity=p.ambient;
    sun.color.setHex(p.sun);sun.intensity=p.direct;
    tintMap();
    if(current!=='rain')rain.visible=false;
    roofInterval=0;
    return current;
  }
  function frame(dt,camera,playerPos,rayHit) {
    if(current!=='rain'||!playerPos)return;
    dt=Math.min(Math.max(dt,0),.05);clock+=dt;roofInterval-=dt;
    if(roofInterval<=0){roofInterval=.35;roofOrigin.copy(playerPos).y+=1.15;shelter=!!rayHit(roofOrigin,up,4.7);}
    rain.visible=!shelter;
    if(shelter)return;
    rain.position.copy(camera.position);
    for(let i=0;i<N;i++){
      const j=i*3,k=i*6;
      const x=(seed[j]-.5)*18,z=(seed[j+1]-.5)*18;
      const y=((seed[j+2]*13+clock*(9+seed[j]*4))%13);
      pos[k]=x+y*.12;pos[k+1]=8-y;pos[k+2]=z+y*.09;
      pos[k+3]=pos[k]+.05;pos[k+4]=pos[k+1]-.45;pos[k+5]=pos[k+2]+.04;
    }
    attr.needsUpdate=true;
  }
  return {set,frame,attach,get current(){return current;},get rainSound(){return current==='rain'?(shelter?.14:.32):0;},dispose(){
    for(const [m,c] of mapMaterials)m.color.copy(c);
    mapMaterials.clear();rain.removeFromParent();geo.dispose();rain.material.dispose();
  }};
}
