// Live Build 125 car skins (muse2, Dec 23): the Dec 22 pack, 10 skins per
// car x 4 cars (corvette/gtr/monster/truck70), wired behind menu selection.
// Textures are procedural canvas patterns from each skin's base/accent/
// pattern: the 512x512 PNG pack is NOT KTX2 and binary files cannot ride
// the UTF-8-only GitHub connector, so real textures still need the binary
// route + ETC1S KTX2 encode before they replace these. 0 download bytes,
// ~1.3 MB VRAM per equipped skin (512 RGBA + mips), lazy: only the selected
// skin's texture is ever built. No atlas, no text/logos.
// Paint allowlist proven against the real GLBs (Dec 21, PR #44 reviews):
// default KEEP, node AND material slot must both match, so glass, tyres,
// rims, lights, chrome, interior, plate, badges and trim stay stock:
//  corvette material CM_CarPaint_Max1 (19 prims); gtr parent *_carpaint +
//  Material.001 (4); truck70 body/hood/doors parents + Material/Material2
//  (5); monster material DrawCall_1Shape (1 body shell).
import * as THREE from 'three';
export const CAR_SKINS_BY_CAR = {
  corvette: [
    { id:'vette-01-midnight-flake', name:'MIDNIGHT FLAKE', finish:'metallic flake', pattern:'flake', base:'#101318', accent:'#3a4356', roughness:0.32, metallic:0.65 },
    { id:'vette-02-crimson-carbon', name:'CRIMSON CARBON', finish:'carbon weave', pattern:'carbon', base:'#6d1019', accent:'#1a1a1e', roughness:0.38, metallic:0.45 },
    { id:'vette-03-arctic-stripe', name:'ARCTIC STRIPE', finish:'gloss stripe', pattern:'stripes', base:'#dfe6ea', accent:'#1d4e79', roughness:0.28, metallic:0.35 },
    { id:'vette-04-solar-gold', name:'SOLAR GOLD', finish:'metallic flake', pattern:'flake', base:'#a87b14', accent:'#ffe9a8', roughness:0.3, metallic:0.8 },
    { id:'vette-05-violet-hex', name:'VIOLET HEX', finish:'satin hex', pattern:'hex', base:'#2c1e4f', accent:'#7a5fc0', roughness:0.42, metallic:0.4 },
    { id:'vette-06-racing-green', name:'RACING GREEN', finish:'gloss band', pattern:'band', base:'#0e3d2c', accent:'#c8b26a', roughness:0.3, metallic:0.4 },
    { id:'vette-07-ice-crack', name:'ICE CRACK', finish:'pearl crack', pattern:'cracks', base:'#8fc3dd', accent:'#eef9ff', roughness:0.26, metallic:0.3 },
    { id:'vette-08-ember-topo', name:'EMBER TOPO', finish:'satin topo', pattern:'topo', base:'#38150e', accent:'#e06a2d', roughness:0.45, metallic:0.35 },
    { id:'vette-09-gunmetal-brushed', name:'GUNMETAL BRUSHED', finish:'brushed metal', pattern:'brushed', base:'#2b2f36', accent:'#8b95a3', roughness:0.4, metallic:0.85 },
    { id:'vette-10-magenta-dusk', name:'MAGENTA DUSK', finish:'metallic flake', pattern:'flake', base:'#4a1030', accent:'#d14d8f', roughness:0.33, metallic:0.6 },
  ],
  gtr: [
    { id:'gtr-01-stealth-carbon', name:'STEALTH CARBON', finish:'carbon weave', pattern:'carbon', base:'#15171a', accent:'#333a44', roughness:0.4, metallic:0.5 },
    { id:'gtr-02-nismo-red', name:'NISMO RED', finish:'gloss band', pattern:'band', base:'#8f1220', accent:'#e8e8e8', roughness:0.27, metallic:0.35 },
    { id:'gtr-03-electric-blue', name:'ELECTRIC BLUE', finish:'metallic flake', pattern:'flake', base:'#123f7d', accent:'#5fb2ff', roughness:0.3, metallic:0.65 },
    { id:'gtr-04-desert-camo', name:'DESERT CAMO', finish:'matte camo', pattern:'camo', base:'#8a6f4a', accent:'#4c3b26', roughness:0.62, metallic:0.1 },
    { id:'gtr-05-pearl-white', name:'PEARL WHITE', finish:'pearl flake', pattern:'flake', base:'#e6e2d8', accent:'#b9c4cc', roughness:0.24, metallic:0.45 },
    { id:'gtr-06-toxic-hex', name:'TOXIC HEX', finish:'satin hex', pattern:'hex', base:'#17351f', accent:'#57d977', roughness:0.44, metallic:0.35 },
    { id:'gtr-07-sunset-stripe', name:'SUNSET STRIPE', finish:'gloss stripe', pattern:'stripes', base:'#2a1638', accent:'#e86a2d', roughness:0.3, metallic:0.4 },
    { id:'gtr-08-frost-crack', name:'FROST CRACK', finish:'pearl crack', pattern:'cracks', base:'#a8c8d8', accent:'#ffffff', roughness:0.28, metallic:0.3 },
    { id:'gtr-09-bronze-brushed', name:'BRONZE BRUSHED', finish:'brushed metal', pattern:'brushed', base:'#5c3d22', accent:'#c9975a', roughness:0.42, metallic:0.85 },
    { id:'gtr-10-urban-camo', name:'URBAN CAMO', finish:'matte camo', pattern:'camo', base:'#3c4148', accent:'#14171c', roughness:0.6, metallic:0.15 },
  ],
  monster: [
    { id:'monster-01-swamp-camo', name:'SWAMP CAMO', finish:'matte camo', pattern:'camo', base:'#2e3d24', accent:'#141f10', roughness:0.68, metallic:0.05 },
    { id:'monster-02-lava-crack', name:'LAVA CRACK', finish:'satin crack', pattern:'cracks', base:'#1c1210', accent:'#ff5a1f', roughness:0.5, metallic:0.2 },
    { id:'monster-03-mud-topo', name:'MUD TOPO', finish:'matte topo', pattern:'topo', base:'#4a3620', accent:'#8a6a3d', roughness:0.66, metallic:0.05 },
    { id:'monster-04-volt-hex', name:'VOLT HEX', finish:'satin hex', pattern:'hex', base:'#1a1d12', accent:'#c6e02d', roughness:0.48, metallic:0.3 },
    { id:'monster-05-ice-crush', name:'ICE CRUSH', finish:'pearl crack', pattern:'cracks', base:'#7fb0c9', accent:'#eaf7ff', roughness:0.38, metallic:0.25 },
    { id:'monster-06-rust-patina', name:'RUST PATINA', finish:'patina', pattern:'patina', base:'#4d2c1a', accent:'#a85f2d', roughness:0.72, metallic:0.15 },
    { id:'monster-07-night-stripe', name:'NIGHT STRIPE', finish:'gloss stripe', pattern:'stripes', base:'#10131c', accent:'#e0b13d', roughness:0.4, metallic:0.4 },
    { id:'monster-08-jungle-band', name:'JUNGLE BAND', finish:'matte band', pattern:'band', base:'#173d2a', accent:'#d8c84a', roughness:0.6, metallic:0.1 },
    { id:'monster-09-steel-diamond', name:'STEEL DIAMOND', finish:'diamond plate', pattern:'diamond', base:'#33383f', accent:'#9aa4ae', roughness:0.46, metallic:0.8 },
    { id:'monster-10-blood-moon', name:'BLOOD MOON', finish:'metallic flake', pattern:'flake', base:'#3d0d14', accent:'#c22e3d', roughness:0.42, metallic:0.55 },
  ],
  truck70: [
    { id:'truck-01-olive-camo', name:'OLIVE CAMO', finish:'matte camo', pattern:'camo', base:'#454d33', accent:'#242a1a', roughness:0.66, metallic:0.08 },
    { id:'truck-02-cream-two-tone', name:'CREAM TWO TONE', finish:'gloss band', pattern:'band', base:'#d8cdb4', accent:'#7a3b22', roughness:0.38, metallic:0.25 },
    { id:'truck-03-faded-teal', name:'FADED TEAL', finish:'patina', pattern:'patina', base:'#2d5a5e', accent:'#8fb5ae', roughness:0.58, metallic:0.2 },
    { id:'truck-04-rust-barn', name:'RUST BARN', finish:'patina', pattern:'patina', base:'#5e2a1c', accent:'#b06a35', roughness:0.74, metallic:0.1 },
    { id:'truck-05-desert-stripe', name:'DESERT STRIPE', finish:'matte stripe', pattern:'stripes', base:'#b08d57', accent:'#5c4326', roughness:0.6, metallic:0.1 },
    { id:'truck-06-navy-flake', name:'NAVY FLAKE', finish:'metallic flake', pattern:'flake', base:'#16283f', accent:'#4d7fae', roughness:0.4, metallic:0.55 },
    { id:'truck-07-forest-topo', name:'FOREST TOPO', finish:'matte topo', pattern:'topo', base:'#22391f', accent:'#5d7d4a', roughness:0.64, metallic:0.08 },
    { id:'truck-08-charcoal-diamond', name:'CHARCOAL DIAMOND', finish:'diamond plate', pattern:'diamond', base:'#23262b', accent:'#6d767f', roughness:0.52, metallic:0.7 },
    { id:'truck-09-sand-camo', name:'SAND CAMO', finish:'matte camo', pattern:'camo', base:'#b39b6d', accent:'#7d6440', roughness:0.68, metallic:0.05 },
    { id:'truck-10-cherry-gloss', name:'CHERRY GLOSS', finish:'gloss flake', pattern:'flake', base:'#5e0f18', accent:'#d95d6a', roughness:0.3, metallic:0.5 },
  ],
};
const SAVE_KEY='ih_car_skins';
export function selectedCarSkin(carId){
  try{const s=JSON.parse(localStorage.getItem(SAVE_KEY)||'{}');return CAR_SKINS_BY_CAR[carId]?.some(k=>k.id===s[carId])?s[carId]:null;}catch(e){return null;}
}
export function setCarSkin(carId,skinId){
  try{const s=JSON.parse(localStorage.getItem(SAVE_KEY)||'{}');if(skinId)s[carId]=skinId;else delete s[carId];localStorage.setItem(SAVE_KEY,JSON.stringify(s));return true;}catch(e){return false;}
}
const texCache=new Map();
function skinTexture(skin){
  if(texCache.has(skin.id))return texCache.get(skin.id);
  const c=document.createElement('canvas');c.width=c.height=512;
  const x=c.getContext('2d');x.scale(.5,.5); // patterns drawn in 1024 space
  x.fillStyle=skin.base;x.fillRect(0,0,1024,1024);
  x.fillStyle=skin.accent;x.strokeStyle=skin.accent;
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  if(skin.pattern==='stripes'||skin.pattern==='band'){for(let i=-2;i<10;i++){x.save();x.translate(i*160,0);x.rotate(.5);x.globalAlpha=.55;x.fillRect(0,-300,54,1700);x.restore();}}
  else if(skin.pattern==='carbon'){x.globalAlpha=.5;for(let r=0;r<32;r++)for(let q=0;q<32;q++)if((r+q)%2)x.fillRect(q*32,r*32,32,16);}
  else if(skin.pattern==='camo'||skin.pattern==='patina'||skin.pattern==='topo'){x.globalAlpha=.6;for(let i=0;i<90;i++){x.beginPath();x.ellipse(rnd()*1024,rnd()*1024,40+rnd()*130,24+rnd()*70,rnd()*3,0,7);x.fill();}}
  else if(skin.pattern==='hex'||skin.pattern==='diamond'){x.globalAlpha=.45;for(let r=0;r<16;r++)for(let q=0;q<16;q++){x.beginPath();x.arc(q*64+(r%2)*32,r*64,20,0,7);x.fill();}}
  else if(skin.pattern==='brushed'){x.globalAlpha=.35;for(let i=0;i<220;i++){x.fillRect(0,rnd()*1024,1024,2);}}
  else if(skin.pattern==='flake'){x.globalAlpha=.8;for(let i=0;i<900;i++)x.fillRect(rnd()*1024,rnd()*1024,4,4);}
  else{x.globalAlpha=.8;x.lineWidth=5;for(let i=0;i<46;i++){let px=rnd()*1024,py=rnd()*1024;x.beginPath();x.moveTo(px,py);for(let s=0;s<6;s++){px+=(rnd()-.5)*260;py+=(rnd()-.5)*260;x.lineTo(px,py);}x.stroke();}}
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  texCache.set(skin.id,t);return t;
}
const KEEP_MAT=/glass|window|tire|tyre|wheel|rim|light|lamp|chrome|mirror|interior|seat|grille|exhaust|plate|badge|emblem|trim/i;
export function isCarPaintSlot(o,m){
  if(!m||KEEP_MAT.test(m.name||''))return false;
  const parent=o.parent?.name||'';
  if(/carpaint/i.test(m.name||''))return true;                    // corvette
  if(m.name==='DrawCall_1Shape')return true;                      // monster body
  if(/(^|_)carpaint$/i.test(parent)&&m.name==='Material.001')return true; // gtr
  if(/^(body|hood|frontdoors|passdoors|backdoor)_low/i.test(parent)&&(m.name==='Material'||m.name==='Material2'))return true; // truck70
  return false;
}
// Painted clones cached per (stock material, skin); stock remembered per
// mesh, so switching skins leaks no clones and skinId null restores stock.
const paintCache=new WeakMap();
function paintedClone(stock,skin,tex){
  let bySkin=paintCache.get(stock);
  if(!bySkin){bySkin=new Map();paintCache.set(stock,bySkin);}
  if(bySkin.has(skin.id))return bySkin.get(skin.id);
  const n=stock.clone();n.map=tex;
  if(n.color)n.color.set('#ffffff');
  if(n.emissive)n.emissive.set('#000000'); // truck70 body atlas is emissive-white
  if('roughness' in n)n.roughness=skin.roughness;
  if('metalness' in n)n.metalness=skin.metallic;
  n.transparent=false;n.opacity=1;n.needsUpdate=true;
  bySkin.set(skin.id,n);return n;
}
export function applyCarSkin(root,carId,skinId=selectedCarSkin(carId)){
  if(!root)return 0;
  const skin=CAR_SKINS_BY_CAR[carId]?.find(k=>k.id===skinId)||null;
  const tex=skin?skinTexture(skin):null;let painted=0;
  root.traverse(o=>{
    if(!o.isMesh)return;
    o.userData.ihStockMaterial??=o.material;
    const stock=o.userData.ihStockMaterial;
    const paint=m=>{if(!skin||!isCarPaintSlot(o,m))return m;painted++;return paintedClone(m,skin,tex);};
    o.material=Array.isArray(stock)?stock.map(paint):paint(stock);
  });
  return painted;
}
