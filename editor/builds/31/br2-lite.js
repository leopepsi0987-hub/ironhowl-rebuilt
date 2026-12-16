// Opt-in mobile shading for New Island (?br2lite): every world material becomes
// a MeshBasicMaterial (one texture fetch, no PBR, no light loops, no normal maps)
// with a baked half-lambert term so terrain, rocks and trunks keep their
// sun-vs-shade direction cue. Constants replicate the New Island rig in
// world.js: hemisphere 0xd9e9ff/0x8c8473 @1.6, sun 0xffe6bd @2.4 from
// (-440,590,260), plus the RoomEnvironment @0.8 averaged into the ambient.
import * as THREE from 'three';

// Default shading for New Island since Build 24 (Fares approved the look and
// 22-35 FPS on his Realme, Dec 16). ?br2full restores the full PBR path;
// ?br2lite still accepted for backwards compatibility with shared links.
export const LITE = !new URLSearchParams(location.search).has('br2full');

const SUN_DIR = new THREE.Vector3(-440, 590, 260).normalize();
// Optional tuning override: ?br2litek=sunScale,skyScale,groundScale,envR,envG,envB
const K = (new URLSearchParams(location.search).get('br2litek') || '').split(',').map(Number);
const kOf = (i, d) => Number.isFinite(K[i]) ? K[i] : d;
const ENV_SKY = new THREE.Color(kOf(3, 1.2), kOf(4, 1.3), kOf(5, 2.2)).multiplyScalar(0.8 / Math.PI);
const ENV_GND = new THREE.Color(kOf(6, 0.5), kOf(7, 0.5), kOf(8, 0.55)).multiplyScalar(0.8 / Math.PI);
const SUN_COL = new THREE.Color(0xffe6bd).multiplyScalar(kOf(0, 1.6) * 2.4 / Math.PI);
const AMB_SKY = new THREE.Color(0xd9e9ff).multiplyScalar(kOf(1, 3.4) * 1.6 / Math.PI).add(ENV_SKY);
const AMB_GROUND = new THREE.Color(0x8c8473).multiplyScalar(kOf(2, 2.8) * 1.6 / Math.PI).add(ENV_GND);

const FRAG_DECL = `
varying vec3 vLiteN;
uniform vec3 uLiteSky,uLiteGround,uLiteSunDir,uLiteSunCol;
`;
const VERT_DECL = 'varying vec3 vLiteN;\n';
const VERT_BODY = `
#include <project_vertex>
{
  vec3 liteN = normal;
  #ifdef USE_INSTANCING
  liteN = mat3(instanceMatrix) * liteN;
  #endif
  vLiteN = normalize(mat3(modelMatrix) * liteN);
}`;
const SHADE = `
{
  vec3 n = normalize(vLiteN);
  diffuseColor.rgb = diffuseColor.rgb * (mix(uLiteGround, uLiteSky, n.y * 0.5 + 0.5) + uLiteSunCol * max(dot(n, uLiteSunDir), 0.0)) + uLiteEmissive;
}`;

const brRig={sky:AMB_SKY,ground:AMB_GROUND,sun:SUN_COL,dir:SUN_DIR};
const crossroadsRig={
  sky:new THREE.Color(1.25,1.22,1.18),ground:new THREE.Color(.68,.57,.47),
  sun:new THREE.Color(.63,.54,.43),dir:new THREE.Vector3(-440,590,260).normalize(),
};
function liteUniforms({sky,ground,sun,dir}=brRig) {
  return { uLiteSky:{value:sky},uLiteGround:{value:ground},uLiteSunDir:{value:dir},uLiteSunCol:{value:sun},uLiteEmissive:{value:new THREE.Color(0,0,0)} };
}

const cache = new Map(), yardCache = new Map();
export function liteMaterial(src, yard = false) {
  const variants=yard?yardCache:cache;
  if (variants.has(src)) return variants.get(src);
  const m = new THREE.MeshBasicMaterial({
    color: src.color || 0xffffff, map: src.map || null, alphaMap: src.alphaMap || null,
    alphaTest: src.alphaTest, alphaToCoverage: src.alphaToCoverage, opacity: src.opacity,
    transparent: src.transparent, side: src.side, forceSinglePass: src.forceSinglePass,
    depthTest: src.depthTest, depthWrite: src.depthWrite, fog: src.fog,
    vertexColors: src.vertexColors, blending: src.blending, toneMapped: src.toneMapped,
    premultipliedAlpha: src.premultipliedAlpha });
  // Self-lit specials (the New Island water) keep their emissive added AFTER
  // shading, the way the lit material applies it, so brightness tuning never
  // scales their glow.
  const emissive = src.emissive && src.emissiveIntensity ? src.emissive.clone().multiplyScalar(src.emissiveIntensity) : null;
  // Some recovered vehicle materials have an emissive factor of white with
  // a texture mask. Never add that factor to every pixel when the mask exists.
  const masked = yard && emissive && src.emissiveMap && src.map;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, liteUniforms(yard?crossroadsRig:brRig));
    if (emissive) sh.uniforms.uLiteEmissive.value = emissive;
    sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    if(masked)sh.uniforms.uLiteEmissiveMap={value:src.emissiveMap};
    const shade=masked?SHADE.replace('+ uLiteEmissive','+ uLiteEmissive * texture2D(uLiteEmissiveMap,vMapUv).rgb'):SHADE;
    sh.fragmentShader = FRAG_DECL + 'uniform vec3 uLiteEmissive;\n' + (masked?'uniform sampler2D uLiteEmissiveMap;\n':'') + sh.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>' + shade);
  };
  m.customProgramCacheKey = () => yard?(masked?'crossroads-lite-masked-v1':'crossroads-lite-basic-v1'):'br2-lite-basic-v1';
  variants.set(src,m);
  return m;
}

// Terrain keeps its four-layer splat (colors from the packed array textures),
// minus the normal-array sampling and PBR lighting.
export function liteTerrainMaterial(src) {
  const layers = src.userData.liteLayers;
  if (!layers) return liteMaterial(src);
  const m = new THREE.MeshBasicMaterial({ map: src.map || null, fog: src.fog, toneMapped: src.toneMapped, side: src.side });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, liteUniforms(), { tc: { value: layers.tc }, aSplat: { value: layers.aSplat } });
    sh.vertexShader = VERT_DECL + 'varying vec2 blendUV;\n' + sh.vertexShader
      .replace('#include <project_vertex>', VERT_BODY)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nblendUV = uv;');
    sh.fragmentShader = FRAG_DECL + 'uniform vec3 uLiteEmissive;\nvarying vec2 blendUV;\nuniform sampler2D aSplat;\nuniform highp sampler2DArray tc;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', layers.splatCode + SHADE);
  };
  m.customProgramCacheKey = () => 'br2-lite-terrain-v1';
  return m;
}

export function liteConvert(root) {
  root.traverse(o => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    const conv = m => (m.userData?.liteLayers ? liteTerrainMaterial(m) : liteMaterial(m));
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
}
