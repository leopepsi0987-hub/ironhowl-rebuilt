export const isLastHowl=id=>/^last-howl-[124]$/.test(id);
export const BR_WAIT_READY=15, BR_PLANE_SECONDS=30, BR_GLIDE_SECONDS=20;
export const LAST_HOWL_ZONE=Object.freeze([
  {delay:60,shrink:45,dps:1},{delay:45,shrink:35,dps:2},{delay:35,shrink:25,dps:4},{delay:25,shrink:20,dps:7},{delay:20,shrink:20,dps:12},
]);
export const BR_STORM_SECONDS=LAST_HOWL_ZONE.reduce((s,phase)=>s+phase.delay+phase.shrink,0);
export function brTeam(index,size){return index<size?'blue':`e${Math.floor(index/size)}`;}
export function brOutcome(fighters,playerTeam){
  const alive=new Map();
  for(const f of fighters)if(f.alive&&!f.downed)alive.set(f.team,(alive.get(f.team)||0)+1);
  if(alive.size===0)return {kind:'draw',place:null};
  if(!alive.has(playerTeam))return {kind:'loss',place:alive.size+1};
  if(alive.size===1)return {kind:'win',place:1};
  return null;
}
export const ammoLimit=(family)=>family==='pistol'?100:240;
export const LIGHT_ARMOR=50;
