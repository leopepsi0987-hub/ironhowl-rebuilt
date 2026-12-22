export const CLASH='clash-squad-4';
export const isLone=id=>id==='lone-wolf-1'||id==='lone-wolf-2';
export const isArena=id=>isLone(id)||id===CLASH;
export const LONE_WEAPONS=Object.freeze(['ak47','m4a1','mp40','m1014']);
export const CLASH_GOODS=Object.freeze([
  {id:'mp40',price:500,category:'SMG'}, {id:'ump',price:500,category:'SMG'},
  {id:'m1014',price:650,category:'Shotgun'}, {id:'spas12',price:650,category:'Shotgun'},
  {id:'ak47',price:850,category:'Rifle'}, {id:'m4a1',price:850,category:'Rifle'}, {id:'scar',price:850,category:'Rifle'},
  {id:'kit',price:100,category:'Utility',name:'Medkit',icon:'medkit',cap:1},
  {id:'wall',price:150,category:'Utility',name:'Gloo wall',icon:'wall',cap:2},
  {id:'armor',price:250,category:'Armor',name:'Light armor',cap:1},
]);
export function makeArena(id,first=Math.random()<.5?'blue':'red') {
  return {id, first, played:0, scored:0, ties:0, replay:false, kit:'ak47', choosing:false, picker:first, roster:new Map()};
}
export function wallet(state,key) {
  if(!state.roster.has(key))state.roster.set(key,{cash:500,kills:0,primary:null,armor:0,kit:0,wall:0});
  return state.roster.get(key);
}
export function closeClashRound(state,fighters,winner) {
  for(const f of fighters){
    const row=wallet(state,f.arenaKey);
    row.cash=Math.min(3000,row.cash+(winner?(winner===f.team?600:750):650)+100*Math.min(2,row.kills));
    row.kills=row.kit=row.wall=0;
    row.primary=f.alive&&!f.downed?f.slots?.primary1?.id || f.clashPrimary || null:null;
    row.armor=f.alive&&!f.downed?f.armor||0:0;
  }
}
export function arenaClockWinner(fighters){
  const alive=team=>fighters.filter(f=>f.team===team&&f.alive&&!f.downed);
  const blue=alive('blue'),red=alive('red');
  const hp=xs=>xs.reduce((total,x)=>total+x.hp,0);
  const margin=(blue.length-red.length)||hp(blue)-hp(red);
  return margin>0?'blue':margin<0?'red':null;
}
export function pickRound(state,score){
  if(score.blue===4&&score.red===4){state.kit='ak47';return false;}
  if(state.replay||state.scored%2!==0)return false;
  const second=Math.floor(state.scored/2)%2!==0;
  state.picker=second?(state.first==='blue'?'red':'blue'):state.first;
  state.kit='ak47';return true;
}
export const CLASH_ZONE=Object.freeze([{delay:45,shrink:30,dps:12}]);
export const LONE_ZONE=Object.freeze([{delay:60,shrink:30,dps:12}]);
