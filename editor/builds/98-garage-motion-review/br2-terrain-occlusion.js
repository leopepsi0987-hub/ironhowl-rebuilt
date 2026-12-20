// Conservative proof for the existing opaque, upward-facing New Island heightfield.
// No depth queries, triangle removal, gameplay bounds, distance cuts or previous-frame reliance.
const MIN=-1000,SIDE=2000,TILE=16,N=SIDE/TILE,F=[.07,.13,.22,.33,.45,.57,.68,.78,.88,.94],PAD=.06,MARGIN=.45;
export function makeTerrainOcclusion(land) {
 const geometry=land?.geometry,p=geometry?.attributes.position,ix=geometry?.index,mat=land?.material,M=land?.matrixWorld;
 if(!p||!ix||p.count!==148225||ix.count!==884736||!M||Array.isArray(mat)||!mat||mat.transparent||mat.opacity!==1||mat.alphaTest||!mat.depthTest||!mat.depthWrite||mat.side!==0||geometry.morphAttributes.position?.length)return null;
 const m=M.elements, miny=new Float64Array(N*N);miny.fill(Infinity);
 // The authored terrain node is axis-aligned uniform scale; otherwise do not infer a heightfield.
 if(m.some((v,i)=>!Number.isFinite(v)||([0,5,10].includes(i)?v!==1000:([13,15].includes(i)?false:v!==0)))||m[15]!==1)return null;
 const size=p.count,x=new Float64Array(size),y=new Float64Array(size),z=new Float64Array(size);
 for(let i=0;i<size;i++){x[i]=p.getX(i)*1000;y[i]=p.getY(i)*1000+m[13];z[i]=p.getZ(i)*1000;}
 // Reject corrupt or edited terrain even if its total counts still look plausible.
 const xs=[...new Set(x)].sort((a,b)=>a-b),zs=[...new Set(z)].sort((a,b)=>a-b),L=385;
 if(xs.length!==L||zs.length!==L||xs[0]!==MIN||zs[0]!==MIN||xs[L-1]!==MIN+SIDE||zs[L-1]!==MIN+SIDE)return null;
 const xi=new Map(xs.map((v,i)=>[v,i])),zi=new Map(zs.map((v,i)=>[v,i]));
 const seenV=new Uint8Array(size),u=new Uint16Array(size),v=new Uint16Array(size),pair=new Uint8Array((L-1)*(L-1));
 for(let i=0;i<size;i++){u[i]=xi.get(x[i]);v[i]=zi.get(z[i]);const k=u[i]*L+v[i];if(seenV[k])return null;seenV[k]=1;}

 const bin=v=>Math.min(N-1,Math.max(0,Math.floor((v-MIN)/TILE)));
 // Every full triangle that touches a bin charges its minimum height to the whole bin.
 // Charging some additional AABB corners is conservative and makes proofs harder, not easier.
 for(let s=0;s<ix.count;s+=3){const a=ix.getX(s),b=ix.getX(s+1),c=ix.getX(s+2),minimum=Math.min(y[a],y[b],y[c]);
  if(!Number.isFinite(minimum)||!((z[b]-z[a])*(x[c]-x[a])-(x[b]-x[a])*(z[c]-z[a])>0))return null;
  const ax=Math.min(u[a],u[b],u[c]),az=Math.min(v[a],v[b],v[c]);
  if(Math.max(u[a],u[b],u[c])!==ax+1||Math.max(v[a],v[b],v[c])!==az+1)return null;
  const mask=(1<<((u[a]-ax)*2+v[a]-az))|(1<<((u[b]-ax)*2+v[b]-az))|(1<<((u[c]-ax)*2+v[c]-az));
  const k=ax*(L-1)+az,prior=pair[k];
  if(prior===255||!(mask===7||mask===14||mask===11||mask===13))return null;
  if(prior){if((prior^mask)!==9&&(prior^mask)!==6)return null;pair[k]=255;}else pair[k]=mask;
  const u0=bin(Math.min(x[a],x[b],x[c])),u1=bin(Math.max(x[a],x[b],x[c])),v0=bin(Math.min(z[a],z[b],z[c])),v1=bin(Math.max(z[a],z[b],z[c]));
  if(u1-u0>1||v1-v0>1)return null;
  for(let u=u0;u<=u1;u++)for(let v=v0;v<=v1;v++){const k=u*N+v;if(minimum<miny[k])miny[k]=minimum;}
 }
 if(pair.some(v=>v!==255)||miny.some(v=>!Number.isFinite(v)))return null;
 const init=M.clone(),pv=p.version??p.data?.version,iv=ix.version;
 function proof(ex,ey,ez,enx,eny,enz,axisLo,axisHi,otherLo,otherHi,top,axis){
  const e0=axis?ez:ex,e1=axis?enz:enx,n0=axis?ex:ez,n1=axis?enx:enz,l=axisLo-PAD,h=axisHi+PAD,o0=otherLo-PAD,o1=otherHi+PAD;
  const near=e1<l?l-e1:e0>h?e0-h:0;
  if(near<=27)return false;
  const plus=e1<l;
  for(const fraction of F){
   const d=near*fraction;if(d<=8)continue;
   const at=plus?e1+d:e0-d;if(at<=MIN+PAD||at>=MIN+SIDE-PAD)continue;
   // For all combinations of eye and target positions along this axis, compute an enclosing
   // interval of ray interpolation weights at the *same* witness plane.
   const a=(at-e0)/(l-e0),b=(at-e0)/(h-e0),c=(at-e1)/(l-e1),d2=(at-e1)/(h-e1);
   const f0=Math.min(a,b,c,d2),f1=Math.max(a,b,c,d2);
   if(f0<=0||f1>=1)continue;
   const p0=Math.min(n0+(o0-n0)*f0,n0+(o0-n0)*f1)-PAD,p1=Math.max(n1+(o1-n1)*f0,n1+(o1-n1)*f1)+PAD;
   if(p0<=MIN+PAD||p1>=MIN+SIDE-PAD)continue;
   const maxt=Math.max(eny+(top+PAD-eny)*f0,eny+(top+PAD-eny)*f1)+MARGIN,u=bin(at),v0=bin(p0),v1=bin(p1);
   let ok=true;for(let v=v0;v<=v1;v++){if(miny[axis?v*N+u:u*N+v]<=maxt){ok=false;break;}}
   if(ok)return true;
  }
  return false;
 }
 let lx,ly,lz,hx,hy,hz,cellVersion=0;const result=new WeakMap();
 return {valid(){const m=land.material;return land.matrixWorld.equals(init)&&land.geometry===geometry&&land.geometry.attributes.position===p&&(p.version??p.data?.version)===pv&&land.geometry.index===ix&&ix.version===iv&&!m.transparent&&m.opacity===1&&m.depthWrite&&m.depthTest&&!m.alphaTest&&!m.wireframe&&m.side===0;}, hidden(eye,box){
  // A proof covers the entire camera-position box, never a previously drawn frame.
  const x=Math.floor(eye.x/2)*2,y=Math.floor(eye.y),z=Math.floor(eye.z/2)*2;
  if(x!==lx||y!==ly||z!==lz){lx=x;ly=y;lz=z;hx=lx+2;hy=ly+1;hz=lz+2;cellVersion++;}
  const last=result.get(box);if(last?.version===cellVersion)return last.ok;
  const {min,max}=box;const ok=proof(lx,ly,lz,hx,hy,hz,min.x,max.x,min.z,max.z,max.y,0)||proof(lx,ly,lz,hx,hy,hz,min.z,max.z,min.x,max.x,max.y,1);result.set(box,{version:cellVersion,ok});return ok;
 }};
}
