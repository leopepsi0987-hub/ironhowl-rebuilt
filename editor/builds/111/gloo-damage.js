import * as THREE from 'three';

// Project a fracture map along the original mesh's local X/Z (width/height).
// All walls share three materials; health changes the material, never the collider.
const sources = new WeakMap();
const maps = [];
function crackMap(stage) {
  if (maps[stage]) return maps[stage];
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 320;
  const g = canvas.getContext('2d');
  g.fillStyle = 'black'; g.fillRect(0, 0, 512, 320);
  g.lineJoin = g.lineCap = 'round';
  const traces = [
    [[0,249],[68,227],[105,191],[139,176],[166,138],[219,129],[246,101],[302,88],[339,53],[373,30],[414,0]],
    [[89,209],[82,165],[55,144],[22,122],[0,116]], [[140,176],[163,207],[190,225],[203,268],[229,293],[230,320]],
    [[218,130],[193,93],[177,82],[181,50],[146,12],[145,0]], [[302,88],[348,113],[375,111],[413,148],[465,164],[512,196]],
    [[163,207],[145,227],[146,259],[117,293],[106,320]], [[374,111],[385,87],[417,63],[433,40]],
    [[0,285],[49,261],[87,261],[145,227],[194,222],[224,189],[266,175],[303,155],[354,174],[378,207],[423,226],[467,225],[512,242]],
    [[78,0],[102,33],[130,47],[126,83],[155,107],[165,138]], [[244,320],[264,290],[255,255],[278,226],[263,175],[245,144],[247,101]],
    [[335,320],[341,287],[324,273],[328,227],[354,174],[371,161],[375,111]], [[508,47],[477,70],[467,106],[426,128],[413,148]],
    [[266,175],[275,198],[278,226],[311,242],[328,227]], [[49,261],[36,243],[29,219],[42,192],[55,144]], [[424,226],[412,261],[426,290],[420,320]],
  ];
  const active = traces.slice(0, stage === 1 ? 7 : traces.length);
  function draw(width,color,shift) {
    g.lineWidth = width; g.strokeStyle = color;
    for (const pts of active) {
      g.beginPath();pts.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x+shift,y-shift));g.stroke();
    }
  }
  draw(stage===1?6:10,'#7f7f7f',0);
  draw(stage===1?2:4,'#fff',-1);
  draw(stage===1?1:2,'#414141',1);
  const tex = new THREE.CanvasTexture(canvas);
  maps[stage] = tex;
  return tex;
}
function iceMaterial(base, stage) {
  let states = sources.get(base);
  if (!states) {states = [base];sources.set(base, states);}
  if (states[stage]) return states[stage];
  const m = states[stage] = base.clone();
  const map = crackMap(stage);
  m.onBeforeCompile = shader => {
    shader.uniforms.glooCracks = {value:map};
    shader.vertexShader = 'varying vec2 glooCrackUv;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nglooCrackUv = vec2((position.x+2.052)/4.014,(position.z+.01)/2.424);');
    shader.fragmentShader = 'uniform sampler2D glooCracks;\nvarying vec2 glooCrackUv;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    float flake = texture2D(glooCracks, glooCrackUv).r;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .47, smoothstep(.09,.55,flake)*.84);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.66,.86,.97), smoothstep(.51,.95,flake)*.79);`);
  };
  m.customProgramCacheKey = ()=>'ih-gloo-fractures-v1';
  return m;
}
export function setGlooDamage(wall, stage) {
  if (wall.stage === stage) return;
  wall.stage = stage;
  wall.mesh.traverse(obj => {
    if (!obj.isMesh) return;
    obj.userData.glooBase ??= obj.material;
    obj.material = iceMaterial(obj.userData.glooBase, stage);
  });
}

const geometry = new THREE.IcosahedronGeometry(1,0);
const shardMat = new THREE.MeshBasicMaterial({color:0x92d9f5});
const pose = new THREE.Object3D();
const active = [];
export function clearGlooShards() {
  for (const s of active) s.mesh.removeFromParent();
  active.length = 0;
}
export function breakGloo(scene, wall, expired) {
  if (active.length >= 6) active.shift().mesh.removeFromParent();
  const count = expired ? 8 : 14, life = expired ? .32 : .48;
  const mesh = new THREE.InstancedMesh(geometry,shardMat,count);
  mesh.name = 'gloo-shards'; mesh.frustumCulled = false;
  const parts = [];
  for (let i=0;i<count;i++) {
    const a = i * 2.39996, r = ((i*7)%13)/13;
    const pos = new THREE.Vector3(Math.cos(a)*(1.3+r), .62+((i*3)%12)*.20, .8+Math.sin(a)*.36);
    pos.applyAxisAngle(THREE.Object3D.DEFAULT_UP,wall.rotation.y).add(wall.position);
    const vel = new THREE.Vector3(Math.cos(a)*(1.2+r*1.8), .35+r*2.0, Math.sin(a)*1.25);
    if (expired) vel.multiplyScalar(.50);
    mesh.setColorAt(i,new THREE.Color().setHSL(.54+r*.045,.48+r*.21,.52+r*.28));
    parts.push({pos,vel,a,r});
  }
  const burst={mesh,life,t:0,parts}; active.push(burst); scene.add(mesh); moveShards(burst);
}
function moveShards(s) {
  const p = s.t/s.life;
  s.parts.forEach(({pos,vel,a,r},i)=>{
    pose.position.copy(pos).addScaledVector(vel,s.t);pose.position.y-=4.3*s.t*s.t;
    pose.rotation.set(a+s.t*8,r+s.t*5,a+s.t*3);
    const size=(.087+r*.21)*(1-p*p);
    pose.scale.set(size*.62,size,size*.52);pose.updateMatrix();s.mesh.setMatrixAt(i,pose.matrix);
  });
  s.mesh.instanceMatrix.needsUpdate=true;
}
export function updateGlooShards(dt) {
  for(let i=active.length-1;i>=0;i--){const s=active[i];s.t+=dt;
    if(s.t>=s.life){s.mesh.removeFromParent();active.splice(i,1);} else moveShards(s);
  }
}
