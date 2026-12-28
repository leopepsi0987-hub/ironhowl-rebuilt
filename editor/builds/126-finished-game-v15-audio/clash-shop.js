import { hudArt, gunArt, hudIcon } from './hud-art.js';
import { CLASH_GOODS, LONE_WEAPONS } from './approved-arena.js';
import { WEAPONS } from './config.js';
const make=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt)a.textContent=txt;return a;};
let selected=null;
export function closeBuyView(){
  const el=document.getElementById('arena-buy'); if(el)el.hidden=true; selected=null;
}
export function tickBuyView(seconds){const el=document.getElementById('arena-buy-clock'); if(el)el.textContent=`00:${String(Math.max(0,Math.ceil(seconds))).padStart(2,'0')}`;}
export function showBuyView({lone=false,roster=[],goodsState={},buy,clock}){
  let panel=document.getElementById('arena-buy');
  if(!panel){panel=make('section');panel.id='arena-buy';panel.role='dialog';panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Round shop');document.body.append(panel);}
  panel.hidden=false;panel.classList.toggle('clash-look',!lone);panel.replaceChildren();
  const lineup=make('div','buy-lineup');roster.forEach((player,i)=>{
    const slot=make('div','buy-member');slot.append(make('strong','buy-num',String(i+1)),make('b','buy-member-name',player.name));
    if(!lone)slot.append(make('span','buy-member-credits',`₵ ${player.cash}`));
    const item=make('small','buy-member-kit',player.weapon?WEAPONS[player.weapon].name:'FISTS');slot.append(item);lineup.append(slot);
  });
  const heading=make('header','buy-top');if(lone)heading.append(make('strong','','LONE WOLF · MIRRORED WEAPON'));
  heading.append(make('small','buy-build',document.getElementById('hudbuild')?.textContent||''));
  const timer=make('strong');timer.id='arena-buy-clock';heading.append(timer);
  if(!lone){const exit=make('button','buy-close');exit.innerHTML=hudIcon('close');exit.type='button';exit.setAttribute('aria-label','Close round shop');exit.onclick=closeBuyView;heading.append(exit);}
  const grid=make('div','buy-grid');
  const items=lone?LONE_WEAPONS.map(id=>({id,category:'Mirrored weapon',price:0})):CLASH_GOODS;
  let confirm;
  function sync(){
    for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.good===selected));
    const item=items.find(x=>x.id===selected);confirm.disabled=!item||(!lone&&(goodsState[item.id]?.max||item.price>goodsState.cash));
    confirm.textContent=lone?'CONFIRM FOR BOTH TEAMS':item?`BUY · ₵ ${item.price}`:'SELECT AN ITEM';
  }
  for(const item of items){
    const {id}=item, gun=WEAPONS[id];
    const b=make('button',`buy-good ${id==='armor'?'armor':''}`);b.type='button';b.dataset.good=id;
    b.append(make('div','buy-kind',item.category.toUpperCase()));
    if(id==='armor'){
      const img=make('img','buy-vest');img.alt='';img.src='builds/125-finished-game-v15-audio/icons/armor.webp';b.append(img);
    } else {
      const img=make('img');img.alt='';img.src=gun?gunArt(id):hudArt(item.icon);b.append(img);
    }
    const detail=make('div','buy-good-info');detail.append(make('b','',gun?.name||item.name));
    if(!lone)detail.append(make('span','buy-price',goodsState[id]?.max?'OWNED / LIMIT':`₵ ${item.price}`));b.append(detail);
    b.onclick=()=>{selected=id;sync();};grid.append(b);
  }
  const footer=make('footer','buy-footer');
  footer.append(make('span','buy-balance',lone?'Both teams receive the same loadout.':`AVAILABLE · ₵ ${goodsState.cash}`));
  const notice=make('span','buy-notice');notice.setAttribute('aria-live','polite');footer.append(notice);
  confirm=make('button','buy-confirm');confirm.type='button';footer.append(confirm);
  confirm.onclick=async()=>{
    if(!selected)return;confirm.disabled=true;const result=await buy(selected);
    if(result==='ok')return;
    if(result==='closed'){closeBuyView();return;}
    notice.textContent=({broke:'Not enough credits.',max:'Round limit reached.',asset:'Item could not load. No credits spent.'})[result]||'Item unavailable.';sync();
  };
  panel.append(lineup,heading,grid,footer);tickBuyView(clock);sync();
}
