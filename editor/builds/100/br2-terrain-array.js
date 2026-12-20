import * as THREE from 'three';

const arrayFormats = new Set([
  THREE.RGB_ETC2_Format, THREE.RGBA_ETC2_EAC_Format,
  THREE.RGBA_ASTC_4x4_Format, THREE.RGBA_BPTC_Format,
]);

function packLayers(layers) {
  const first = layers[0], { width, height } = first.image;
  if (!arrayFormats.has(first.format) || !first.mipmaps?.length) return null;
  if (!layers.every(t => t.isCompressedTexture && t.format === first.format && t.type === first.type &&
    t.colorSpace === first.colorSpace && t.minFilter === first.minFilter && t.magFilter === first.magFilter &&
    t.anisotropy === first.anisotropy && t.mipmaps.length === first.mipmaps.length &&
    t.image.width === width && t.image.height === height)) return null;
  if (!first.mipmaps.every((m, i) => layers.every(t => {
    const other = t.mipmaps[i];
    return other.width === m.width && other.height === m.height && other.data.byteLength === m.data.byteLength;
  }))) return null;
  const mipmaps = first.mipmaps.map((m, i) => {
    const data = new Uint8Array(m.data.byteLength * layers.length);
    layers.forEach((t, layer) => data.set(t.mipmaps[i].data, layer * m.data.byteLength));
    return { data, width: m.width, height: m.height };
  });
  const array = new THREE.CompressedArrayTexture(mipmaps, width, height, layers.length, first.format, first.type);
  array.colorSpace = first.colorSpace;
  array.wrapS = array.wrapT = THREE.RepeatWrapping;
  array.minFilter = first.minFilter; array.magFilter = first.magFilter;
  array.anisotropy = first.anisotropy;
  array.needsUpdate = true;
  return array;
}

const chooseLayers = `
  vec4 weights = max(texture2D(aSplat,blendUV),0.0);
  weights /= max(0.0001,dot(weights,vec4(1.0)));
  bool pair01=weights.r>=weights.g,pair23=weights.b>=weights.a;
  float va=pair01?weights.r:weights.g,vb=pair23?weights.b:weights.a;
  float va2=pair01?weights.g:weights.r,vb2=pair23?weights.a:weights.b;
  bool aWins=va>=vb;
  float i0=aWins?(pair01?0.0:1.0):(pair23?2.0:3.0);
  float w0=max(va,vb),w1=aWins?max(va2,vb):max(va,vb2);
  float i1=aWins?(va2>=vb?(pair01?1.0:0.0):(pair23?2.0:3.0)):(va>=vb2?(pair01?0.0:1.0):(pair23?3.0:2.0));
  float ratio=w0/max(.0001,w0+w1);
  // Keep the full blend on mixed terrain. The fast path drops no more than
  // half a percent of the normalized weights, with both original mipmapped
  // textures and tangent-space normals intact.
  bool two=(w0+w1)>=.995;
`;
function blend(tex) {
  const two = `texture(${tex},vec3(vMapUv,i0)).rgb*ratio + texture(${tex},vec3(vMapUv,i1)).rgb*(1.0-ratio)`;
  const four = [0,1,2,3].map(i=>`texture(${tex},vec3(vMapUv,${i}.0)).rgb*weights[${i}]`).join('+');
  return `(two?(${two}):(${four}))`;
}

export function useTerrainLayerArrays(mat, sources, renderer) {
  const gl = renderer.getContext();
  if (!renderer.capabilities.isWebGL2 || !renderer.initTexture || gl.isContextLost() ||
    gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) < 4) return false;
  let colors, normals;
  try {
    colors = packLayers([sources[0],sources[2],sources[4],sources[6]]);
    normals = packLayers([sources[1],sources[3],sources[5],sources[7]]);
    if (!colors || !normals) { colors?.dispose(); normals?.dispose(); return false; }
    // Some drivers expose a compressed format for 2D but reject arrays.
    // Validate the upload before replacing the stock material.
    renderer.initTexture(colors); renderer.initTexture(normals);
    if (gl.getError() !== gl.NO_ERROR) { colors.dispose(); normals.dispose(); return false; }
  } catch (error) {
    colors?.dispose(); normals?.dispose();
    console.warn('[br2] using standard terrain texture path',error);
    return false;
  }
  const splat = sources[8];
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tc:{value:colors},tn:{value:normals},aSplat:{value:splat} });
    sh.vertexShader = 'varying vec2 blendUV;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nblendUV = uv;');
    sh.fragmentShader = ('varying vec2 blendUV;\nuniform sampler2D aSplat;\nuniform highp sampler2DArray tc,tn;\n' + sh.fragmentShader)
      .replace('#include <map_fragment>', `${chooseLayers}\n diffuseColor.rgb *= ${blend('tc')};`)
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE
        vec3 mapN=${blend('tn')}; mapN=mapN*2.0-1.0; mapN.xy*=normalScale; normal=normalize(tbn*mapN);
        #else
        #include <normal_fragment_maps>
        #endif`);
  };
  mat.customProgramCacheKey = () => 'br2-splat-array-v1';
  // Lets the lite mobile-shading material reuse the packed layers and splat code.
  mat.userData.liteLayers = { tc: colors, aSplat: splat, splatCode: chooseLayers + '\n diffuseColor.rgb *= ' + blend('tc') + ';' };
  mat.needsUpdate = true;
  return true;
}
