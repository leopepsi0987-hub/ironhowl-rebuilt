# Free Fire map study → Freeport (ffbay)

Research notes for the Free Fire-style BR map added to Build 125. Everything
here was rebuilt from scratch with Ironhowl's own geometry and CC0 photo
textures; no Free Fire art, textures, meshes or map files are copied.

## What was studied

Free Fire's classic BR map **Bermuda** (and Bermuda Remastered) is a compact
island with a high-central landmark and a ring of named districts:

- **Clock Tower** – the west/central compound; a tall dead clock tower with a
  house beside it and four houses below, high ground with a wide view.
- **Factory / Mars Electric / Mill** – industrial north: big tin sheds, a
  chimney, storage yards, boxes and containers for cover.
- **Peak** – the highest ground, a hill with a house and broken buildings; a
  mid-map rush spot.
- **Hangar / Airport** – twin hangars and a runway strip at the south, open
  ground with crates inside the hangs.
- **Graveyard** – a walled, low graveyard with a large old house and tombs as
  cover.
- **Mansion** – a two-storey walled villa compound on the west side.
- **Pochinok / Bimasakti Strip / Katulistiwa** – clusters of two-storey
  concrete houses and single-storey shacks along the roads.
- **Riverside / Shipyard / Rim Nam Village** – the waterfront: warehouses,
  shacks and a pier at the map's edge.
- **Purgatory** (second map) – countryside feel, ski lodge, golf course, campsite,
  country houses; the reference for scattered shacks and open fields.

### House archetypes noted

| Type | What it looks like in FF | What we rebuilt |
| --- | --- | --- |
| Single-storey shack | Concrete/plaster box with a tin or flat roof, one doorway, 1–2 very wide window openings with simple frames | 7.6 × 5.8 m, 2.95 m walls, 2.5–2.8 m wide × 1.4 m tall window holes on front/back/sides, tin or flat roof + door awning |
| Two-storey concrete house | 2 floors, flat roof with parapet, front balcony, wide windows both floors, exterior stair to the upper floor | 9.4 × 7.4 m, 3.15 m floors, balcony + low wall, external concrete stair to a landing door, big 2.2–2.5 m windows |
| Mansion / big house | Wide two-storey villa with columned porch and balcony, walled yard | 16 × 11 m two-storey, 4-column porch, balcony, 26 × 20 m walled yard with a front gate |
| Warehouse / factory | Corrugated tin box, one huge roll-up opening, high strip windows, steel columns inside | 24 × 14 × 7.4 m, 7.5 m wide × 4.8 m opening, high windows, steel columns, roof vents, optional chimney |
| Hangar | Massive tin shed with a wide open front and a control tower | 26 × 20 × 8.4 m with 18 × 5.8 m open front and attached control tower |
| Clock tower | Tall square concrete tower with clock dials and a belfry roof | 7.2 × 7.2 m × 27 m, 4 dials at 22 m, belfry posts and pyramid roof |
| Container stack | Stacked shipping containers as cover | 6 × 2.55 × 2.5 m boxes, 1–2 high, 4 colour tints |

### Palette / materials

Dusty warm concrete and cream plaster, terracotta accents, grey-blue paint,
rusty corrugated metal, galvanised steel, dark asphalt, dry grass/dirt.
Large window openings read as dark rectangles because the interior is open.

## Layout of Freeport (`ffbay`)

Playable arena: −260…260 m (square, flat y = 0). Land runs to ±330 m then drops
to a -4.6 m seabed; sea water plane at y = -1.25 only outside the island —
**no water anywhere inside the playable area**.

```
            -260            -115             0              +115            +260
   -260  +--------------------------------------------------------------------+
         |        Factory (NW)            Mill (NE)                          |
         |   warehouse+chimney+containers  warehouse+silo                    |
   -115  |--------------------------------------- ring road -------------------|
         |   Graveyard    Mansion       Clocktower   Peak      Shipyard       |
         |   walled+chapel  walled      Square       plateau  warehouse+pier  |
      0  |--- main E-W road --------------------------------------------------|
         |   Pochinok village        Katulistiwa     Hangar/airfield          |
   +115  |--------------------------------------- ring road -------------------|
         |   shacks          village houses         hangar+runway              |
   +260  +--------------------------------------------------------------------+
```

- **Clocktower Square** (centre, x 22, z -30): 27 m clock tower on a paved plaza,
  two two-storey houses flanking it, a shack, a small market shed, low walls
  and crates. The tall landmark is visible across the whole map.
- **Factory (NW, −85,−168)**: warehouse with chimney + second hall + container
  stacks and crates.
- **Mill (NE, 105,−172)**: large warehouse, concrete silo with tin cone roof,
  two shacks, containers.
- **Peak (E, 175,−55)**: 22 × 22 m, 2.4 m raised brick plateau with stairs on
  two sides and a two-storey house on top.
- **Shipyard (E edge, 205,55)**: warehouse, two shacks, container stacks and a
  wooden pier running out over the sea past the shoreline.
- **Mansion (W, −180,40)**: walled two-storey villa compound.
- **Graveyard (NW, −165,−95)**: 30 × 24 m walled plot, 40 headstones, small
  chapel and a big house next to it.
- **Pochinok village (SW, −155,160)**: 3 two-storey houses + 3 shacks around a
  lane, low walls and crates.
- **Hangar / airfield (SE, 150,160)**: 26 × 20 m hangar + control tower, two
  shacks, containers, 14 m asphalt runway strip with painted dashes.
- **Katulistiwa (S, 20,198)**: one two-storey house, two shacks, containers.
- **Scattered road shacks**: 10 more houses/shacks and low cover walls along
  the roads, plus 190 instanced trees and 46 rocks from the shared prop GLBs.

Roads: 9 m main N–S and E–W asphalt slabs, a 7 m broken ring at ±115 m, dirt
connectors to each district, plus road centre-line dashes and the runway.
All roads are raised slabs (0.12 m) so they never z-fight the land.

## FPS / phone budget

- All static geometry is merged per 3 × 3 spatial chunk **and** per material
  (`mergeGeometries`): ~112 merged meshes, ~42 k visual triangles, ~26 k
  collision triangles, built in ~0.2 s in Node.
- Chunk meshes frustum-cull themselves (bounding spheres) and are distance
  culled past 540 m (fog ends at 470 m).
- One merged hidden collision mesh, indexed by the existing collision grid +
  BVH (`useCollisionGrid`), so raycasts stay fast.
- Colliders are simple boxes; all buildings sit flat on y = 0, no stairs more
  than 0.35 m rise (MOVE.stepUp = 0.6), no overlapping geometry at the main
  roads.
- The default LITE shading path (`br2-lite.js`) converts every material to
  one-texture basic with baked half-lambert; `?br2full` keeps full PBR.
- Window openings are registered in `world.brWindows` with the same portal
  format the BR2 houses use, so the existing window-crossing move works on
  the ground-floor wide windows.
- New download weight: 5 KTX2 diffuse tiles (`lobby-tex/*.ktx2`, ~1.1 MB) +
  10 small `models/arenas/tex/*.ktx2` tiles (~0.6 MB) + the existing tree/rock
  GLBs (0.4 MB), shared with the other modes where loaded.

## Textures (all CC0, already in the repo)

| Use | File / key | Source |
| --- | --- | --- |
| Concrete floors / slabs | `lobby-tex/floor_diff.ktx2` (Garage Floor) | Poly Haven CC0 – https://polyhaven.com/a/garage_floor |
| Industrial walls (rusty sheet) | `lobby-tex/wall_diff.ktx2` (Rusty Metal Sheet) | Poly Haven CC0 – https://polyhaven.com/a/rusty_metal_sheet |
| Corrugated roofs | `lobby-tex/deck_diff.ktx2` (Corrugated Iron 02) | Poly Haven CC0 – https://polyhaven.com/a/corrugated_iron_02 |
| Steel / columns / vents | `lobby-tex/steel_diff.ktx2` (Metal 049 A) | ambientCG CC0 – https://ambientcg.com/a/Metal049A |
| Diamond plate | `lobby-tex/plate_diff.ktx2` | Poly Haven CC0 – https://polyhaven.com/a/metal_plate |
| Plaster walls | `arena_tex_plaster` (Plaster 004) | ambientCG CC0 – https://ambientcg.com/view?id=Plaster004 |
| Concrete | `arena_tex_concrete` (Concrete 045) | ambientCG CC0 – https://ambientcg.com/view?id=Concrete045 |
| Asphalt roads | `arena_tex_road` (Asphalt 022) | ambientCG CC0 – https://ambientcg.com/view?id=Asphalt022 |
| Grass | `arena_tex_orchard` (Grass 004) | ambientCG CC0 – https://ambientcg.com/view?id=Grass004 |
| Dirt paths | `arena_tex_dust` (Ground 054) | ambientCG CC0 – https://ambientcg.com/view?id=Ground054 |
| Paving / plaza | `arena_tex_dock` (Paving Stones 003) | ambientCG CC0 – https://ambientcg.com/view?id=PavingStones003 |
| Wood / crates / pier | `arena_tex_planks` (Planks 039) | ambientCG CC0 – https://ambientcg.com/view?id=Planks039 |
| Brick (Peak, chimney) | `arena_tex_bay-brick` (Bricks 085) | ambientCG CC0 – https://ambientcg.com/view?id=Bricks085 |
| Containers | `arena_tex_container` (Corrugated Steel 001) | ambientCG CC0 – https://ambientcg.com/view?id=CorrugatedSteel001 |
| Ballast/gravel | `arena_tex_rail` (Gravel 030) | ambientCG CC0 – https://ambientcg.com/view?id=Gravel030 |

## Sources (research)

- Liquipedia Free Fire – Bermuda: https://liquipedia.net/freefire/Bermuda
- Liquipedia Free Fire – Purgatory: https://liquipedia.net/freefire/Purgatory
- GamingOnPhone – Free Fire Bermuda Map Guide (district loot/risk + layout):
  https://gamingonphone.com/guides/free-fire-bermuda-map
- Ge Globo – Free Fire maps (Bermuda/Purgatory/Kalahari locations list):
  https://ge.globo.com/esports/free-fire/noticia/free-fire-conheca-tudo-sobre-os-mapas-kalahari-purgatorio-e-bermuda.ghtml
- Fandom Free Fire Wiki – Bermuda (Peak, Clock Tower, Pochinok, Hangar...):
  https://garenafreefire.fandom.com/wiki/Bermuda
- IGN – Free Fire Maps overview (Purgatory countryside/river): https://www.ign.com/wikis/free-fire/Free_Fire_Maps
- Gamecoach Bermuda tacmap callouts: https://gamecoach.gg/games/free-fire/bermuda

### Reference image URLs (studied only, none copied into the game)

- Bermuda overview map (Liquipedia):
  https://liquipedia.net/commons/images/5/50/Free_Fire_Map_Bermuda_2023.png
- Bermuda tacmap (Gamecoach):
  https://gamecoach.gg/games/free-fire/bermuda/images/bermuda.webp
- Bermuda Remastered map (Maplainer):
  https://www.maplainer.com/_next/image?url=%2Fmaps%2Fbermuda_remastered.jpg&w=3840&q=75
- Clock Tower area (YouTube thumbnail):
  https://i.ytimg.com/vi/raT3lOQFf1M/maxresdefault.jpg
- Peak drone view (Pinterest):
  https://i.pinimg.com/736x/98/4a/bc/984abc8dba1af027d97cbfeaceb48065.jpg
- Purgatory map (Liquipedia):
  https://liquipedia.net/commons/images/thumb/a/a1/Map_FF_Purgatory_allmode.jpeg/600px-Map_FF_Purgatory_allmode.jpeg
- House strategies (double-door / balcony / cemented house thumbnails):
  https://i.ytimg.com/vi/9rvOWj4USvQ/maxresdefault.jpg ,
  https://i.ytimg.com/vi/A_utH0RUur8/maxresdefault.jpg ,
  https://i.ytimg.com/vi/VRMQr5RZxew/maxresdefault.jpg

## How it is wired

- `editor/builds/125-finished-game-v15-audio/ff-manifest.js` – texture asset
  list (`FF_TEX`, `FF_ARENA_TEX`, `FF_KEYS`).
- `assets.js` – `DEFS['ff_tex_*']` KTX2 entries + `matchList('ffbay')` branch.
- `config.js` – `MAPS.ffbay` (arena bounds, sky/fog, camFar, authored spawns).
- `world.js` – builds `composeFfWorld(A)` when `mapId === 'ffbay'`, same
  lighting rig and collision grid as `br2`.
- `main.js` – `?map=ffbay` (or `?ffbay`) boots Last Howl on `ffbay`; the BR
  code paths that special-case `br2` (zone radius, prepared world, transport
  drop, bot far-LOD, actor culling, step sounds, low-quality render scale)
  accept `ffbay` too. Lobby, picker, other modes and `br2` are untouched.
- Open: `editor/build-125.html?map=ffbay` (or `editor/index.html?map=ffbay`
  if it points at Build 125). The mode card still shows LAST HOWL / NEW ISLAND;
  the loading title reads LAST HOWL · FREEPORT.
