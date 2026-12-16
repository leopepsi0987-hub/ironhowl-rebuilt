// Lagoon Isle (Fares's new island): terrain material + world setup.
// The terrain material carries splat metadata in material.userData:
//   splatmap_texture, splatmap_texcoord, tile_texcoord, tile_repeat_m,
//   channels, texture_indices
// The GLTFLoader applies only the base grass layer. The tested splat
// adapter comes from the arena preview task; until then we DETECT and
// REPORT the metadata and keep the default material (known-not-final).
export function applyLagoonTerrain(root) {
  const applied = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const u = (o.material && o.material.userData) || {};
    if (u.splatmap_texture !== undefined || u.texture_indices !== undefined) {
      applied.push({ mesh: o.name, material: o.material.name, splatmap: u.splatmap_texture, channels: u.channels, textureIndices: u.texture_indices, tileRepeat: u.tile_repeat_m, adapter: 'pending' });
    }
  });
  return applied;
}
