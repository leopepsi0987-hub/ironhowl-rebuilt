import { SRGBColorSpace, NoColorSpace, ClampToEdgeWrapping } from 'three';

// Apply once after GLTFLoader parses the arena, before its first render.
// glTF TEXCOORD_0 is the island atlas; TEXCOORD_1 is world XZ / 12 m.
export async function applyLagoonSplat(gltf, anisotropy = 1) {
  const terrain = gltf.scene.getObjectByName('terrain');
  const mat = terrain?.material;
  const data = mat?.userData;
  if (!data?.texture_indices || !Number.isInteger(data.splatmap_texture)) throw new Error('Lagoon terrain splat metadata missing');
  if (!terrain.geometry.hasAttribute('uv') || !terrain.geometry.hasAttribute('uv1') || !mat.map || !mat.normalMap) throw new Error('Lagoon terrain expects UV0 atlas plus UV1 tiles');
  const parser = gltf.parser;
  const get = async (i, color) => {
    const tex = (await parser.getDependency('texture',i)).clone();
    tex.colorSpace = color;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };
  const indices = data.texture_indices;
  const [mask, rock, sand, asphalt, rockN, sandN, asphaltN] = await Promise.all([
    get(data.splatmap_texture,NoColorSpace), get(indices.rock,SRGBColorSpace), get(indices.sand,SRGBColorSpace), get(indices.asphalt,SRGBColorSpace),
    get(indices.rock_normal,NoColorSpace), get(indices.sand_normal,NoColorSpace), get(indices.asphalt_normal,NoColorSpace),
  ]);
  mask.wrapS=mask.wrapT=ClampToEdgeWrapping;
  const uniforms = { lagoonMask:mask, lagoonRock:rock, lagoonSand:sand, lagoonAsphalt:asphalt, lagoonRockN:rockN, lagoonSandN:sandN, lagoonAsphaltN:asphaltN };
  mat.onBeforeCompile = shader => {
    for (const [key,value] of Object.entries(uniforms)) shader.uniforms[key]={value};
    shader.vertexShader = shader.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nvarying vec2 vLagoonAtlasUv;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvLagoonAtlasUv = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvarying vec2 vLagoonAtlasUv;\n'+Object.keys(uniforms).map(key=>`uniform sampler2D ${key};`).join('\n'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 lagoonW = texture2D(lagoonMask,vLagoonAtlasUv);
      float lagoonSum = dot(lagoonW, vec4(1.0));
      lagoonW = lagoonSum > 1e-5 ? lagoonW / lagoonSum : vec4(1,0,0,0);
      diffuseColor.rgb *= lagoonW.r * texture2D(map,vMapUv).rgb
                        + lagoonW.g * texture2D(lagoonRock,vMapUv).rgb
                        + lagoonW.b * texture2D(lagoonSand,vMapUv).rgb
                        + lagoonW.a * texture2D(lagoonAsphalt,vMapUv).rgb;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 lagoonN = 2.0 * (lagoonW.r * texture2D(normalMap,vNormalMapUv).xyz
                          + lagoonW.g * texture2D(lagoonRockN,vNormalMapUv).xyz
                          + lagoonW.b * texture2D(lagoonSandN,vNormalMapUv).xyz
                          + lagoonW.a * texture2D(lagoonAsphaltN,vNormalMapUv).xyz) - 1.0;
      lagoonN.xy *= normalScale;
      normal = normalize(tbn * lagoonN);
    `);
  };
  mat.customProgramCacheKey = () => 'lagoon-splat-v1';
  mat.needsUpdate = true;
  return { terrain, mat, mask };
}
