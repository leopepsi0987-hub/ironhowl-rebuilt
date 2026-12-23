const BASE='builds/125-finished-game-v15-audio/icons/';
export const hudArt=name=>`${BASE}hud/${name}.webp`;
export const nadeIconName=kind=>kind==='flash'?'nade-flash':kind==='smoke'?'nade-smoke':'nade';
export const nadeArt=kind=>hudArt(nadeIconName(kind));
export const gunArt=id=>`${BASE}weapons/${id}.webp`;
export const ammoArt=type=>hudArt(`ammo-${type==='sniper'?'rifle':type||'light'}`);
export const hudIcon=(name,klass='hud-art')=>`<img class="${klass}" src="${hudArt(name)}" alt="" draggable="false">`;
export const HUD_CONTROLS=Object.freeze({btnFire:'fire',btnAds:'ads',btnJump:'jump',btnProne:'prone',btnCrouch:'crouch',btnReload:'reload',btnWall:'wall',btnNade:'nade',btnMedkit:'medkit',btnPack:'pack',btnRun:'run',btnMenu:'pause',btnSettings:'settings'});
const oldDefaultNames=new Set([...Object.values(HUD_CONTROLS),'place-wall','auto-run']);
export function migratedHudArt(icon){
  const match=/^img:(?:\.\/)?art\/icons\/([a-z-]+)\.(?:png|webp)$/.exec(icon||'');
  return match&&oldDefaultNames.has(match[1])?hudArt(match[1]):null;
}
export function swapHudState(button,name){
  const img=button.querySelector('img.hud-art');if(img&&img.dataset.stateArt!==name){img.dataset.stateArt=name;img.src=hudArt(name);}
}
