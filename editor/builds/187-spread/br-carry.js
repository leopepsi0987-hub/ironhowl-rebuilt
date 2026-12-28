import { ammoLimit } from './last-howl.js';
// Capacity is still stored in sixths. Approved playlists round ammo per family.
export const BR_CAP = 200 * 6;
const WEIGHTS={wall:42,nade:24,kit:30,gun:60,ammo:1,armor:0};
const entries=p=>Object.values(p.slots||{}).filter(Boolean);
const magazine=(p,family)=>entries(p).reduce((n,w)=>n+(w.ammoType===family?w.ammo:0),0);
export function carryUsed(p,items){
  let n=WEIGHTS.wall*(items.walls||0)+WEIGHTS.kit*(items.kits||0);
  n+=WEIGHTS.nade*Object.values(items.nades||{}).reduce((sum,count)=>sum+count,0);
  if(p.approvedBR){
    n+=180*entries(p).filter(w=>w.def.cls!=='Pistol'&&w.def.cls!=='Melee').length;
    const families=new Set([...Object.keys(p.ammoPool||{}),...entries(p).map(w=>w.ammoType).filter(Boolean)]);
    for(const f of families)n+=60*Math.ceil(((p.ammoPool?.[f]||0)+magazine(p,f))/30);
  }else{
    n+=Object.values(p.ammoPool||{}).reduce((sum,count)=>sum+count,0);
    for(const w of entries(p))n+=gunWeight(w);
  }
  return n;
}
export function carryFit(p,items,kind,count,id){
  const free=BR_CAP-carryUsed(p,items);
  if(p.approvedBR){
    if(kind==='wall')count=Math.min(count,Math.max(0,10-(items.walls||0)));
    if(kind==='armor')return p.armor>0?0:Math.min(count,1);
    if(kind==='ammo'){
      if(!id)return 0;
      const total=(p.ammoPool[id]||0)+magazine(p,id);
      const cap=ammoLimit(id);
      const maxUnits=(Math.floor(free/60)+Math.ceil(total/30))*30;
      return Math.max(0,Math.min(count,cap-total,maxUnits-total));
    }
  }
  return Math.max(0,Math.min(count,Math.floor(free/WEIGHTS[kind])));
}
export function canCarryWeapon(p,items,slot,w){
  if(!p.approvedBR)return carryUsed(p,items)-gunWeight(p.slots[slot])+gunWeight(w)<=BR_CAP;
  const before=Object.fromEntries(Object.keys(p.ammoPool).map(f=>[f,(p.ammoPool[f]||0)+magazine(p,f)]));
  const after={...p,slots:{...p.slots,[slot]:w}};
  const tooMuch=w.ammoType&&(p.ammoPool[w.ammoType]||0)+magazine(after,w.ammoType)>ammoLimit(w.ammoType)&&
    (p.ammoPool[w.ammoType]||0)+magazine(after,w.ammoType)>before[w.ammoType];
  return !tooMuch&&carryUsed(after,items)<=BR_CAP;
}
export const gunWeight=w=>!w||w.id==='fists'?0:WEIGHTS.gun+(w.ammoType?w.ammo:0);
