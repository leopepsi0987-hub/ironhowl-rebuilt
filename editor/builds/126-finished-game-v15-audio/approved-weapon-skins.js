import * as THREE from 'three';
import { finishCinderSkin, makeCinderCurl } from './cinder-approved.js';
const dir='builds/125-finished-game-v15-audio/skins/';
const row=(id,wep,name,sub,wrap,focal,at,dims)=>Object.freeze({id,wep,name,sub,wrap,focal,at,dims,img:dir+id+'.webp',review:true});
export const APPROVED_SKINS=Object.freeze([
  row('arctic-howl','ak47','ARCTIC HOWL','VYPR-7', 'ak','wolf',[-.99,.057],[.25,.18]),
  row('magma-core','m4a1','MAGMA CORE','CARBINE-9','m4','skull',[-.23,.19],[.39,.24]),
  row('stormstrike','deagle','STORMSTRIKE','DEAGLE','deagle','cobra',[.20,.42],[.46,.30]),
  row('cinder','ak47','CINDER','VYPR-7 · ANIMATED'),
]);
const byId=new Map(APPROVED_SKINS.map(s=>[s.id,s]));
const loader=new THREE.TextureLoader();
const tex=new Map(), cache=new Map();
const paths=s=>s.wrap? [`wrap-${s.wrap}.png`,`wrap-${s.wrap}-em.png`,`surface-${s.focal}.png`]:['cinder-steel.webp','cinder-crest.png'];
function request(path,repeat){
  if(!tex.has(path)){
    const p=loader.loadAsync(dir+path).then(t=>{t.colorSpace=THREE.SRGBColorSpace;if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;}).catch(e=>{tex.delete(path);throw e;});
    tex.set(path,p);
  }
  return tex.get(path);
}
export async function prepareApprovedSkin(id){
  const s=byId.get(id);if(!s||cache.has(id))return true;
  try {cache.set(id,await Promise.all(paths(s).map((p,i)=>request(p,i<2&&!!s.wrap))));return true;}
  catch(e){console.warn('Could not load equipped finish',id,e);return false;}
}
export const approvedSkinPlan=ids=>[...new Set([...ids].flatMap(id=>{const s=byId.get(id);return s&&!cache.has(id)?paths(s).filter(p=>!tex.has(p)).map(p=>dir+p):[];}))];
export const approvedSkinFor=(id,wep)=>byId.get(id)?.wep===wep;
function wrapBasis(root){
  // Same unparented normalization as the approved V4 studio. Store the
  // resulting per-mesh transform in the shader, not in the hand-model scene.
  const r=root.clone(true);let size=new THREE.Box3().setFromObject(r).getSize(new THREE.Vector3());
  if(size.y>=size.x&&size.y>=size.z)r.rotateZ(Math.PI/2);
  else if(size.z>=size.x)r.rotateY(Math.PI/2);
  size=new THREE.Box3().setFromObject(r).getSize(size);
  r.scale.setScalar(2.4/Math.max(size.x,size.y,size.z));
  r.position.sub(new THREE.Box3().setFromObject(r).getCenter(new THREE.Vector3()));
  r.updateMatrixWorld(true);const matrices=[];r.traverse(m=>{if(m.isMesh)matrices.push(m.matrixWorld.clone());});return matrices;
}
export function applyApprovedSkin(root,id,wep,camera){
  const s=byId.get(id), ready=cache.get(id);if(!s||s.wep!==wep||!ready)return false;
  root.userData.approvedSkin=id;
  if(!s.wrap){
    const before=new Set(root.children);finishCinderSkin(root,...ready);
    const fx=makeCinderCurl(root,camera);root.userData.cinder=fx;
    root.userData.cinderParts=root.children.filter(child=>!before.has(child));
    root.traverse(m=>{if(m.isMesh)m.userData.preserveApprovedSkin=true;});
    return true;
  }
  const [map,emissiveMap,focal]=ready, mats=wrapBasis(root);let i=0;
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const local=mats[i++],norm=new THREE.Matrix3().getNormalMatrix(local);
    const mat=new THREE.MeshStandardMaterial({map,emissiveMap,emissive:0xffffff,emissiveIntensity:1.22,metalness:.41,roughness:.43});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{
        focal:{value:focal},focalAt:{value:new THREE.Vector2(...s.at)},focalDims:{value:new THREE.Vector2(...s.dims)},
        focalLocal:{value:local},focalNorm:{value:norm},
      });
      shader.vertexShader='uniform mat4 focalLocal; uniform mat3 focalNorm; varying vec3 focalPos; varying vec3 focalN;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        focalPos = (focalLocal * vec4(position, 1.)).xyz;
        focalN = normalize(focalNorm * normal);`);
      shader.fragmentShader='uniform sampler2D focal; uniform vec2 focalAt; uniform vec2 focalDims; varying vec3 focalPos; varying vec3 focalN;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec2 focalUV = (focalPos.xy - focalAt) / focalDims + .5;
        if (focalN.z < 0.) focalUV.x = 1. - focalUV.x;
        vec4 glowArt = texture2D(focal, clamp(focalUV, 0., 1.));
        float focalMask = glowArt.a * smoothstep(.15, .64, abs(normalize(focalN).z));
        diffuseColor.rgb = mix(diffuseColor.rgb, glowArt.rgb, focalMask);
      `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance = mix(totalEmissiveRadiance, glowArt.rgb * .25, focalMask);`);
    };
    mat.customProgramCacheKey=()=> '125-approved-v4-wrap';
    mesh.userData.preserveApprovedSkin=true;mesh.material=mat;
  });
  return true;
}
export function releaseApprovedSkin(root){
  if(!root?.userData.approvedSkin)return;
  const parts=new Set(root.userData.cinderParts||[]);
  for(const t of root.userData.cinder?.headTextures||[])t.dispose();
  root.traverse(m=>{
    if(parts.has(m)&&!m.isSprite){m.geometry?.dispose();m.material?.map?.dispose();}
    if(m.userData.preserveApprovedSkin||parts.has(m))m.material?.dispose();
  });
  delete root.userData.approvedSkin;
}
