import * as THREE from 'three';

// Only loaded on ?brdiag. Controls are mutually exclusive, have no effect on
// physics or persistence, and never leave altered materials on the game scene.
const labels = new Map([
  ['water','Water'],['tree','Trees'],['leaf','Leaves'],['rock','Rocks'],
  ['buildings','Buildings'],['far','Distant terrain'],['terrain','Terrain / grass'],
]);
function el(tag,text,cls) {
  const n=document.createElement(tag); if(text)n.textContent=text;if(cls)n.className=cls;return n;
}
function button(label, fn) {const b=el('button',label);b.type='button';b.onclick=fn;return b;}

export function createBrDiagnostic(renderer) {
  const root=el('div');root.id='br-diag';root.hidden=true;
  const css=el('style',`#br-diag[hidden],#br-diag [hidden]{display:none!important}
    #br-diag{position:fixed;inset:0;z-index:85;pointer-events:none;font:600 11px/1.35 system-ui;color:#f4f6fa}
    #br-diag button,#br-diag select{pointer-events:auto;color:#f4f6fa;background:#1b2840;border:1px solid #536683;border-radius:6px;padding:5px 8px;font:inherit;min-height:27px}
    #br-diag button[aria-pressed=true]{color:#1b1403;background:#f9c967;border-color:#f9c967}
    #br-diag .bd-badge{position:absolute;top:max(34px,calc(env(safe-area-inset-top) + 29px));left:50%;transform:translateX(-50%);text-align:center;max-width:65vw;width:max-content;background:#10192bea;border-radius:7px;padding:4px 8px;white-space:pre-line}
    #br-diag .bd-open{position:absolute;left:max(8px,env(safe-area-inset-left));bottom:max(52px,calc(env(safe-area-inset-bottom) + 42px))}
    #br-diag .bd-panel{pointer-events:auto;position:absolute;top:50%;left:max(8px,env(safe-area-inset-left));transform:translateY(-50%);width:min(310px,71vw);max-height:calc(100vh - 14px);overflow:auto;background:#0b1425fa;border:1px solid #536683;border-radius:9px;padding:8px;box-sizing:border-box;touch-action:pan-y}
    #br-diag .bd-row{display:flex;flex-wrap:wrap;gap:5px;margin:5px 0}
#br-diag .bd-cat{flex:1;min-width:80px;align-self:center;font-size:12px;color:#cfd8e3}
#br-diag .bd-cats{display:flex;flex-direction:column;gap:4px}
    #br-diag .bd-live{color:#f9d57f;white-space:pre-line;margin:3px 0;font-size:10px}
    #br-diag .bd-result{padding-top:4px;max-height:90px;overflow:auto;font:10px/1.55 ui-monospace,monospace;white-space:pre-wrap}
    #br-diag .bd-hint{color:#c7d3e8;font-size:10px}`);
  document.head.append(css);document.body.append(root);
  const badge=el('div',null,'bd-badge'),panel=el('div',null,'bd-panel');panel.hidden=true;
  let lighting='live',targetSet=null,sample=null,lastText=null,lastPaint=0,stable=0;
  const saved=[];
  const showPanel=(show)=>{panel.hidden=!show;badge.hidden=show;sync();};
  const open=button('BR TEST',()=>showPanel(panel.hidden));open.className='bd-open';
  const title=el('div','New Island performance'); const cats=el('div',null,'bd-cats');
  // Each layer has its own On/Off/Flat state, so combinations can be measured
  // (e.g. Flat Leaves + Baked env).
  const catState=new Map([...labels.keys()].map(k=>[k,'base'])),catButtons=new Map();
  for(const [k,label] of labels){
    const row=el('div',null,'bd-row'),name=el('span',label,'bd-cat');row.append(name);
    const btns=new Map();
    for(const [st,txt] of [['base','On'],['hide','Off'],['flat','Flat']]){
      const b=button(txt,()=>{catState.set(k,st);resetWindow();sync();});btns.set(st,b);row.append(b);
    }
    catButtons.set(k,btns);cats.append(row);
  }
  const lights=el('div',null,'bd-row'),lightButtons=new Map();
  for(const [k,label] of [['live','Live lights'],['off','Lights off'],['baked','Baked env']]){
    const b=button(label,()=>{lighting=k;resetWindow();sync();});lightButtons.set(k,b);lights.append(b);
  }
  const tools=el('div',null,'bd-row');
  const save=button('Save reading',()=>{if(!lastText)return;saved.unshift(lastText.replace(/\n/g,' · '));if(saved.length>12)saved.pop();list.textContent=saved.join('\n');});
  tools.append(save,button('Clear saved',()=>{saved.length=0;list.textContent='';}),button('Close',()=>showPanel(false)));
  const hint=el('div','Each layer mixes freely. Hold the same camera angle for a reading. Hide changes geometry; Flat keeps it. Grass is part of Terrain. Distant terrain = tiles beyond 150 m. Baked env keeps only the precomputed ambient environment.', 'bd-hint');
  const live=el('div',null,'bd-live'),list=el('div',null,'bd-result');panel.append(title,live,cats,lights,tools,hint,list);root.append(badge,open,panel);
  for(const node of [open,panel])for(const name of ['touchstart','touchmove','touchend','pointerdown','pointerup','click'])node.addEventListener(name,e=>e.stopPropagation());
  const flatMats=new Map(),visible=[],materials=[],switchedLights=[], direction=new THREE.Vector3(), prevDir=new THREE.Vector3(),prevPos=new THREE.Vector3();
  const rawRender=renderer.render.bind(renderer),rawSet=renderer.setRenderTarget.bind(renderer);
  let rendered=false,offscreen=0;
  renderer.setRenderTarget=(t,...rest)=>{if(rendered&&t)offscreen++;return rawSet(t,...rest);};
  function resetWindow(){sample=null;lastText=null;stable=0;lastPaint=0;save.disabled=true;}
  function sync(){
    for(const [k,btns] of catButtons)for(const [st,b] of btns)b.setAttribute('aria-pressed',String(st===catState.get(k)));
    for(const [k,b] of lightButtons)b.setAttribute('aria-pressed',String(k===lighting));
  }
  function makeFlat(src){
    if(flatMats.has(src))return flatMats.get(src);
    const m=new THREE.MeshBasicMaterial({color:src.color||0xffffff,map:src.map||null,alphaMap:src.alphaMap||null,
      alphaTest:src.alphaTest,alphaToCoverage:src.alphaToCoverage,opacity:src.opacity,transparent:src.transparent,
      side:src.side,forceSinglePass:src.forceSinglePass,depthTest:src.depthTest,depthWrite:src.depthWrite,
      fog:src.fog,vertexColors:src.vertexColors,blending:src.blending,toneMapped:src.toneMapped,
      premultipliedAlpha:src.premultipliedAlpha});
    flatMats.set(src,m);return m;
  }
  function change(o,state){
    if(!o?.visible)return 0;
    if(state==='hide'){visible.push(o);o.visible=false;return 1;}
    if(state==='flat'){
      if(!o.isMesh)return 0;
      materials.push([o,o.material]);o.material=Array.isArray(o.material)?o.material.map(makeFlat):makeFlat(o.material);return 1;
    }
    return 0;
  }
  function apply(t,cam){
    let changed=0;
    for(const [cat,state] of catState){
      if(state==='base')continue;
      const add=o=>{changed+=change(o,state);};
      if(cat==='water')add(t.water);
      else if(cat==='buildings'){
        for(const o of t.buildings){if(state==='hide')add(o);else if(o.visible)o.traverseVisible(add);}
      } else if(cat==='terrain'||cat==='far'){
        if(!t.tiles.length&&cat==='terrain')add(t.land);
        for(const {mesh,box} of t.tiles)if(cat==='terrain'||box.distanceToPoint(cam.position)>150)add(mesh);
      } else {
        for(const o of t.visual.children){const kind=o.userData.brDiagKind;if(kind===cat||(cat==='leaf'&&kind==='tree'&&o.material.alphaTest>0))add(o);}
      }
    }
    return changed;
  }
  function activeName(){
    const parts=[];
    for(const [cat,state] of catState)if(state!=='base')parts.push((state==='hide'?'Hide ':'Flat ')+labels.get(cat));
    if(lighting==='off')parts.push('Lights off');
    if(lighting==='baked')parts.push('Baked env');
    return parts.length?parts.join(' + '):'Original';
  }
  function hide(){ if(root.hidden)return;root.hidden=true;showPanel(false);resetWindow(); }
  const setReadout=text=>{badge.textContent=text;live.textContent=text;};
  function paint(){
    const name=activeName();
    if(!sample||stable<4){setReadout(`${name} · Hold still`);return;}
    const {ms,count,calls,triangles,passes,size,view,touched}=sample;
    if(count<5||ms<350){setReadout(`${name} · ${view} · sampling`);return;}
    const avg=ms/count,shape=touched?` · ${touched} objects`:'';
    lastText=`${name} · ${view}${shape}\n${(1000/avg).toFixed(1)} FPS · ${Math.round(avg)} ms · ${Math.round(calls/count)} draws · ${Math.round(triangles/count).toLocaleString('en')} tris\n${size} · 1 scene render · ${Math.round(passes/count)} offscreen`;
    setReadout(lastText);save.disabled=false;
  }
  resetWindow();sync();
  return {hide,render(targets,scene,camera,dt){
    if(targetSet!==targets){targetSet=targets;for(const k of catState.keys())catState.set(k,'base');lighting='live';resetWindow();sync();}
    root.hidden=false;
    const oldReset=renderer.info.autoReset;renderer.info.autoReset=false;renderer.info.reset();offscreen=0;rendered=true;
    let touched=0;const originalEnv=scene.environment;
    try {
      touched=apply(targets,camera);
      if(lighting!=='live'){
        scene.traverseVisible(o=>{if(o.isLight){o.visible=false;switchedLights.push(o);}});
        touched+=switchedLights.length;
        if(lighting==='off')scene.environment=null;
      }
      rawRender(scene,camera);
    } finally {
      rendered=false;renderer.info.autoReset=oldReset;
      for(const o of visible)o.visible=true;visible.length=0;
      for(const [o,m] of materials)o.material=m;materials.length=0;
      for(const o of switchedLights)o.visible=true;switchedLights.length=0;
      scene.environment=originalEnv;
    }
    camera.getWorldDirection(direction);
    const view=direction.y<-.65?'Down':direction.y>.53?'Sky':'Forward';
    if(!sample||sample.view!==view||prevDir.dot(direction)<.997||prevPos.distanceToSquared(camera.position)>.35){
      sample={view,ms:0,count:0,calls:0,triangles:0,passes:0,size:`${renderer.domElement.width}×${renderer.domElement.height}`,touched};
      prevDir.copy(direction);prevPos.copy(camera.position);stable=0;lastText=null;save.disabled=true;
    }
    if(++stable>3&&dt>0&&dt<5){
      if(sample.ms>1700){sample.ms*=.75;sample.count*=.75;sample.calls*=.75;sample.triangles*=.75;sample.passes*=.75;}
      sample.ms+=dt*1000;sample.count++;sample.calls+=renderer.info.render.calls;sample.triangles+=renderer.info.render.triangles;sample.passes+=offscreen;sample.touched=touched;
    }
    const now=performance.now();if(now-lastPaint>250){lastPaint=now;paint();}
  }};
}
