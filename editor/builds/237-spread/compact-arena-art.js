// Original procedural finish maps and visual meshes for the two Build 114 arenas.
// No runtime download, external textures or collision changes.
import * as THREE from 'three';

const N=256, cache=new Map(), finishes=new Map();
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
function h(x,y,s){let r=Math.imul(x+13,374761393)^Math.imul(y+31,668265263)^Math.imul(s+9,982451653);r=Math.imul(r^(r>>>13),1274126177);return ((r^(r>>>16))>>>0)/4294967295;}
function field(x,y,scale,seed){
  let i=Math.floor(x*scale),j=Math.floor(y*scale);const a=smooth(x*scale-i),b=smooth(y*scale-j);
  i=(i%scale+scale)%scale;j=(j%scale+scale)%scale;
  return mix(mix(h(i,j,seed),h((i+1)%scale,j,seed),a),mix(h(i,(j+1)%scale,seed),h((i+1)%scale,(j+1)%scale,seed),a),b);
}
const cloud=(u,v,s)=>.48*field(u,v,4,s)+.29*field(u,v,13,s+1)+.15*field(u,v,32,s+2)+.08*field(u,v,78,s+3);
const rgb=hex=>[(hex>>16)&255,(hex>>8)&255,hex&255];
function makeCanvas(){const c=document.createElement('canvas');c.width=c.height=N;return c;}
function texture(c,normal=false){const t=new THREE.CanvasTexture(c);t.colorSpace=normal?THREE.NoColorSpace:THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;}
function paint(family,base,salt){
  const key=family+':'+base+':'+salt;if(cache.has(key))return cache.get(key);
  const c=makeCanvas(),cx=c.getContext('2d'),img=cx.createImageData(N,N),height=new Float32Array(N*N),col=rgb(base);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const u=x/N,v=y/N,i=y*N+x,noise=cloud(u,v,salt),grain=h(x,y,salt+81)-.5;
    let variation,light,ridge=0;
    if(family==='marble'||family==='plaster'){
      const vein=1-Math.abs(Math.sin(6.28318*(u*2-v*3+1.27*field(u,v,4,salt+14)+.18*noise)));
      const veils=vein**9,black=vein**32;
      const seam=Math.min(u,1-u,v,1-v),edge=family==='marble'?1-smooth(clamp(seam*185)):0;
      variation=.84+.25*noise-.16*veils-.13*black-.40*edge+.018*grain;
      light=.12*veils+.13*black;ridge=.49*noise-.025*edge+.035*grain;
    }else if(family==='granite'||family==='fossil'){
      const warp=field(u,v,5,salt+12), band=.5+.5*Math.sin(6.28318*(v*5+u*2+.67*warp+.22*noise));
      const mineral=field(u,v,37,salt+2), pits=(1-mineral)**5;
      const edge=.5+.5*Math.cos(6.28318*(u*4-v*5+.52*warp));
      variation=.66+.44*noise+.10*band+.07*edge-.28*pits+.031*grain;
      light=.018*band;ridge=.6*noise+.13*band-.23*pits+.04*grain;
    }else if(family==='brass'){
      const brushed=field(u,v,21,salt+1)*.22+h(1,y,salt)*.11;variation=.72+brushed+.22*noise;
      light=.012*noise;ridge=.06*noise+.024*grain;
    }else{
      const broken=field(u,v,29,salt), seams=1-Math.abs(Math.sin((u*3+v*2+noise*.68)*Math.PI*2));
      variation=.70+.38*noise-.21*(seams**22)+.09*broken+.032*grain;light=.041*broken;ridge=.54*noise-.16*(seams**18)+.12*broken;
    }
    img.data[i*4]=clamp(col[0]*variation+light*30,0,255);
    img.data[i*4+1]=clamp(col[1]*variation+light*19,0,255);
    img.data[i*4+2]=clamp(col[2]*variation+light*39,0,255);
    img.data[i*4+3]=255;height[i]=ridge;
  }
  cx.putImageData(img,0,0);
  const nc=makeCanvas(),nx=nc.getContext('2d'),n=nx.createImageData(N,N);
  const at=(x,y)=>height[(y&(N-1))*N+(x&(N-1))];
  const gain=family==='marble'||family==='brass'?1.1:2.2;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const i=(y*N+x)*4,dx=(at(x-1,y)-at(x+1,y))*gain,dy=(at(x,y+1)-at(x,y-1))*gain,l=Math.hypot(dx,dy,1);
    n.data[i]=128+127*dx/l;n.data[i+1]=128+127*dy/l;n.data[i+2]=128+127/l;n.data[i+3]=255;
  }
  nx.putImageData(n,0,0);const pair={map:texture(c),normalMap:texture(nc,true)};cache.set(key,pair);return pair;
}
function ripple(){
  if(cache.has('ripple'))return cache.get('ripple');
  const c=makeCanvas(),cx=c.getContext('2d'),im=cx.createImageData(N,N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const u=x/N,v=y/N,s=Math.PI*2,flow=field(u,v,5,48)*1.4;
    const a=s*(u*5+v*9)+flow,b=s*(u*11-v*4)+flow*.74,c=s*(u*7-v*7)+flow*.63;
    const dx=.14*Math.cos(a)+.19*Math.cos(b)+.17*Math.cos(c),dy=.14*Math.cos(a)-.14*Math.cos(b)-.14*Math.cos(c),l=Math.hypot(dx,dy,1),i=(y*N+x)*4;
    im.data[i]=128+127*dx/l;im.data[i+1]=128+127*dy/l;im.data[i+2]=128+127/l;im.data[i+3]=255;
  }cx.putImageData(im,0,0);const t=texture(c,true);cache.set('ripple',t);return t;
}
// Shared opaque mineral atlas: dark amethyst roots, warm prismatic tips,
// and fine inclusion bands. No downloaded image or extra draw pass.
function moonCrystalTexture(){
  if(cache.has('moonCrystal'))return cache.get('moonCrystal');
  const c=makeCanvas(),ctx=c.getContext('2d'),img=ctx.createImageData(N,N);
  const root=rgb(0x261831),body=rgb(0x9f57c3),tip=rgb(0xf9c789),vein=rgb(0xf9debd);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const u=x/N,v=1-y/(N-1),noise=cloud(u,v,63),warp=field(u,v,7,39);
    const height=clamp(v+.12*(noise-.5)),plume=smooth(clamp((height-.27)/.59));
    const band=1-Math.abs(Math.sin((v*9+u*6+warp*.85+noise*.4)*Math.PI));
    const seam=(1-Math.abs(Math.cos((u*14+.5*Math.sin(v*10)+.46*warp)*Math.PI)))**24;
    const grit=field(u,v,53,33), glow=(band**17)*.40+seam*(.05+.12*plume),foot=smooth(clamp(height*3.2));
    const i=(y*N+x)*4;
    for(let k=0;k<3;k++)img.data[i+k]=clamp(mix(mix(root[k],body[k],foot),tip[k],plume)*(.77+.28*noise+.13*grit)+vein[k]*glow,0,255);
    img.data[i+3]=255;
  }
  ctx.putImageData(img,0,0);const t=texture(c);t.wrapT=THREE.ClampToEdgeWrapping;cache.set('moonCrystal',t);return t;
}
export function arenaFinish(id){
  if(finishes.has(id))return finishes.get(id);
  const gallery=id==='echoGallery';
  const data=gallery?{
    paper:['marble',0xdac5ab,.32,.14],stone:['plaster',0xc5a891,.69,.05],blue:['fossil',0x3f3a58,.79,.06],metal:['brass',0xb58648,.27,.57],ink:['stone',0x372b37,.65,.03],
    ivory:['marble',0xe5d9bf,.27,.10],aged:['plaster',0xbfa384,.62,.03],bronze:['brass',0x815634,.30,.69],
  }:{
    paper:['granite',0x727b70,.86,.04],stone:['granite',0x566b70,.91,.05],blue:['fossil',0x456d75,.86,.025],metal:['stone',0x7a9287,.77,.04],ink:['granite',0x2d4852,.88,.02],
    ivory:['granite',0x9ba28a,.83,.03],aged:['fossil',0x475b4a,.72,.12],bronze:['stone',0x8baa8f,.79,.12],
  };
  const mats={};let k=0;
  for(const [name,[family,color,roughness,metalness]] of Object.entries(data)){
    mats[name]=new THREE.MeshStandardMaterial({...paint(family,color,++k),color:0xffffff,roughness,metalness,side:THREE.DoubleSide,normalScale:new THREE.Vector2(.48,.48)});
  }
  for(const [name,c] of Object.entries(gallery?{light:0xffd68f,glass:0xdf8050,violet:0x8055bd}:{light:0x92e5da,glass:0x4fb6c7,violet:0x8aa4d5})){
    mats[name]=new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:gallery?.19:.27,roughness:.23,metalness:.31,side:THREE.DoubleSide});
  }
  mats.gem=gallery
    ? new THREE.MeshPhysicalMaterial({color:0xeea763,emissive:0x723c10,emissiveIntensity:.30,roughness:.16,metalness:.52,clearcoat:.46,side:THREE.DoubleSide})
    : new THREE.MeshStandardMaterial({map:moonCrystalTexture(),vertexColors:true,roughness:.41,metalness:.16,emissive:0x3e193e,emissiveIntensity:.20,side:THREE.DoubleSide});
  mats.skylight=new THREE.MeshStandardMaterial({color:0x9caebe,emissive:0x687e94,emissiveIntensity:.41,roughness:.34,metalness:.26,side:THREE.DoubleSide});
  mats.ceiling=new THREE.MeshStandardMaterial({...paint('fossil',0x405958,28),emissive:0x16282e,emissiveIntensity:.55,roughness:.89,metalness:.07,normalScale:new THREE.Vector2(.63,.63),side:THREE.DoubleSide});
  mats.water=new THREE.MeshPhysicalMaterial({color:0x28818d,emissive:0x0c465b,emissiveIntensity:.31,roughness:.26,metalness:.36,clearcoat:.24,normalMap:ripple(),normalScale:new THREE.Vector2(.25,.25),transparent:true,opacity:.70,depthWrite:false,side:THREE.DoubleSide});
  mats.ao=new THREE.MeshBasicMaterial({color:gallery?0x343042:0x102838,map:shadowTexture(),transparent:true,opacity:.41,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,side:THREE.DoubleSide});
  for(const [name,color] of [['warmWash',0xf8b775],['coolWash',0xb6a4e4]])mats[name]=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.092,depthWrite:false,side:THREE.DoubleSide});
  finishes.set(id,mats);return mats;
}
function shadowTexture(){
  if(cache.has('shadow'))return cache.get('shadow');
  const c=makeCanvas(),ctx=c.getContext('2d'),g=ctx.createRadialGradient(N/2,N/2,0,N/2,N/2,N/2);
  g.addColorStop(0,'rgba(255,255,255,.92)');g.addColorStop(.32,'rgba(255,255,255,.69)');g.addColorStop(.68,'rgba(255,255,255,.21)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,N,N);
  const t=texture(c);cache.set('shadow',t);return t;
}
// A smooth, bevelled silhouette for stone bases, columns and trim. The
// collision caller keeps the original cylinder; only the displayed mesh changes.
export function bevelCylinder(r0,r1,h,steps=32){
  const e=Math.min(.10,h*.18,Math.max(.035,Math.min(r0,r1)*.12)),p=[
    [0,0],[Math.max(0,r1-e),0],[r1,e],[mix(r1,r0,.23),h*.23],[mix(r1,r0,.76),h*.76],[r0,h-e],[Math.max(0,r0-e),h],[0,h]
  ];
  return new THREE.LatheGeometry(p.map(([x,y])=>new THREE.Vector2(x,y-h/2)),steps);
}
// Seamless irregular limestone. It is bounded by the existing cave walls,
// not by randomly protruding collision volume.
export function detailedRock(x,z,r,height,seed){
  const g=new THREE.CylinderGeometry(r*.62,r,height,30,10),v=g.getAttribute('position'),uv=g.getAttribute('uv');
  for(let i=0;i<v.count;i++){
    const vx=v.getX(i),vy=v.getY(i),vz=v.getZ(i),a=Math.atan2(vz,vx),ty=vy/height+.5;
    const f=1+.20*Math.cos(a*3+seed)+.12*Math.sin(a*5+seed*.7)+.10*Math.sin(a*7+ty*13+seed)+.065*Math.cos(a*11+ty*8);
    const toward=Math.sign(z)||1, nx=vx*f+vy*.085*Math.cos(seed),nz=toward*Math.max(20.98,toward*(z+vz*f+vy*.1*Math.sin(seed)));
    v.setXYZ(i,x+nx,vy+height/2-.65+.26*Math.cos(a*3+seed)*(.36+ty),nz);
    uv.setXY(i,uv.getX(i)*5.5,uv.getY(i)*3.8);
  }
  g.computeVertexNormals();return g;
}
