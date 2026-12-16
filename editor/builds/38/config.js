import { SQUAD_ARENAS, ARENA_ROTATION } from './squad-arenas.js';

// Ironhowl Rebuilt — data tables (recovered from the original game's own code)

export const MOVE = {
  walk: 5.6, sprint: 7.4, crouch: 3.6, adsMul: 0.35,
  accel: 60, airAccel: 16, friction: 9,
  jumpVel: 8.6, gravity: 24, coyote: 0.12, jumpBuffer: 0.14,
  stepUp: 0.6, radius: 0.38, standH: 1.72, crouchH: 1.25, proneH: 0.62, prone: 1.6, eyeOff: 0.12,
};

export const RULES = {
  hp: 200, roundsToWin: 5, roundSeconds: 300, buySeconds: 20,  // Fares's squad rules: first to 5, 20s buy cage
  // Squad-mode zone (his spec: ~20s move, ~10s pause, ~20s move, ~2s outside
  // is lethal). speed is metres/sec while shrinking; dps 110 kills 200hp in
  // under two seconds. Chosen values: he marked the exact timing as unsure.
  zoneSquad: [
    { delay: 8,  shrink: 20, dps: 110, speed: 0.50 },
    { delay: 10, shrink: 20, dps: 130, speed: 0.55 },
    { delay: 6,  shrink: 15, dps: 160, speed: 0.60 },
  ],
  wallLifetime: 60, wallCooldown: 14, wallHp: 300,
  zone: [ // gentler than the original's 40 dps melt
    { delay: 25, shrink: 12, dps: 6 },
    { delay: 12, shrink: 10, dps: 12 },
    { delay: 10, shrink: 8, dps: 20 },
  ],
  zoneStart: 0.62, zoneFinal: 0.16,
  // battle royale storm: slower, longer, deadlier late
  zoneBR: [
    { delay: 90, shrink: 40, dps: 3 },
    { delay: 60, shrink: 35, dps: 6 },
    { delay: 45, shrink: 30, dps: 12 },
    { delay: 35, shrink: 25, dps: 20 },
    { delay: 25, shrink: 20, dps: 30 },
  ],
};

// Playable area of the ice4v4 map, measured from the map itself: the map is a
// giant circular ice crater (radius ~366) with the building cluster in the
// middle. Spawns/zone are derived from ground samples inside this box only.
export const ARENA = { x0: -180, x1: 100, z0: -50, z1: 130 };

// Verdant Isle is a 3km x 4.5km island; the BR plays over a central region and
// the storm closes in from there. Ground level ~y=2 (measured from the map).
export const VARENA = { x0: -400, x1: 400, z0: -400, z1: 400 };

export const MAPS = {
  waiting: { mapKey:'waiting', colKey:null, arena:{x0:0,x1:28,z0:-8,z1:8}, sky:0x536e89, fog:[60,105],camFar:135 },
  ...Object.fromEntries(Object.entries(SQUAD_ARENAS).map(([id,a])=>[id,{mapKey:id,arenaSet:true,arena:{x0:-a.w/2,x1:a.w/2,z0:-a.h/2,z1:a.h/2},sky:a.sky,fog:[120,310],camFar:200}])),
  frostline: { mapKey: 'map', colKey: 'collision', arena: ARENA, sky: 0x9ab8d4, fog: [50, 200], camFar: 400 },
  outpost:   { mapKey: 'outpost', colKey: 'outpostcol', arena: { x0: -130, x1: 100, z0: 290, z1: 500 }, sky: 0x9ab8d4, fog: [80, 400], camFar: 700 },
  friend:    { mapKey: 'friend', colKey: 'friendcol', arena: { x0: -300, x1: 300, z0: -300, z1: 300 }, sky: 0x9fd0e8, fog: [125, 355], camFar: 385 },
  verdant:   { mapKey: 'verdant', colKey: 'verdantcol', arena: VARENA, land: [4.5, 60], sky: 0x9fcdb8, fog: [50, 200], camFar: 210 },
  // Lagoon Isle (Fares's new 5km island, Dec 14): terrain is the collider; sea at y=0
  lagoon:    { mapKey: 'lagoon', colKey: null, arena: { x0: -2600, x1: 2600, z0: -2600, z1: 2600 }, land: [1, 400], sky: 0x9fd0e8, fog: [300, 1600], camFar: 2200 },
  // Supplied full BR archipelago (Dec 14 pack): 2km terrain + composed structures, opt-in via ?br2
  br2:       { mapKey: 'br2', colKey: null, arena: { x0: -1000, x1: 1000, z0: -1000, z1: 1000 }, land: [-1.5, 62], sky: 0xbdd5e0, fog: [90, 450], camFar: 550 },
  // Garage test map (Fares's second export, Dec 11): indoor box ~44x26m, floor y=-0.2
  garage:    { mapKey: 'garage', colKey: 'garagecol', arena: { x0: -21, x1: 21, z0: -12, z1: 12 }, sky: 0x8fa3b8, fog: [40, 160], camFar: 300 },
};

// mode / interval / cycle / pellets / spread(rad) / recoil / zoom / sound — from the original weapon table,
// with hip-fire spread tightened ~30% so shots land without a scope (his #1 complaint).
export const WEAPONS = {
  ak47:   { name: 'VYPR-7',        cls: 'Assault', mode: 'auto',   interval: 0.100, cycle: 0,    shots: 1, spread: 0.010, recoil: 1.15, zoom: 1.4, mag: 30, reload: 2.1, sound: 'rifle' },
  m4a1:   { name: 'CARBINE-9',     cls: 'Assault', mode: 'auto',   interval: 0.075, cycle: 0,    shots: 1, spread: 0.007, recoil: 0.85, zoom: 1.4, mag: 30, reload: 2.0, sound: 'carbine' },
  scar:   { name: 'RAVEN AR',      cls: 'Assault', mode: 'burst',  interval: 0.060, cycle: 0.30, shots: 3, spread: 0.008, recoil: 1.0,  zoom: 1.4, mag: 30, reload: 2.0, sound: 'rifle' },
  mp40:   { name: 'SPITTER',       cls: 'SMG',     mode: 'auto',   interval: 0.055, cycle: 0,    shots: 1, spread: 0.016, recoil: 0.7,  zoom: 1, mag: 40, reload: 1.8, sound: 'smg' },
  ump:    { name: 'HUSK SMG',      cls: 'SMG',     mode: 'auto',   interval: 0.070, cycle: 0,    shots: 1, spread: 0.013, recoil: 0.65, zoom: 1.25, mag: 30, reload: 1.8, sound: 'smg' },
  m1014:  { name: 'BREACHER',      cls: 'Shotgun', mode: 'single', interval: 0,     cycle: 0.30, shots: 6, spread: 0.042, recoil: 1.6,  zoom: 1, mag: 7,  reload: 2.4, sound: 'shotgun' },
  spas12: { name: 'SCATTERGUN 12', cls: 'Shotgun', mode: 'pump',   interval: 0,     cycle: 0.85, shots: 6, spread: 0.050, recoil: 2.0,  zoom: 1, mag: 6,  reload: 2.6, sound: 'shotgun' },
  awm:    { name: 'LONGFANG',      cls: 'Sniper',  mode: 'bolt',   interval: 0,     cycle: 1.55, shots: 1, spread: 0.0005, recoil: 2.4, zoom: 6.5, mag: 5,  reload: 2.8, sound: 'sniper' },
  kar98k: { name: 'IRONSIGHT B',   cls: 'Sniper',  mode: 'bolt',   interval: 0,     cycle: 1.25, shots: 1, spread: 0.001, recoil: 2.1,  zoom: 5.2, mag: 5,  reload: 2.6, sound: 'sniper' },
  m249:   { name: 'MAULER LMG',    cls: 'Heavy',   mode: 'auto',   interval: 0.080, cycle: 0,    shots: 1, spread: 0.019, recoil: 1.05, zoom: 1.2, mag: 100, reload: 3.4, sound: 'mg' },
  deagle: { name: 'HANDCANNON .50',cls: 'Pistol',  mode: 'single', interval: 0,     cycle: 0.42, shots: 1, spread: 0.002, recoil: 1.7,  zoom: 1, mag: 7,  reload: 1.7, sound: 'deagle' },
  axe:    { name: 'WAR AXE',       cls: 'Melee',   mode: 'melee', interval: 0,     cycle: 0.65, shots: 1, spread: 0, recoil: 0.45, zoom: 1, mag: 0, reload: 0, sound: 'knife' },
  knife:  { name: 'COMBAT KNIFE',  cls: 'Melee',   mode: 'melee',  interval: 0,     cycle: 0.45, shots: 1, spread: 0,     recoil: 0.3,  zoom: 1,   mag: 0,  reload: 0,   sound: 'knife' },
  fists:  { name: 'FISTS',         cls: 'Melee',   mode: 'melee',  interval: 0,     cycle: 0.45, shots: 1, spread: 0,     recoil: 0.3,  zoom: 1,   mag: 0,  reload: 0,   sound: 'knife' },
};

// damage: [far, close] for body and head; range = 20 + stat/100*180 m, falloff begins at falloffStart of it
// Recovered ammo families. The heavy box is shared by assault rifles and LMGs.
export const AMMO = {
  rifle:   { label: 'RIFLE AMMO',   key: 'ammo_heavy',   count: 30 },
  light:   { label: 'LIGHT AMMO',   key: 'ammo_light',   count: 45 },
  shotgun: { label: 'SHELLS',       key: 'ammo_shotgun', count: 8 },
  sniper:  { label: 'SNIPER AMMO',  key: 'ammo_sniper',  count: 5 },
  pistol:  { label: 'PISTOL AMMO',  key: 'ammo_pistol',  count: 14 },
};
const AMMO_CLASS = { Assault: 'rifle', Heavy: 'rifle', SMG: 'light', Shotgun: 'shotgun', Sniper: 'sniper', Pistol: 'pistol' };
export const ammoType = def => def ? AMMO_CLASS[def.cls] || null : null;

// Squad economy (Fares, Dec 16 overnight order): 500 starting cash, +700 per
// round, +500 on a win, +200 per kill, cash carries between rounds. First
// round buys a pistol or an axe (or nothing, to save). Gloo walls and bombs
// cost 200. Caps per round: 3 gloo, 2 bombs, 3 medkits, one free medkit each
// round. Losers respawn with no old weapons; medkits and bombs carry, gloo
// does not.
export const SQUAD_ECON = {
  start: 500, perRound: 700, winBonus: 500, killReward: 200,
  prices: { deagle: 500, axe: 300, kit: 150, wall: 200, nade: 200 },
  classPrices: { Pistol: 500, Melee: 300, SMG: 1200, Shotgun: 1400, Assault: 1800, Sniper: 2200, Heavy: 2400 },
  caps: { wall: 3, nade: 2, kit: 3 },
};

export const DAMAGE = {
  ak47:   { body: [22, 45],  head: [62, 110],  falloffStart: 0.35, rangeStat: 72 },
  m4a1:   { body: [20, 41],  head: [55, 100],  falloffStart: 0.38, rangeStat: 70 },
  scar:   { body: [19, 39],  head: [52, 95],   falloffStart: 0.38, rangeStat: 68 },
  mp40:   { body: [13, 33],  head: [37, 62],   falloffStart: 0.28, rangeStat: 42 },
  ump:    { body: [12, 31],  head: [35, 58],   falloffStart: 0.28, rangeStat: 46 },
  m1014:  { body: [10, 26],  head: [18, 44],   falloffStart: 0.22, rangeStat: 20 },
  spas12: { body: [11, 30],  head: [20, 50],   falloffStart: 0.22, rangeStat: 22 },
  awm:    { body: [120, 200],head: [300, 400], falloffStart: 0.75, rangeStat: 96 },
  kar98k: { body: [95, 150], head: [220, 300], falloffStart: 0.70, rangeStat: 90 },
  m249:   { body: [17, 35],  head: [45, 80],   falloffStart: 0.32, rangeStat: 64 },
  deagle: { body: [40, 72],  head: [100, 160], falloffStart: 0.30, rangeStat: 38 },
  axe:    { body: [110,130], head: [180,220], falloffStart: 1, rangeStat: 2 },
  knife:  { body: [90, 110], head: [150, 200], falloffStart: 1,    rangeStat: 2 },
  fists:  { body: [20, 30],  head: [35, 55],   falloffStart: 1,    rangeStat: 2 },
};

export function damageAt(wid, dist, head) {
  const d = DAMAGE[wid]; if (!d) return 10;
  const range = 20 + (d.rangeStat / 100) * 180;
  const a = range * d.falloffStart;
  const o = dist <= a ? 0 : Math.min(1, (dist - a) / (range - a));
  const [far, close] = head ? d.head : d.body;
  return Math.max(1, Math.round(close + (far - close) * o));
}

// The base appearance ships with the lobby. Unknown, retired, and unavailable
// outfits resolve to this same model. Legacy ownership records aren't migrated.
export const DEFAULT_OP = 'gold';
export const OPERATIVES = [
  { id: DEFAULT_OP, name: 'GOLD', role: 'DEFAULT CHARACTER', art: 'art/characters/character-gold.jpg' },
];
export const FEMALE_OPS = new Set();
export const resolveOperative = (id) => OPERATIVES.find(o => o.id === id) || OPERATIVES[0];

export const BOT_NAMES = { blue: ['ASHWOLF', 'FROSTPAW', 'ICEFANG'], red: ['RAZORFANG', 'COLDSNAP', 'DUSKHOWL', 'GRIMJAW'] };
export const BOT_TUNING = {
  reaction: 0.35,      // s before first shot after spotting
  aimErr: 0.055,       // radians of aim error
  burstOn: [0.25, 0.6],
  burstOff: [0.3, 0.8],
  strafeFlip: [0.6, 1.4],
  wallChance: 0.5,
  // battle royale: slower, sloppier fights so the lobby doesn't evaporate in a minute
  br: { reaction: 0.8, aimErr: 0.115, burstOn: [0.12, 0.3], burstOff: [0.8, 1.6], strafeFlip: [0.5, 1.1], wallChance: 0.4 },
};

// Companion pets shown in the lobby (and later beside you on Friend Island).
export const PETS = [
  { id: 'none',    name: 'NO PET',  model: null },
  { id: 'carrot',  name: 'NIBBLES', model: 'pet_carrot' },
  { id: 'leminha', name: 'LEMINHA', model: 'pet_leminha' },
  { id: 'puppy',   name: 'PUPPY',   model: 'pet_puppy' },
  { id: 'doberman', name: 'DOBERMAN', model: 'pet_doberman' },
];

// wearable backpack (model recovered from his original game); tint = recolor variant
export const PACKS = [
  { id: 'pack_std',     name: 'STANDARD PACK', tint: null },
  { id: 'pack_arctic',  name: 'ARCTIC PACK',   tint: 0xb8c4cf },
  { id: 'pack_crimson', name: 'CRIMSON PACK',  tint: 0x8c2f2f },
  { id: 'pack_gold',    name: 'GOLD PACK',     tint: 0xd4a017 },
];

// Game modes from the original. blue/red = team sizes this build can field.
export const MODES = [
  { id: 'test',      name: 'TEST',     map: 'GARAGE',          desc: 'Solo garage sandbox. Textures, collision and controls.', card: 'art/card-frostline.jpg', playable: true, blue: 1, red: 0, mapKey: 'garage' },
  { id: 'duel',      name: 'FANG DUEL', map: 'FROSTLINE ARENA', desc: 'Pure 1v1. No backup, no excuses.', card: 'art/card-frostline.jpg', playable: true,  blue: 1, red: 1, mapKey: 'frostline' },
  { id: 'lonewolf2', name: 'LONE WOLF', map: 'OUTPOST', desc: '4v4 at the outpost. First to 4 rounds takes it.', card: 'art/card-outpost.jpg', playable: true, blue: 4, red: 4, mapKey: 'outpost' },
  { id: 'lonewolf', name: 'LONE WOLF', map: 'FROSTLINE ARENA', desc: '4v4 squad fight on the ice. First to 4 rounds takes it.', card: 'art/card-frostline.jpg', playable: true,  blue: 4, red: 4, mapKey: 'frostline' },
  ...ARENA_ROTATION.map(id=>({id,name:'4V4 TEST',map:SQUAD_ARENAS[id].label,desc:'Offline 4v4 match with bots.',card:'art/card-'+id+'.webp',playable:true,blue:4,red:4,mapKey:id})),
  {id:'crossroads2v2',name:'2V2 TEST',map:SQUAD_ARENAS.crossroadsSmall.label,desc:'The original compact Crossroads, two per side.',card:'art/card-crossroads.webp',playable:true,blue:2,red:2,mapKey:'crossroadsSmall'},
  {id:'crossroads1v1',name:'1V1 TEST',map:SQUAD_ARENAS.crossroadsSmall.label,desc:'The original compact Crossroads, one opponent.',card:'art/card-crossroads.webp',playable:true,blue:1,red:1,mapKey:'crossroadsSmall'},
  { id: 'lasthowl',  name: 'LAST HOWL', map: 'VERDANT ISLE',    desc: 'Thirty fighters drop in. Loot, outrun the storm, be the last one standing.', card: 'art/card-verdant.jpg', playable: true, br: true, blue: 1, red: 29, mapKey: 'verdant' },
  { id: 'lagoonwalk', name: 'EXPLORE', map: 'LAGOON ISLE', desc: 'Walk the new island. No weapons, just the land.', card: 'art/card-lagoon.jpg', playable: true, hangout: true, red: 0, blue: 1, mapKey: 'lagoon' },
  { id: 'hangout',   name: 'HANG OUT',  map: 'FRIEND ISLAND',   desc: 'A chill place to connect and explore. No weapons, just good vibes.',        card: 'art/card-friend.jpg',  playable: true, hangout: true, red: 0, blue: 1, mapKey: 'friend' },
];
