import { rankIcon, rankLabel } from './ranks.js';
export function setupLastHowlHud({cars,canUse,pause,settings,dance,call,toast,rank}){
  const byId=id=>document.getElementById(id), tools=byId('last-howl-tools'), stats=byId('lh-stats');
  const kill=byId('lh-kills'), alive=byId('lh-alive'), roster=byId('teamlist');
  const car=byId('lh-car'), choices=byId('lh-car-choices');let active=false, previous='';
  const closeCars=()=>{choices.hidden=true;car.setAttribute('aria-expanded','false');};
  function show(on){
    if(active===on)return;
    active=on;tools.hidden=stats.hidden=!on;document.body.classList.toggle('ih-last-howl-live',on);
    previous='';roster._key=null;closeCars();
  }
  byId('lh-pause').onclick=()=>{if(active)pause();};
  byId('lh-settings').onclick=()=>{if(active)settings();};
  byId('lh-dance').onclick=()=>{if(active){closeCars();dance();}};
  car.onclick=()=>{
    if(!active)return;
    if(!choices.hidden){closeCars();return;}
    if(!canUse()){toast('STOP ON OPEN GROUND TO CALL YOUR CAR',1400);return;}
    const owned=cars();if(!owned.length){toast('NO OWNED CARS IN YOUR BACKPACK',1700);return;}
    if(owned.length===1){call(owned[0].id);return;}
    choices.replaceChildren(...owned.map(item=>{const b=document.createElement('button');b.type='button';b.textContent='CALL '+item.name;b.dataset.car=item.id;b.onclick=()=>{closeCars();call(item.id);};return b;}));
    choices.hidden=false;car.setAttribute('aria-expanded','true');
  };
  document.addEventListener('pointerdown',e=>{if(!choices.hidden&&!choices.contains(e.target)&&!car.contains(e.target))closeCars();},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!choices.hidden){closeCars();car.focus();}});
  function update(modern,state,fighters,player,kills,maxHp){
    show(modern&&(state==='live'||state==='matchEnd'||state==='roundEnd'));
    if(!active)return;
    const survivors=fighters.filter(f=>f.alive).length;
    kill.textContent=String(kills||0);alive.textContent=String(survivors);
    const rows=fighters.filter(f=>f.team===player.team).map((f,i)=>{
      const cap=f.maxHp||maxHp,hp=Math.max(0,Math.min(cap,Math.ceil(f.hp||0))),status=!f.alive?'dead':f.downed?'down':'up';
      return {i:i+1,name:(f.name||'YOU').toUpperCase(),hp,cap,status,bleed:f.downed?Math.max(0,Math.ceil(f.bleedOut||0)):0,mine:!!f.isPlayer};
    });
    const tier=(rank&&rank())||'bronze';
    const key=JSON.stringify(rows)+tier;if(key===previous)return;previous=key;
    roster.replaceChildren(...rows.map(({i,name,hp,cap,status,bleed,mine})=>{
      const row=document.createElement('div');row.className='tm '+status;row.title=name;row.dataset.slot=i;
      const line=document.createElement('div');line.className='tm-line';
      const label=document.createElement('span');label.className='tm-name';label.textContent=name;const jersey=document.createElement('span');jersey.className='tm-slot';jersey.textContent=i;
      const health=document.createElement('span');health.className='tm-hp';health.textContent=status==='down'?'DOWN '+bleed+'s':status==='dead'?'OUT':hp+'/'+cap;
      if(mine){const badge=document.createElement('span');badge.className='rankbadge';badge.title='RANK · '+rankLabel(tier);const img=document.createElement('img');img.src=rankIcon(tier);img.alt='';badge.append(img);const tag=document.createElement('span');tag.className='ranktier';tag.textContent=rankLabel(tier);line.append(badge,label,tag,health);}else line.append(label,health);
      const meter=document.createElement('div');meter.className='tm-meter';meter.setAttribute('role','meter');meter.setAttribute('aria-label',name+' health');meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax',String(cap));meter.setAttribute('aria-valuenow',String(status==='up'?hp:0));
      const fill=document.createElement('i');fill.style.width=(status==='up'?100*hp/cap:0)+'%';meter.append(fill);row.append(jersey,line,meter);return row;
    }));
  }
  return {update,closeCars,reset:()=>show(false)};
}
