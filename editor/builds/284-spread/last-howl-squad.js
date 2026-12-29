import * as THREE from 'three';
const SIZE=2000, MIN=-1000, NEAR=200;
const memberColor=['#8fd3e9','#e2c478','#c9a9e2','#e3a29b'];
const msg=[['Good job!','NICE'],['Get in the car','CAR'],['I need a medkit','MEDKIT'],['Group up here','GROUP'],['Hold here','HOLD'],['I need ammo','AMMO'],['On my way','ON MY WAY'],['Watch out','CAREFUL']];
const TYPES={gun:'Loot here',ammo:'Ammo here',armor:'Armor here',kit:'Medkit here',wall:'Frost wall here',nade:'Throwables here',loot:'Loot crate here',car:'Car here',house:'Get inside this house',road:'Meet on this road',water:'Water ahead',cover:'Cover here',enemy:'Enemy spotted',down:'Teammate needs a revive',ally:'Group up with teammate',place:'Meet here'};
const PIN_PATH='<svg viewBox="0 0 28 32" aria-hidden="true"><path d="M14 2a10 10 0 0 0-10 10c0 7 10 17 10 17s10-10 10-17A10 10 0 0 0 14 2Z" fill="#ffbf57" stroke="#332319" stroke-width="2"/><circle cx="14" cy="12" r="4" fill="#fff0c2" stroke="#332319" stroke-width="1.5"/></svg>';
export function setupSquadTools({worldMap, pickWorld, groundPoint, camera, now=()=>performance.now()}){
  const $=id=>document.getElementById(id), minimap=$('lh-map'), mini=$('lh-map-small'), panel=$('lh-map-panel'), large=$('lh-map-large');
  const chatBtn=$('lh-comms'), clip=$('lh-feed'), chat=$('lh-chat'), log=$('lh-chat-log'), chatForm=$('lh-chat-form'), text=$('lh-chat-input'), wheel=$('lh-comms-wheel'), choices=$('lh-comms-choices');
  const marker=$('lh-world-pin'), ghost=$('lh-pin-drag');
  const zoom=$('lh-map-zoom'),zoomIn=$('lh-map-zoom-in'),zoomOut=$('lh-map-zoom-out'),zoomLevel=$('lh-map-zoom-level');
  let zoomStep=0,viewX=0,viewZ=0,mapPan=null;
  const pins=[$('lh-pin'),$('lh-map-pin')];for(const el of [...pins,marker,ghost])el.innerHTML=PIN_PATH;
  const tag=document.createElement('span');tag.className='lh-world-label';marker.append(tag);
  const image=new Image();let imageRequested=false,surface=null,active=false,session=null,player=null,fighters=[],zone=null,expanded=false,mapReady=false;
  let pings=new Map(), inboxes=new Map(), feed=[], logKey='',feedKey='', pinDrag=null, pinArmed=false, commsHold=null, minDraw=0, suppressMapClick=0;
  image.onload=()=>{
    const c=document.createElement('canvas');c.width=SIZE;c.height=SIZE;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);surface=ctx.getImageData(0,0,SIZE,SIZE).data;mapReady=true;draw();
  };
  image.onerror=()=>{imageRequested=false;};
  function ready(){if(!imageRequested){imageRequested=true;image.src=worldMap;}}
  const short=s=>String(s||'YOU').slice(0,28).toUpperCase();
  const markersFor=viewer=>viewer?[...pings.values()].filter(m=>m.team===viewer.team):[];
  const latestPin=()=>markersFor(player).at(-1);
  function mapBox(c,isLarge=false){
    if(isLarge){const span=SIZE/(1+zoomStep*.5);return {x:viewX-span/2,z:viewZ-span/2,span};}
    return {x:player.pos.x-NEAR/2,z:player.pos.z-NEAR/2,span:NEAR};
  }
  function display(c,isLarge){
    const q=mapBox(c,isLarge), ctx=c.getContext('2d'),s=c.width,stride=s/q.span;
    const X=x=>(x-q.x)*stride, Z=z=>(z-q.z)*stride;
    ctx.clearRect(0,0,s,s);ctx.fillStyle='#9bcfe7';ctx.fillRect(0,0,s,s);
    if(mapReady){const m=image.naturalWidth/SIZE;ctx.drawImage(image,(q.x-MIN)*m,(q.z-MIN)*m,q.span*m,q.span*m,0,0,s,s);}
    if(q.span>=NEAR){ctx.strokeStyle='#29546b19';ctx.lineWidth=1;const gap=isLarge?100:50;
      for(let x=Math.ceil(q.x/gap)*gap;x<q.x+q.span;x+=gap){ctx.beginPath();ctx.moveTo(X(x),0);ctx.lineTo(X(x),s);ctx.stroke();}
      for(let z=Math.ceil(q.z/gap)*gap;z<q.z+q.span;z+=gap){ctx.beginPath();ctx.moveTo(0,Z(z));ctx.lineTo(s,Z(z));ctx.stroke();}
    }
    if(zone?.active&&Number.isFinite(zone.r)){
      ctx.strokeStyle='#37628a';ctx.lineWidth=isLarge?2.2:1.2;if(isLarge)ctx.setLineDash([8,5]);
      ctx.beginPath();ctx.arc(X(zone.cx),Z(zone.cz),zone.r*stride,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
    }
    const scale=isLarge?1.45:1;
    const squad=fighters.filter(f=>f.team===player.team);
    for(const [slot,f] of squad.entries()){
      if(!f.alive||f===player)continue;const x=X(f.pos.x),y=Z(f.pos.z);
      ctx.fillStyle=f.downed?'#f8b767':memberColor[slot%4];ctx.strokeStyle='#0b354b';ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,3.7*scale,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
    for(const pin of markersFor(player)){let x=X(pin.pos.x),y=Z(pin.pos.z);
      if(!isLarge){x=Math.max(7,Math.min(s-7,x));y=Math.max(9,Math.min(s-4,y));}
      ctx.fillStyle='#d05d52';ctx.strokeStyle='#663716';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-4.4*scale,y-6*scale);ctx.arc(x,y-6*scale,4.4*scale,Math.PI,0);ctx.closePath();ctx.fill();ctx.stroke();
    }
    ctx.save();ctx.translate(X(player.pos.x),Z(player.pos.z));ctx.rotate(player.yaw);ctx.fillStyle=memberColor[Math.max(0,squad.indexOf(player))%4];ctx.strokeStyle='#0d2a32';ctx.lineWidth=1.3;ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(0,-6*scale);ctx.lineTo(4.9*scale,5*scale);ctx.lineTo(0,3*scale);ctx.lineTo(-4.9*scale,5*scale);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  }
  function draw(){if(!active||!player)return;display(mini,false);if(expanded)display(large,true);}
  function terrainKind(x,z){
    if(!surface)return null;const u=Math.round(x-MIN),v=Math.round(z-MIN);if(u<0||u>=SIZE||v<0||v>=SIZE)return null;
    const i=(v*SIZE+u)*4,r=surface[i],g=surface[i+1],b=surface[i+2];
    if(r>195&&g>=112&&g<178&&b>120&&r-g>44)return 'house';
    if(r>226&&g>165&&b<150&&r-g>29)return 'road';
    if(r<183&&g>183&&b>206&&b-r>39)return 'water';
    return null;
  }
  function clampMapView(){
    const half=SIZE/(1+zoomStep*.5)/2;
    viewX=THREE.MathUtils.clamp(viewX,MIN+half,-MIN-half);
    viewZ=THREE.MathUtils.clamp(viewZ,MIN+half,-MIN-half);
  }
  function setMapZoom(step){
    const next=THREE.MathUtils.clamp(Number(step)||0,0,6);
    if(!zoomStep&&next&&player){viewX=player.pos.x;viewZ=player.pos.z;}
    zoomStep=next;clampMapView();zoom.value=String(next);
    const factor=1+next*.5;zoomLevel.value=factor+'×';zoom.setAttribute('aria-valuetext',factor+' times');
    zoomOut.disabled=next===0;zoomIn.disabled=next===6;large.classList.toggle('zoomed',next>0);
    draw();
  }
  zoom.oninput=()=>setMapZoom(zoom.value);
  zoomIn.onclick=()=>setMapZoom(zoomStep+1);
  zoomOut.onclick=()=>setMapZoom(zoomStep-1);
  large.addEventListener('pointerdown',e=>{
    if(!expanded||!zoomStep||pinArmed||mapPan||e.button!==0)return;
    e.preventDefault();large.setPointerCapture(e.pointerId);
    const r=large.getBoundingClientRect(),span=mapBox(large,true).span;
    mapPan={id:e.pointerId,x:e.clientX,y:e.clientY,cx:viewX,cz:viewZ,unitsX:span/r.width,unitsZ:span/r.height};
  });
  large.addEventListener('pointermove',e=>{
    const pan=mapPan;if(!pan||pan.id!==e.pointerId||!expanded)return;
    viewX=pan.cx-(e.clientX-pan.x)*pan.unitsX;viewZ=pan.cz-(e.clientY-pan.y)*pan.unitsZ;clampMapView();draw();
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])large.addEventListener(type,e=>{if(mapPan?.id===e.pointerId)mapPan=null;});
  setMapZoom(0);
  function showMap(on){expanded=on;panel.hidden=!on;if(!on)mapPan=null;minimap.setAttribute('aria-expanded',String(on));if(on){closeChat();hideWheel();draw();}}
  minimap.onclick=()=>{if(now()>=suppressMapClick)showMap(!expanded);};$('lh-map-close').onclick=()=>showMap(false);
  function renderLog(){
    const messages=(inboxes.get(player)||[]).slice(-15), fresh=feed.filter(f=>now()-f.created<6600).slice(-2);
    const key=messages.map(x=>x.created).join('/'), stamp=fresh.map(x=>x.created).join('/');
    if(key!==logKey){logKey=key;log.replaceChildren(...messages.map(event=>{const li=document.createElement('li'),name=document.createElement('b');name.textContent=event.from+' ';li.append(name,document.createTextNode(event.text));return li;}));log.scrollTop=log.scrollHeight;}
    if(stamp!==feedKey){feedKey=stamp;clip.replaceChildren(...fresh.map(f=>{const d=document.createElement('div');d.textContent=f.text;if(f.kind)d.dataset.pin=f.kind;return d;}));}
  }
  function dispatch(text,pos=null,kind=null){
    if(!active||!player||(pos&&!player.alive))return false;
    text=String(text).trim().replace(/[\r\n\t]+/g,' ').slice(0,100);if(!text)return false;
    const members=fighters.filter(f=>f.team===player.team);
    const event={from:short(player.name),text,kind,pos:pos?.clone()||null,team:player.team,created:now()};
    for(const f of members){const list=inboxes.get(f)||[];list.push(event);inboxes.set(f,list.slice(-18));}
    if(pos){pings.delete(player);pings.set(player,event);}
    feed=[...feed.slice(-4),event];renderLog();draw();return true;
  }
  function closeChat(){chat.hidden=true;chatBtn.setAttribute('aria-expanded','false');text.blur();}
  function toggleChat(){if(!chat.hidden){closeChat();return;}showMap(false);hideWheel();chat.hidden=false;chatBtn.setAttribute('aria-expanded','true');renderLog();}
  $('lh-chat-close').onclick=closeChat;chatForm.onsubmit=e=>{e.preventDefault();if(dispatch(text.value)){text.value='';text.focus();}};
  function hoverWheel(at){for(const item of choices.children)item.classList.toggle('lh-quick-hover',item===at);}
  function hideWheel(){hoverWheel(null);wheel.hidden=true;chatBtn.setAttribute('aria-describedby','lh-chat-hint');}
  function openWheel(){if(!active)return;showMap(false);closeChat();wheel.hidden=false;chatBtn.removeAttribute('aria-describedby');}
  const wheelPoint=(r,a)=>[50+r*Math.sin(a*Math.PI/180),50-r*Math.cos(a*Math.PI/180)];
  for(const [i,[phrase]] of msg.entries()){
    const el=document.createElement('button'),label=document.createElement('span'),a=i*45;el.type='button';el.dataset.quick=i;el.setAttribute('aria-label',phrase);label.className='lh-quick-label';label.textContent=phrase;
    const [x,y]=wheelPoint(i%2===0?36:35.5,a);label.style.setProperty('--lx',x+'%');label.style.setProperty('--ly',y+'%');
    const angles=Array.from({length:13},(_,j)=>a-21.9+j*43.8/12);
    const outline=[...angles.map(q=>wheelPoint(49.5,q)),...angles.slice().reverse().map(q=>wheelPoint(17.5,q))];
    el.style.clipPath='polygon('+outline.map(p=>p.map(n=>n.toFixed(2)+'%').join(' ')).join(',')+')';
    el.append(label);el.onclick=()=>{dispatch(phrase);hideWheel();};choices.append(el);
  }
  $('lh-wheel-close').onclick=hideWheel;$('lh-chat-quick').onclick=openWheel;
  chatBtn.addEventListener('pointerdown',e=>{
    if(!active||e.button!==0||commsHold)return;
    e.preventDefault();const q={id:e.pointerId,long:false};commsHold=q;chatBtn.setPointerCapture(e.pointerId);
    q.timer=setTimeout(()=>{if(commsHold===q){q.long=true;openWheel();}},410);
  });
  chatBtn.addEventListener('pointermove',e=>{if(commsHold?.id===e.pointerId&&commsHold.long)hoverWheel(document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-quick]'));});
  chatBtn.addEventListener('pointerup',e=>{
    const q=commsHold;if(!q||q.id!==e.pointerId)return;commsHold=null;clearTimeout(q.timer);
    if(!q.long){toggleChat();return;}
    const at=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-quick],#lh-wheel-close');hoverWheel(null);if(at===document.getElementById('lh-wheel-close')||(at&&choices.contains(at)))at.click();
  });
  chatBtn.addEventListener('pointercancel',()=>{if(commsHold)clearTimeout(commsHold.timer);commsHold=null;});
  chatBtn.addEventListener('click',e=>{if(e.detail===0)toggleChat();});
  function dropPin(x,y){
    if(!player)return;
    const layer=[...(expanded?[large]:[]),mini].find(c=>{const r=c.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;});
    let hit;
    if(layer){const r=layer.getBoundingClientRect(),q=mapBox(layer,layer===large),wx=q.x+(x-r.left)/r.width*q.span,wz=q.z+(y-r.top)/r.height*q.span;
      const pos=groundPoint(wx,wz);if(pos)hit={position:pos,kind:terrainKind(wx,wz)||'place'};
    }else if(!expanded&&!document.elementFromPoint(x,y)?.closest('button,.tbtn,#joy,#lh-chat'))hit=pickWorld(x,y,terrainKind);
    if(hit?.position)dispatch(TYPES[hit.kind]||TYPES.place,hit.position,hit.kind);
  }
  function dropStatus(on){pinArmed=on;for(const el of pins)el.setAttribute('aria-pressed',String(on));$('lh-pin-hint').hidden=!on;}
  function moveGhost(x,y){ghost.style.left=x+'px';ghost.style.top=y+'px';ghost.hidden=false;}
  for(const b of pins){
    b.addEventListener('pointerdown',e=>{
      if(!active||e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);
      pinDrag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    });
    b.addEventListener('pointermove',e=>{if(pinDrag?.id!==e.pointerId)return;if(pinDrag.moved||Math.hypot(e.clientX-pinDrag.x,e.clientY-pinDrag.y)>5){pinDrag.moved=true;moveGhost(e.clientX,e.clientY);}});
    b.addEventListener('pointerup',e=>{
      const q=pinDrag;if(q?.id!==e.pointerId)return;pinDrag=null;ghost.hidden=true;
      if(q.moved){dropStatus(false);dropPin(e.clientX,e.clientY);}else dropStatus(!pinArmed);
    });
    b.addEventListener('pointercancel',()=>{pinDrag=null;ghost.hidden=true;});
    b.addEventListener('click',e=>{if(e.detail===0)dropStatus(!pinArmed);});
  }
  document.addEventListener('pointerdown',e=>{
    if(!pinArmed||!active||e.target.closest('#lh-pin,#lh-map-pin'))return;
    if(e.target.closest('button:not(#lh-map),#lh-map-zoom,.tbtn,#joy,#lh-chat,#lh-comms-wheel'))return;
    e.preventDefault();e.stopPropagation();dropStatus(false);suppressMapClick=now()+420;dropPin(e.clientX,e.clientY);
  },true);
  document.addEventListener('keydown',e=>{
    if(!active)return;
    if(e.key==='Escape'&&(pinArmed||expanded||!chat.hidden||!wheel.hidden)){e.preventDefault();e.stopImmediatePropagation();dropStatus(false);showMap(false);closeChat();hideWheel();}
  },true);
  function closeOverlays(){showMap(false);closeChat();hideWheel();dropStatus(false);}
  text.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation();});
  function reset(){
    active=false;player=null;session=null;fighters=[];pings.clear();inboxes.clear();feed=[];minDraw=0;setMapZoom(0);
    showMap(false);closeChat();hideWheel();dropStatus(false);ghost.hidden=true;marker.hidden=true;text.value='';renderLog();
    if(commsHold)clearTimeout(commsHold.timer);commsHold=null;pinDrag=null;
  }
  function tick(on,match,f,me,storm){
    if(!on||!me){if(active)reset();return;}
    if(match!==session){reset();session=match;active=true;ready();}
    fighters=f;player=me;zone=storm;
    const current=now();if(current-minDraw>125){minDraw=current;draw();renderLog();}
  }
  const projection=new THREE.Vector3();
  function positionPin(){
    const pin=active&&latestPin();if(!pin){marker.hidden=true;return;}
    const p=pin.pos;projection.copy(p).y+=['gun','ammo','armor','kit','wall','nade','loot'].includes(pin.kind)?.78:1.55;projection.project(camera);
    const {x,y,z}=projection;
    if(z>1||z< -1||Math.abs(x)>.91||Math.abs(y)>.88||expanded||!chat.hidden||!wheel.hidden){marker.hidden=true;return;}
    marker.hidden=false;marker.style.left=(x+1)*50+'%';marker.style.top=(1-y)*50+'%';marker.title=pin.text;if(tag.textContent!==pin.text)tag.textContent=pin.text;marker.setAttribute('aria-label',pin.text);
  }
  return {tick,reset,positionPin,closeOverlays,pendingMapAsset:()=>imageRequested?null:worldMap,inspect:()=>({pin:latestPin(),markerAudience:fighters.map(f=>[f.name,f.team,markersFor(f).length]),inbox:fighters.map(f=>[f.name,f.team,(inboxes.get(f)||[]).map(e=>e.text)]),mapReady,mapView:mapBox(large,true)})};
}
