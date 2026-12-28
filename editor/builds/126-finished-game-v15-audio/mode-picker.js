// Playlist selection is separate from the active party roster. An invite slot
// is never a player. Online party transport is not present in this build.
export const PLAYLISTS = Object.freeze([
  {id:'lone-wolf', name:'LONE WOLF', card:'art/card-2v2-rotation-v58.webp', desc:'Mirrored weapons. First to five.', sizes:[1,2], defaultSize:2, maps:{1:'4 MAPS',2:'4 MAPS'}, modes:{1:'lone-wolf-1',2:'lone-wolf-2'}},
  {id:'clash-squad', name:'CLASH SQUAD', card:'art/card-4v4-rotation-v58.webp', desc:'Two squads, a round shop, first to four.', sizes:[4], defaultSize:4, maps:{4:'4 MAPS'}, modes:{4:'clash-squad-4'}},
  {id:'last-howl', name:'LAST HOWL', card:'art/card-new-island-v57.webp', desc:'Drop, loot, survive. One Battle Royale playlist.', sizes:[1,2,4], defaultSize:1, maps:{1:'SALTBREAK COAST',2:'SALTBREAK COAST',4:'SALTBREAK COAST'}, modes:{1:'last-howl-1',2:'last-howl-2',4:'last-howl-4'}, counts:{1:30,2:30,4:28}},
]);
const modes = new Map(PLAYLISTS.flatMap(p=>p.sizes.map(size=>[p.modes[size],{playlist:p,size}])));
export function playlistFor(mode) { return modes.get(mode); }
export function sizeLabel(playlist, size) { return playlist.id==='last-howl' ? ({1:'Solo',2:'Duo',4:'Squad'})[size] : `${size}v${size}`; }
export function checkParty(count, size) {
  return count > size ? `Can't pick this mode: your party has ${count} players. This mode allows up to ${size}.` : null;
}
export function normalizeRoster(players) {
  const seen = new Set();
  return players.filter(p=>p?.id && !seen.has(p.id) && seen.add(p.id)).map(p=>({id:p.id,name:String(p.name||'Friend').slice(0,32),op:typeof p.op==='string'?p.op.slice(0,32):undefined,avatarId:typeof p.avatarId==='string'?p.avatarId.slice(0,48):undefined}));
}
export const generatedIcon = name => `<img class="generated-icon" src="builds/126-finished-game-v15-audio/icons/${name}.webp" alt="">`;
export function peopleIcon(size){return generatedIcon(({1:'solo',2:'duo',4:'squad'})[size]);}
