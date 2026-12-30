// Scoped Armoury adapted from the published Build 112 panel.
import { WEAPONS, DAMAGE } from './config.js';
const ARMOURY_CLASSES = ['ALL', 'Assault', 'SMG', 'Shotgun', 'Sniper', 'Heavy', 'Pistol', 'Melee'];
const ARMOURY_LABEL = { ALL: 'ALL', Assault: 'ASSAULT', SMG: 'SMG', Shotgun: 'SHOTGUN', Sniper: 'SNIPER', Heavy: 'HEAVY', Pistol: 'PISTOL', Melee: 'MELEE' };
function statBars(id) {
  const w = WEAPONS[id] || {};
  const d = DAMAGE[id] || { body: [0, 0], rangeStat: 0 };
  const melee = w.mode === 'melee';
  const dmg = d.body ? d.body[1] : 0;
  const range = melee ? 2 : Math.round(20 + ((d.rangeStat || 0) / 100) * 180);
  const rate = melee ? 0 : (w.interval > 0 ? w.shots / w.interval : (w.cycle > 0 ? w.shots / w.cycle : 0));
  const reload = w.reload || 0;
  const ctrl = Math.max(0, 1 - (w.recoil || 0) / 2.4);
  const pct = (v, max) => Math.max(0, Math.min(100, Math.round((v / max) * 100)));
  return [
    { label: 'DAMAGE', v: pct(dmg, 200), text: String(dmg) },
    { label: 'RANGE', v: pct(range, 200), text: range + 'm' },
    { label: 'FIRE RATE', v: melee ? 0 : pct(rate, 20), text: melee ? 'MELEE' : (Math.round(rate * 10) / 10) + '/s' },
    { label: 'MAGAZINE', v: pct(w.mag || 0, 100), text: w.mag ? String(w.mag) : '—' },
    { label: 'RELOAD', v: reload ? pct(3.5 - reload, 3.5) : 0, text: reload ? reload.toFixed(1) + 's' : '—' },
    { label: 'CONTROL', v: pct(ctrl, 1), text: String(Math.round(ctrl * 100)) },
  ];
}

const existingSkins = {ak47:['gold-ak','carbon-ak','magma-ak'],m4a1:['tiger-m4']};
export function openArmoury(sel, actions, catalog, owns, toast) {
  const panel=document.getElementById('sheet'), box=document.getElementById('sheetbox');
  box.classList.remove('inv'); box.scrollTop=0;
  box.innerHTML=`<div class="ih-arm"><header><div><b>ARMOURY</b><small>WEAPONS · SKINS · EQUIP</small></div><button type="button" data-close aria-label="Close Armoury">✕</button></header>
    <div class="ih-arm-body"><nav aria-label="Weapon classes"></nav><div class="ih-arm-list" aria-label="Weapons"></div>
    <section><div class="ih-arm-name"></div><div class="ih-arm-art"><img alt=""></div><div class="ih-arm-skins"></div><div class="ih-arm-stats"></div>
    <footer><span>SKIN PURCHASES STAY IN SHOP</span><button type="button" data-equip>EQUIP</button></footer></section></div></div>`;
  const root=box.querySelector('.ih-arm'), q=(s)=>root.querySelector(s), ids=Object.keys(WEAPONS).filter(id=>id!=='fists');
  let cls='ALL', wep=ids.includes(sel.wep)?sel.wep:ids[0], pending, busy=false;
  q('[data-close]').onclick=()=>panel.classList.remove('open');
  function render() {
    const list=(c)=>ids.filter(id=>c==='ALL'||WEAPONS[id].cls===c), w=WEAPONS[wep];
    q('nav').innerHTML=ARMOURY_CLASSES.filter(c=>list(c).length).map(c=>`<button type="button" data-cls="${c}" aria-pressed="${cls===c}">${ARMOURY_LABEL[c]} <small>${list(c).length}</small></button>`).join('');
    q('.ih-arm-list').innerHTML=list(cls).map(id=>`<button type="button" data-wep="${id}" aria-pressed="${id===wep}"><img src="art/weapons/${id}.webp" alt=""><span><b>${WEAPONS[id].name}</b><small>${id===sel.wep?'EQUIPPED':ARMOURY_LABEL[WEAPONS[id].cls]}</small></span></button>`).join('');
    q('.ih-arm-name').innerHTML=`<b>${w.name}</b><small>${ARMOURY_LABEL[w.cls]} · ${w.mode.toUpperCase()}</small>`;
    const img=q('.ih-arm-art img'); img.src=`art/weapons/${wep}.webp`;img.alt=w.name;
    q('.ih-arm-stats').innerHTML=statBars(wep).map(r=>`<div><span>${r.label}</span><meter min="0" max="100" value="${r.v}"></meter><b>${r.text}</b></div>`).join('');
    const skins=catalog.filter(s=>(existingSkins[wep]||[]).includes(s.id));
    const current=skins.some(s=>s.id===sel.skin)?sel.skin:null, pick=pending===undefined?current:pending;
    q('.ih-arm-skins').innerHTML=`<button type="button" data-skin="stock" aria-pressed="${pick===null}"><span>STANDARD</span></button>`+skins.map(s=>`<button type="button" data-skin="${s.id}" aria-pressed="${pick===s.id}" ${owns('skin',s.id)?'':'disabled'}><img src="${s.img}" alt=""><span>${s.name}</span><small>${owns('skin',s.id)?'OWNED':'IN SHOP'}</small></button>`).join('');
    const eq=q('[data-equip]'), matched=wep===sel.wep && pick===current;
    eq.disabled=busy||matched;eq.textContent=busy?'LOADING…':matched?'EQUIPPED':'EQUIP';
    root.querySelectorAll('[data-cls]').forEach(b=>b.onclick=()=>{if(!busy){cls=b.dataset.cls;if(!list(cls).includes(wep)){wep=list(cls)[0];pending=undefined;}render();}});
    root.querySelectorAll('[data-wep]').forEach(b=>b.onclick=()=>{if(!busy&&wep!==b.dataset.wep){wep=b.dataset.wep;pending=undefined;render();}});
    root.querySelectorAll('[data-skin]').forEach(b=>b.onclick=()=>{if(!busy){pending=b.dataset.skin==='stock'?null:b.dataset.skin;render();}});
    eq.onclick=async()=>{
      if(busy||matched)return;
      busy=true;render();
      try{
        if(sel.wep!==wep){sel.wep=wep;await actions.onWep();if(sel.wep!==wep)return;}
        // Keep the existing one-skin save shape and existing ?skintest behavior.
        // STANDARD clears only a previously selected finish for this weapon.
        if(pick!==current){sel.skin=pick;actions.onSkin();}
        toast('EQUIPPED '+w.name);
      }finally{busy=false;if(root.isConnected)render();}
    };
  }
  render(); panel.classList.add('open');
}
