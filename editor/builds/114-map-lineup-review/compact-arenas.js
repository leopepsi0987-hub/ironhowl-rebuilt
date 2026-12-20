// Two original small-mode arenas. Model and collision are generated together;
// their shapes, surface textures and art are independent of recovered maps.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/utils/BufferGeometryUtils.js';
import { arenaFinish, bevelCylinder, detailedRock } from './compact-arena-art.js';

const specs={
  echoGallery:{label:'ECHO GALLERY',w:52,h:38,sky:0xc4b5d8,light:0xffe2bc,compactLayout:true},
  moonwell:{label:'MOONWELL',w:52,h:42,sky:0x254658,light:0x8acfda,compactLayout:true},
};
export const compactProfiles=specs;
export const COMPACT_KEYS=[];

export function composeCompact(id){
  const {label,w,h}=specs[id],visual=new THREE.Group(),collision=new THREE.Group(),mats=arenaFinish(id),buckets={};
  visual.name=label;
  const hidden=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  function m(g,tag,hit){
    // Three's three primitives all arrive with indices for batching; our
    // custom surfaces use indexed quads as well.
    (buckets[tag]??=[]).push(g);if(hit)collision.add(new THREE.Mesh(g.clone(),hidden));
  }
  function box(tag,x,z,a,b,c,y=0,angle=0,hit=true){
    const g=new THREE.BoxGeometry(a,b,c),uv=g.getAttribute('uv'),dims=[[c,b],[c,b],[a,c],[a,c],[a,b],[a,b]];
    for(let i=0;i<uv.count;i++){const [u,v]=dims[Math.floor(i/4)];uv.setXY(i,uv.getX(i)*u/2,uv.getY(i)*v/2);}
    m(g.rotateY(angle).translate(x,y+b/2,z),tag,hit);
  }
  function cylinder(tag,x,z,y,r0,r1,l,n=10,hit=true){
    if(hit)collision.add(new THREE.Mesh(new THREE.CylinderGeometry(r0,r1,l,n).translate(x,y+l/2,z),hidden));
    const g=bevelCylinder(r0,r1,l,id==='echoGallery'?32:27);
    if(id==='moonwell'&&tag==='stone'&&l>=1.3){
      const q=g.getAttribute('position'),u=g.getAttribute('uv');
      for(let i=0;i<q.count;i++){
        const x1=q.getX(i),y1=q.getY(i),z1=q.getZ(i),a=Math.atan2(z1,x1),t=(y1+l/2)/l;
        const f=.958+.055*Math.cos(a*5+t*8+x)+.037*Math.sin(a*8-t*10+z),blend=Math.sin(Math.PI*t);
        q.setXYZ(i,x1*f,y1+.085*blend*Math.sin(a*4+t*11+x),z1*f);u.setXY(i,u.getX(i)*2.9,u.getY(i)*1.5);
      }
      g.computeVertexNormals();
    }
    m(g.translate(x,y+l/2,z),tag,false);
  }
  function slab(tag,x1,z1,y1,x2,z2,y2,b,hit=true){
    const h=Math.hypot(x2-x1,z2-z1),dx=(z2-z1)*b/(2*h),dz=-(x2-x1)*b/(2*h);
    const g=new THREE.BufferGeometry();g.setIndex([0,2,1,0,3,2]);
    g.setAttribute('position',new THREE.Float32BufferAttribute([x1-dx,y1,z1-dz,x1+dx,y1,z1+dz,x2+dx,y2,z2+dz,x2-dx,y2,z2-dz],3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,b/2,0,b/2,h/2,0,h/2],2));g.computeVertexNormals();m(g,tag,hit);
  }
  function rail(tag,x1,z1,x2,z2,y,t=.18,ht=.67,hit=true){
    const d=Math.hypot(x2-x1,z2-z1),a=-Math.atan2(z2-z1,x2-x1);
    box(tag,(x1+x2)/2,(z1+z2)/2,d,ht,t,y,a,hit);
  }
  function crystal(x,z,y,r,l,a){
    const gallery=id==='echoGallery';
    const p=gallery?[[0,0],[.36,.04],[.58,.18],[.61,.55],[.51,.81],[.28,1.15],[0,1.48]]:[[0,0],[.38,.03],[.51,.12],[.52,.98],[.43,1.15],[.05,1.56],[0,1.58]];
    let g=new THREE.LatheGeometry(p.map(([u,v])=>new THREE.Vector2(u,v-.33)),gallery?28:7);
    const pos=g.getAttribute('position');
    for(let j=0;j<pos.count;j++){
      const u=pos.getX(j),v=pos.getY(j),w=pos.getZ(j),t=Math.atan2(w,u),f=1+.1*Math.cos(t*3+11*x)+.08*Math.cos(t*5+z);
      pos.setXYZ(j,u*f*r*1.6,v*l,w*f*r*1.28);
    }
    if(!gallery){
      g=g.toNonIndexed();g.computeVertexNormals();g.setIndex(Array.from({length:g.getAttribute('position').count},(_,i)=>i));
      const attr=g.getAttribute('position'),colors=[];
      for(let i=0;i<attr.count;i++){
        const at=i-i%3,k=Math.atan2(attr.getZ(at)+attr.getZ(at+1)+attr.getZ(at+2),attr.getX(at)+attr.getX(at+1)+attr.getX(at+2));
        const face=.74+.26*(.5+.5*Math.cos(k*3+.65));colors.push(1,face,Math.min(1,face+.08));
      }
      g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      g.translate(0,l*.33,0).rotateZ(a).translate(x,y-.035,z);m(g,'gem',false);
    }else{
      g.computeVertexNormals();g.rotateZ(a).translate(x,y+l*.62,z);m(g,'gem',false);
      const shimmer=bevelCylinder(r*.57,r*.57,.028,25).translate(x,y-.022,z);m(shimmer,'light',false);
    }
  }
  function shadow(x,z,w,d,y=.028,angle=0){
    const g=new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2).rotateY(angle).translate(x,y,z);m(g,'ao',false);
  }
  function detailBox(tag,x,z,a,b,c,y=0,angle=0){box(tag,x,z,a,b,c,y,angle,false);}
  function galleryBaluster(tag,x,z,y){
    const sleeve=bevelCylinder(.042,.063,.65,8).translate(x,y+.325,z);m(sleeve,tag,false);
    const foot=bevelCylinder(.095,.1,.09,8).translate(x,y+.045,z);m(foot,tag,false);
  }
  function archedFrame(x,z,bottom,w,h,side){
    const jamb=(xx)=>{detailBox('ivory',xx,z,.13,h-1.0,.17,bottom);detailBox('bronze',xx,z-side*.10,.055,h-1.03,.07,bottom);};
    jamb(x-w/2);jamb(x+w/2);
    const bend=h-w*.32, edge=[];
    for(let i=0;i<=20;i++){
      const a=i*Math.PI/20;edge.push([x+w/2*Math.cos(a),bottom+bend+w*.32*Math.sin(a)]);
    }
    for(let i=1;i<edge.length;i++){
      const [x1,y1]=edge[i-1],[x2,y2]=edge[i],dx=x2-x1,dy=y2-y1;
      const g=new THREE.BoxGeometry(Math.hypot(dx,dy)*1.09,.115,.15).rotateZ(Math.atan2(dy,dx)).translate((x1+x2)/2,(y1+y2)/2,z);m(g,'ivory',false);
    }
    detailBox('ivory',x,z,w+.32,.16,.43,bottom-.12);
    for(const xx of [x-w*.23,x,x+w*.23])detailBox('bronze',xx,z-side*.075,.055,h*.70,.075,bottom);
    detailBox('bronze',x,z-side*.1,w,.055,.065,bottom+h*.42);
    detailBox('light',x,z-side*.13,w*.82,.042,.06,bottom+.15);
    for(const xx of [x-w*.36,x-w*.14,x+w*.14,x+w*.36]){
      const rosette=new THREE.RingGeometry(.157,.181,24).translate(xx,bottom+h*.61,z-side*.18);m(rosette,'bronze',false);
    }
  }
  function ring(tag,x,z,y,r,th,ht,n){
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n,b=2*Math.PI*(i+1)/n;
      rail(tag,x+r*Math.cos(a),z+r*Math.sin(a),x+r*Math.cos(b),z+r*Math.sin(b),y,th,ht,false);
    }
  }
  function rockFace(axis,side){
    const width=axis==='z'?56:46,edge=axis==='z'?21.06:26.06,cols=81,rows=22,vertices=[],uv=[],indices=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows,x=width*(u-.5),y=-.76+v*10.8;
      const seam=Math.sin(x*.78+y*.37+side*.53)*.59+Math.cos(x*.47-y*.95)*.19;
      const slab=Math.abs(Math.sin(x*.42+y*.27+side*.73))*.61;
      const bite=Math.cos(x*1.14-y*.6)*Math.sin(y*1.02+x*.25)*.37;
      const offset=edge+.06+Math.max(0,1.16+seam+slab+bite-.68*Math.sin(v*Math.PI));
      const strat=y+.17*Math.sin(x*.67+v*4)+.15*Math.cos(x*.29);
      if(axis==='z')vertices.push(x,strat,side*offset);else vertices.push(side*offset,strat,x);
      uv.push(u*width/4.9,v*3.2+seam*.045);
      if(i&&j){const n=j*(cols+1)+i,p=n-(cols+1);indices.push(n-1,p-1,p,n-1,p,n);}
    }
    const g=new THREE.BufferGeometry();g.setIndex(indices);g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();m(g,'blue',false);
  }
  function cutRock(tag,x,z,r,h,seed){m(detailedRock(x,z,r,h,seed),tag,false);}
  // Visual sockets overlap their parent rock on purpose; no new obstacle.
  // Real cave floor pieces additionally get a flush, soft contact shadow.
  function moonSeat(x,z,y,r,l,a,floor=false){
    const w=r*(floor?.98:.63)+.13,hm=floor?.40+r*.13:.27;
    const foot=new THREE.CylinderGeometry(w*.53,w,hm,7,2),p=foot.getAttribute('position'),uv=foot.getAttribute('uv');
    for(let i=0;i<p.count;i++){
      const px=p.getX(i),py=p.getY(i),pz=p.getZ(i),az=Math.atan2(px,pz);
      const shape=1+.13*Math.cos(az*3+x*.7)+.12*Math.sin(az*5+z*.96);
      p.setXYZ(i,px*shape,py+.055*Math.sin(az*3+x),pz*shape);
      uv.setXY(i,uv.getX(i)*1.6,uv.getY(i)*.90);
    }
    foot.computeVertexNormals();m(foot.translate(x,y+hm*.19,z),'ink',false);
    if(floor)shadow(x,z,w*3.4,w*3.4,y+.018);
    crystal(x,z,y+hm*.43,r,l,a);
  }
  function moonPool(){
    const poly=[[-14,-9.5],[-11.6,-13.4],[-6.9,-12.7],[-2.4,-13.8],[6.4,-12.9],[11.0,-11.1],[14,-7.8],[13.2,-1.2],[14.0,5.6],[11.7,12.9],[6.25,12.5],[.6,13.8],[-6.3,13.0],[-11.3,11.1],[-14.0,6.9],[-12.8,1.8]];
    const shape=new THREE.Shape();shape.moveTo(...poly[0]);for(let i=1;i<poly.length;i++)shape.lineTo(...poly[i]);shape.closePath();
    const g=new THREE.ShapeGeometry(shape);const uv=g.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.19,uv.getY(i)*.19);g.rotateX(Math.PI/2).translate(0,-.49,0);m(g,'water',false);
    for(let j=0;j<poly.length;j++){
      const [x,z]=poly[j],[u,v]=poly[(j+1)%poly.length];
      rail('bronze',x,z,u,v,-.495,.28,.010,false);
    }
  }
  function invisibleBox(x,z,a,b,c){const hit=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),hidden);hit.position.set(x,b/2-1,z);collision.add(hit);}
  function roofPiece(tag,z0,z1){
    const steps=22,pos=[],uv=[],ix=[];
    for(let j=0;j<=steps;j++){
      const z=THREE.MathUtils.lerp(z0,z1,j/steps),y=7.0+4.7*Math.sqrt(Math.max(0,1-(z/19.25)**2));
      pos.push(-26.7,y,z,26.7,y,z);uv.push(0,z*.45,24,z*.45);
      if(j){const n=j*2;ix.push(n-2,n-1,n,n-1,n+1,n);}
    }
    const g=new THREE.BufferGeometry();g.setIndex(ix);g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();m(g,tag,false);
  }
  function roofRib(x,r=.08){
    const pts=[];
    for(let i=0;i<=22;i++){
      const z=-18.9+i*37.8/22,y=6.91+4.7*Math.sqrt(Math.max(0,1-(z/19.25)**2));pts.push(new THREE.Vector3(x,y,z));
    }
    const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),44,r,r>.10?8:5,false);m(g,'bronze',false);
  }
  function endMedallion(x,side){
    for(const [r,t,name] of [[1.86,.076,'aged'],[1.65,.042,'bronze'],[1.45,.025,'ivory']]){
      const g=new THREE.TorusGeometry(r,t,10,64).rotateY(Math.PI/2).translate(x,4.2,0);m(g,name,false);
    }
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      const engraving=new THREE.RingGeometry(.27,.34,20).rotateY(Math.PI/2).translate(x-side*.015,4.2+1.06*Math.sin(a),1.06*Math.cos(a));m(engraving,i%2?'metal':'ivory',false);
    }
    const g=new THREE.CircleGeometry(.77,36).rotateY(Math.PI/2).translate(x-side*.035,4.2,0);m(g,'glass',false);
  }
  function wetPatch(x,z,y,r,d,seed){
    const sh=new THREE.Shape();
    for(let j=0;j<22;j++){
      const a=j*Math.PI/11,k=.8+.14*Math.cos(a*4+seed)+.13*Math.sin(a*7-seed),xx=Math.cos(a)*k*r,zz=Math.sin(a)*k*d;if(j)sh.lineTo(xx,zz);else sh.moveTo(xx,zz);
    }sh.closePath();
    const g=new THREE.ShapeGeometry(sh).rotateX(-Math.PI/2).translate(x,y,z);m(g,'aged',false);
  }
  if(id==='echoGallery'){
    roofPiece('ivory',-19.24,-4.2);roofPiece('ivory',4.2,19.24);
    roofPiece('skylight',-4.2,4.2);
    for(let i=-24;i<=24;i+=4)roofRib(i,i%8===0?.14:.069);
    // Sunlit museum with a curved central exhibit, open lower circuit, and
    // a genuine second lane. Each balcony has a ramp at both ends.
    slab('paper',-27,0,0,27,0,0,39);
    const inlay=new THREE.CircleGeometry(9.5,88).rotateX(-Math.PI/2).translate(0,.016,0);m(inlay,'ivory',false);
    for(const r of [6.75,9.55,12.45]){
      const tile=new THREE.RingGeometry(r-.095,r+.095,96).rotateX(-Math.PI/2).translate(0,.049,0);m(tile,'bronze',false);
    }
    for(const s of [-1,1]){
      for(const z of [-8.4,8.4])rail('bronze',s*9.6,z,s*25.8,z,.017,.082,.008,false);
      for(const x of [14.5,19.3,24.0])for(const z of [-8.4,8.4]){
        const g=new THREE.RingGeometry(.21,.27,24).rotateX(-Math.PI/2).translate(s*x,.026,z);m(g,'bronze',false);
      }
    }
    shadow(0,0,11.4,11.4);
    for(const [name,r] of [['metal',7.35],['blue',8.0]])ring(name,0,0,.058,r,.10,.01,52);
    for(const s of [-1,1]) {
      const z=s*14;
      box('stone',0,z,24,.36,6.4,2.8);
      rail('metal',-12,z-s*3.1,12,z-s*3.1,3.16,.12,.71);
      rail('stone',-12,z+s*3.15,12,z+s*3.15,3.16,.17,.75);
      rail('ivory',-12,z-s*3.10,12,z-s*3.10,3.79,.22,.08,false);
      rail('bronze',-12,z-s*3.08,12,z-s*3.08,3.87,.17,.075,false);
      rail('aged',-12,z-s*3.12,12,z-s*3.12,2.73,.32,.09,false);
      rail('ivory',-12,z-s*3.09,12,z-s*3.09,3.36,.19,.09,false);
      for(let x=-11.55;x<=11.55;x+=.82)galleryBaluster('bronze',x,z-s*3.215,3.15);
      slab('paper',s*22,z,0,s*12,z,3.16,5.4);
      slab('paper',-s*12,z,3.16,-s*22,z,0,5.4);
      // Four sculptural supports per side stay off the center walkways.
      for(const x of [-10,-3.6,3.6,10]){
        cylinder('paper',x,z+s*2.7,0,.49,.72,3.04,12);
        cylinder('metal',x,z+s*2.7,2.86,.74,.58,.28,12,true);
        shadow(x,z+s*2.7,2.5,2.5);
        for(const yy of [.19,.39,2.71]){
          const crown=bevelCylinder(.64,.64,.065,28).translate(x,yy,z+s*2.7);m(crown,'bronze',false);
        }
        // Vertical white stone reeds sit against the original column.
        for(let n=0;n<14;n++){
          const a=n*Math.PI/7;detailBox('ivory',x+Math.cos(a)*.512,z+s*2.7+Math.sin(a)*.512,.049,2.46,.059,.40,a);
        }
      }
      // Big side walls with light frames and triangular stained-glass inserts.
      box('blue',0,s*19.6,54,6.9,1.05,0,0,false);
      box('paper',0,s*19.0,54,.23,.5,4.65,0,false);
      for(const x of [-17,-8.5,0,8.5,17]){
        box('stone',x,s*18.93,4.4,3.85,.18,2.18,0,false);
        box('ink',x,s*18.79,3.9,3.39,.1,2.42,0,false);
        for(let j=-1;j<=1;j++)box(j===0?'glass':'violet',x+j*1.16,s*18.72,.95,2.6-j*j*.48,.06,2.74,0,false);
        archedFrame(x,s*18.55,2.56,3.5,3.33,s);
        box('light',x,s*18.66,3.55,.06,.03,3.48,0,false);
        // Light from each window falls across the gallery floor as a subtle stained-glass wash.
        for(let j=-1;j<=1;j++){
          const g=new THREE.PlaneGeometry(.78,2.5).rotateX(-Math.PI/2).rotateY(s*.35).translate(x+j*.88,.019,s*10.3);
          m(g,j===0?'warmWash':'coolWash',false);
        }
        cylinder('paper',x,s*18.3,0,.32,.4,6.8,10);
      }
      // Open arches and a perimeter roof frame keep the sky overhead.
      for(const x of [-18,-9,0,9,18])box('paper',x,s*11.75,.52,.28,15,6.7,0,false);
      box('metal',0,s*4.23,50,.18,.31,6.63,0,false);
      box('stone',0,s*17.65,54,.42,2.8,7.0,0,false);
      box('ink',0,s*15.6,53,.22,7.15,7.19,0,false);
      for(const x of [-18,0,18])box('light',x,s*13.7,2.2,.06,1.1,7.10,0,false);
      cylinder('stone',s*11.1,-s*5.4,0,1.4,2.05,1.25,12);
      shadow(s*11.1,-s*5.4,5.4,5.4);shadow(s*14.5,s*5.6,4.7,4.7);
      cylinder('stone',s*14.5,s*5.6,0,1.35,1.75,1.11,12);
      crystal(s*14.5,s*5.6,1.34,.68,.78,s*.22);
    }
    // Stagger full-height exhibit walls around the open sculpture court.
    // Break the long floor lanes at head height without fencing off the ring.
    for(const side of [-1,1])for(const [u,v,a,h] of [[6.25,4.75,.20,2.72],[7.30,-5.35,-.22,2.92]]){
      const x=side*u,z=side*v,cs=Math.cos(a),sn=Math.sin(a),len=4.95;
      const plate=(tag,xx,zz,w,t,d,y,hit=false)=>box(tag,x+cs*xx+sn*zz,z-sn*xx+cs*zz,w,t,d,y,a,hit);
      plate('stone',0,0,.91,h,len,0,true);
      plate('aged',0,0,1.05,.17,len+.09,.015);
      plate('ivory',0,0,1.06,.18,len+.10,h-.045);
      for(const face of [-1,1]){
        plate('ivory',face*.466,0,.05,h-.61,len-.56,.32);
        for(const k of [-1,1]){
          plate('bronze',face*.498,k*(len*.5-.33),.054,h-.53,.063,.29);
          plate('bronze',face*.499,0,.05,.061,len-.60,k>0?h-.24:.28);
          plate('aged',face*.48,k*(len*.5-.09),.15,h-.24,.16,.16);
        }
        plate('violet',face*.501,0,.04,h-1.02,1.19,.49);
        for(let q=-2;q<=2;q++)plate('metal',face*.529,q*.192,.035,h-1.20,.029,.58);
        plate('bronze',face*.534,0,.054,.050,1.32,h*.53);
      }
      shadow(x,z,2.15,len+1.0,.056,a);
    }
    // The center drum and its surrounding openings still connect the floor lanes.
    cylinder('blue',0,0,0,3.07,3.68,1.03,22);
    cylinder('stone',0,0,1.03,2.33,2.82,1.77,18);
    ring('metal',0,0,2.72,2.35,.12,.15,24);
    crystal(0,0,2.98,1.6,1.8,.18);
    for(const [r,t,rx,ry,cy,name] of [[1.33,.09,.32,.67,3.92,'bronze'],[1.61,.077,-.62,-.46,3.94,'metal'],[1.05,.066,.54,1.17,3.88,'ivory']]){
      const g=new THREE.TorusGeometry(r,t,14,68);g.rotateX(rx).rotateY(ry).translate(0,cy,0);m(g,name,false);
    }
    for(const [r,y] of [[2.86,1.025],[2.45,2.77],[3.67,.14]]){
      const band=new THREE.TorusGeometry(r,.046,12,76).rotateX(Math.PI/2).translate(0,y,0);m(band,'bronze',false);
    }
    for(let i=0;i<22;i++){
      const a=i*Math.PI/11;detailBox('bronze',2.54*Math.cos(a),2.54*Math.sin(a),.072,1.21,.063,1.36,-a);
    }
    for(const x of [-1.48,1.48])crystal(x,0,2.94,.64,.81,x*.16);
    for(const s of [-1,1]){
      box('blue',s*26.4,0,.9,7.2,39,0,0,false);
      box('aged',s*25.92,0,.2,6.4,13.2,.08,0,false);
      endMedallion(s*25.77,s);
      for(const z of [-8.1,8.1]){
        box('ivory',s*25.75,z,.31,6.07,.62,0,0,false);
        box('bronze',s*25.55,z,.19,.22,.78,5.83,0,false);
      }
      box('metal',s*26.0,0,.13,.15,38,3.3,0,false);
    }
  }else{
    // Limestone grotto: lower flooded floor, raised broken shelf, and two
    // navigable narrow crossings. Nothing uses placed asset-pack props.
    slab('stone',-27,0,-.72,27,0,-.72,43);
    const shell=new THREE.SphereGeometry(1,68,28,0,Math.PI*2,0,Math.PI/2);
    const verts=shell.getAttribute('position'),uv=shell.getAttribute('uv');
    for(let i=0;i<verts.count;i++){
      const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i),phase=Math.atan2(z,x);
      verts.setXYZ(i,x*(38.1+Math.sin(phase*4)*.95),4.5+y*12.4+Math.sin(phase*7+y*12)*.28,z*(30+Math.cos(phase*5)));
      uv.setXY(i,uv.getX(i)*12.7,uv.getY(i)*7.6);
    }shell.computeVertexNormals();m(shell,'ceiling',false);
    moonPool();
    for(const s of [-1,1]){
      // Dry spawn shelves. Broad ramps continue into the walkable basin.
      box('paper',s*20.25,0,13.5,.72,43,-.72);
      for(const [x,z,w,d] of [[24.5,-16.8,2.7,3.2],[17.25,15.65,2.2,2.43],[19.45,8.2,2.04,2.9],[16.5,-8,2.15,1.6],[25.3,9.6,1.19,4.2]])wetPatch(s*x,s*z,.021,w,d,x+z);
      slab('stone',s*13.5,0,0,s*10.1,0,-.72,23.2);
      const z=s*9;
      slab('metal',s*13.5,z,0,s*10,z,.44,4.65);
      box('stone',0,z,20,.25,4.65,.19);
      for(let x=-9.8;x<=9.8;x+=1.28){
        const seam=.027+Math.abs(Math.sin(x*17))*.04;
        detailBox('ink',x,z,seam,.008,4.61,.443,(Math.sin(x*3.7))*.16);
        detailBox('aged',x,z+s*2.10,.94,.13,.27,.438,Math.sin(x)*.06);
        detailBox('ivory',x,z-s*2.10,.91,.15,.25,.438,Math.cos(x)*.08);
      }
      for(const x of [-7.8,-2.3,2.4,7.7])shadow(x,z,2.45,4.94,.451);
      slab('metal',-s*10,z,.44,-s*13.5,z,0,4.65);
      for(const x of [-8,-4,0,4,8])cylinder('blue',x,z,-.72,.48,.86,.94,9);
      rail('metal',s*3,z+s*2.23,s*9.7,z+s*2.23,.44,.23,.65);
      rail('stone',-s*2,z-s*2.24,-s*8.6,z-s*2.24,.44,.28,.72);
      // Perimeter shelves remain a longer alternative to bridges or the basin.
      box('paper',0,s*16.6,28,.72,9,-.72);
      slab('stone',0,s*12.12,0,0,s*10.68,-.72,27.5);
      for(const [x,z,r,j] of [[6.3,15.0,1.7,0],[1.1,17.7,2.35,1],[10.3,18.1,1.7,2],[-15.0,5.0,1.4,3]]){
        cylinder('stone',s*x,s*z,0,r*.60,r,2.38+j*.25,7);
        moonSeat(s*(x+.22),s*z,2.38+j*.25,r*.44,1.21,s*.21);
        moonSeat(s*(x-.45),s*(z+.22),2.38+j*.25,r*.26,.74,-s*.39);
        shadow(s*x,s*z,r*3.1,r*3.1);
      }
      rockFace('z',s);rockFace('x',s);
      for(const [x,l,r,k] of [[-21,6.4,1.1,7],[-11.8,5.1,1.66,3],[-2.5,6.7,1.73,9],[10.2,6.0,1.45,11],[18.6,6.8,1.45,6]]){
        cutRock(k%2?'blue':'stone',s*x,s*22.4,r,l,k);
        moonSeat(s*(x-.27),s*20.30,0,.53+(k%4)*.10,1.23,s*.25,true);
        moonSeat(s*(x+.74),s*19.87,0,.44,.76,-s*.31,true);
      }
      for(const x of [-18,-9,0,9,18])cylinder('stone',x,s*20.3,7.08,1.75,.60,1.85,6,false);
      for(const x of [-8.5,-5.8,5.3,8.3])ring('stone',x,s*4.65,-.47,.78,.081,.012,19);
      moonSeat(s*25.36,s*3,0,1.24,2.25,-s*.15,true);
      moonSeat(s*25.55,-s*3.1,0,.63,1.52,s*.18,true);
    }
    cylinder('blue',0,0,-.72,2.3,3.1,2.45,8);
    moonSeat(0,0,1.73,1.40,2.14,-.20);
    moonSeat(-1.35,1.16,1.73,.72,1.20,.32);
    moonSeat(1.48,-.84,1.73,.62,1.34,-.44);
    moonSeat(-.90,-1.16,1.73,.53,1.14,-.36);
    moonSeat(1.01,1.29,1.73,.46,1.49,.32);
    shadow(0,0,8.4,8.4,-.467);
    for(const [x,z,side] of [[-7,3,-1],[6,-3,1],[-12.5,1,-1],[12.2,.4,1]]){
      for(let j=0;j<5;j++){
        const yy=(j%2)?-.34:-.42,a=(j-2)*.25;
        const strip=new THREE.TorusGeometry(.67+j*.14,.016,7,26,Math.PI*.82).rotateX(-Math.PI/2).rotateY(a+side).translate(x,yy,z);
        m(strip,'light',false);
      }
    }
  }
  // Sheltered starts: a tall solid screen separates each spawn lane from the
  // center, with a way out around either end. Both rooms use 180° symmetry.
  const startX=21.45;
  for(const side of [-1,1]){
    const x=side*17.55;
    if(id==='echoGallery'){
      box('ivory',x,0,1.45,2.73,9.10);
      for(const a of [-1,1]){
        detailBox('aged',x+a*.738,0,.04,.30,9.1,.04);
        detailBox('bronze',x+a*.745,0,.047,.078,9.1,.36);
        for(const z of [-3.05,0,3.05]){
          detailBox('stone',x+a*.735,z,.052,1.68,2.62,.64);
          detailBox('bronze',x+a*.763,z,.046,.06,2.48,2.30);
          detailBox('ivory',x+a*.775,z,.082,1.75,.17,.61);
        }
      }
      detailBox('stone',x,0,1.59,.19,9.18,2.69);
    }else{
      box('blue',x,0,1.52,2.84,9.10);
      for(let i=0;i<7;i++){
        const z=(i-3)*1.24*side;
        cutRock(i%3?'stone':'blue',x+.52*side,z,.5+.10*Math.cos(i),2.96+.30*Math.sin(i*4),17+i);
        cutRock(i%2?'blue':'stone',x-.48*side,z,.54+.1*Math.sin(i),2.88+.30*Math.cos(i*4),25+i);
      }
      moonSeat(x,side*2.9,2.64,.41,.50,side*.16);
      moonSeat(x,-side*2.8,2.61,.30,.34,-side*.20);
    }
  }
  for(const side of [-1,1]){
    invisibleBox(0,side*(h/2+.7),w+3,10,1.4);
    invisibleBox(side*(w/2+.7),0,1.4,10,h+3);
    const pad=new THREE.Mesh(new THREE.PlaneGeometry(6.5,18).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:side===-1?0x64a8ee:0xdd7d91,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide}));
    pad.position.set(side*(w/2-5.8),.036,0);visual.add(pad);
  }
  for(const [tag,geos] of Object.entries(buckets)){
    if(!geos.length)continue;
    const merged=mergeGeometries(geos), mesh=new THREE.Mesh(merged,mats[tag]);
    if(tag==='water')mesh.renderOrder=1;
    if(tag==='ao')mesh.renderOrder=2;
    visual.add(mesh);for(const g of geos)g.dispose();
  }
  const lane=side=>[2.15,-2.15].map(z=>new THREE.Vector3(side*startX,0,side*z));
  const protectedStart={spawns:{blue:lane(-1),red:lane(1)},
    // Bot headings use +Z as forward; the player camera uses the inverse.
    heading:{blue:0,red:Math.PI}};
  return {visual,collision,protectedStart};
}
