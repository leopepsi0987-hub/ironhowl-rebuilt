# Build 101 outfit skins — sheet files

The 50 approved build89 character outfits are wired in Build 101 (`editor/builds/101/skins.js`,
`editor/builds/101/skins-wire.js`). What is still missing here is the artwork itself: the 107
sheet JPEGs.

Drop them into this folder (`editor/builds/101/skins/`) with the exact file names in
`editor/builds/101/skins.js`:

- 50 × `sNN_<name>_shirt.jpg` — 1024×1024 shirt sheet
- 50 × `sNN_<name>_jeans.jpg` — 1024×1024 jeans sheet
- 7 × `shoes_<kind>.jpg` — 512×512 shoes sheet (boots brown/black/tan/olive, sneakers white/black/grey)

All sheets are authored on the build89 player UV layout (no remap) and are applied to the
materials `IronHowl_Shirt_Mat`, `IronHowl_Jeans_Mat`, `IronHowl_Shoes_Mat`. Loaded with
`flipY = true`, same as the approved renders.

Source: the user's files at `pally-skins/build89/` (also the same 107 files zipped there as
`build89-sheets-1024-v2.zip`). Optional: the 50 `sNN_*_front.jpg` renders can go here too and
be used as shop thumbnails; by default a shop card shows the outfit's shirt sheet.

Until the sheets are here, Build 101 shows the OUTFITS shop tab locked (it probes
`builds/101/skins/s01_scrapwolf_shirt.jpg` on load) and both the lobby character and the player
keep the stock textures.
