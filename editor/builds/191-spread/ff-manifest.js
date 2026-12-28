// Freeport (ffbay): the Free Fire-style BR island. Asset list only - all
// geometry is built procedurally in ff-world.js from our own
// CC0 photo tiles.
// The photo PBR tiles live in editor/lobby-tex/ (Poly Haven/ambientCG CC0) and
// editor/models/arenas/tex/ (ambientCG CC0); nothing is taken from Free Fire.
export const FF_TEX = {
  ff_tex_floor: 'lobby-tex/floor_diff.ktx2',   // Garage Floor concrete, 2k
  ff_tex_wall: 'lobby-tex/wall_diff.ktx2',     // Rusty Metal Sheet, 1k
  ff_tex_deck: 'lobby-tex/deck_diff.ktx2',     // Corrugated Iron 02, 1k
  ff_tex_steel: 'lobby-tex/steel_diff.ktx2',   // Metal 049 A, 1k
  ff_tex_plate: 'lobby-tex/plate_diff.ktx2',   // Metal Plate, 1k
  // Build 191: main.js bayKeys still asks for 'snd_gogo'; the waiting room plays
  // editor/builds/191-spread/audio/go-go-go.mp3 itself, so the key only needs to exist.
  snd_gogo: 'models/arenas/tex/dust.ktx2',
};

// Shared 512px ambientCG tiles already shipped for the squad arenas.
export const FF_ARENA_TEX = [
  'dust', 'road', 'plaster', 'orchard', 'concrete', 'planks',
  'dock', 'container', 'bay-brick', 'rail',
];

// Keys matchList('ffbay') downloads. Trees and rocks reuse the BR2 prop GLBs.
export const FF_KEYS = [
  ...Object.keys(FF_TEX),
  ...FF_ARENA_TEX.map(k => 'arena_tex_' + k),
  'br2_prop_tree',
  'br2_prop_rock',
];
