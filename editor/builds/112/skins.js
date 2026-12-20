// Build 112 outfit skins: the 50 approved build89 character skins.
// One outfit = shirt sheet (1024x1024) + jeans sheet (1024x1024) + shoes sheet (512x512),
// authored on the build89 UV layout (no remap) and served from builds/112/skins/.
// The sheets are applied to IronHowl_Shirt_Mat / IronHowl_Jeans_Mat / IronHowl_Shoes_Mat.
export const OUTFIT_BASE = 'builds/112/skins/';
export const OUTFIT_ICON_BASE = 'builds/112/icons/';
export const OUTFIT_MATS = { shirt: 'IronHowl_Shirt_Mat', jeans: 'IronHowl_Jeans_Mat', shoes: 'IronHowl_Shoes_Mat' };
export const OUTFIT_SKINS = [
  { id: 's01', name: 'Scrapwolf', price: 450, tier: 'LEGENDARY', shirt: 's01_scrapwolf_shirt.jpg', jeans: 's01_scrapwolf_jeans.jpg', shoes: 'shoes_boots_brown.jpg', print: 'wolfjaw' },
  { id: 's02', name: 'Neon Ops', price: 200, tier: 'RARE', shirt: 's02_neon_ops_shirt.jpg', jeans: 's02_neon_ops_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's03', name: 'Desert Fang', price: 200, tier: 'RARE', shirt: 's03_desert_fang_shirt.jpg', jeans: 's03_desert_fang_jeans.jpg', shoes: 'shoes_boots_tan.jpg' },
  { id: 's04', name: 'Hollow', price: 200, tier: 'RARE', shirt: 's04_hollow_shirt.jpg', jeans: 's04_hollow_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's05', name: 'Vandal', price: 300, tier: 'EPIC', shirt: 's05_vandal_shirt.jpg', jeans: 's05_vandal_jeans.jpg', shoes: 'shoes_sneakers_white.jpg' },
  { id: 's06', name: 'Ashfall', price: 200, tier: 'RARE', shirt: 's06_ashfall_shirt.jpg', jeans: 's06_ashfall_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's07', name: 'Bloodline', price: 200, tier: 'RARE', shirt: 's07_bloodline_shirt.jpg', jeans: 's07_bloodline_jeans.jpg', shoes: 'shoes_boots_black.jpg', print: 'handprint' },
  { id: 's08', name: 'Cinder', price: 200, tier: 'RARE', shirt: 's08_cinder_shirt.jpg', jeans: 's08_cinder_jeans.jpg', shoes: 'shoes_boots_brown.jpg' },
  { id: 's09', name: 'Glacier', price: 200, tier: 'RARE', shirt: 's09_glacier_shirt.jpg', jeans: 's09_glacier_jeans.jpg', shoes: 'shoes_sneakers_white.jpg', print: 'mountains' },
  { id: 's10', name: 'Rustbucket', price: 400, tier: 'LEGENDARY', shirt: 's10_rustbucket_shirt.jpg', jeans: 's10_rustbucket_jeans.jpg', shoes: 'shoes_boots_brown.jpg' },
  { id: 's11', name: 'Viper', price: 200, tier: 'RARE', shirt: 's11_viper_shirt.jpg', jeans: 's11_viper_jeans.jpg', shoes: 'shoes_boots_olive.jpg' },
  { id: 's12', name: 'Hex', price: 200, tier: 'RARE', shirt: 's12_hex_shirt.jpg', jeans: 's12_hex_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's13', name: 'Tundra', price: 200, tier: 'RARE', shirt: 's13_tundra_shirt.jpg', jeans: 's13_tundra_jeans.jpg', shoes: 'shoes_sneakers_grey.jpg' },
  { id: 's14', name: 'Ember Fox', price: 200, tier: 'RARE', shirt: 's14_ember_fox_shirt.jpg', jeans: 's14_ember_fox_jeans.jpg', shoes: 'shoes_boots_tan.jpg' },
  { id: 's15', name: 'Wraith', price: 300, tier: 'EPIC', shirt: 's15_wraith_shirt.jpg', jeans: 's15_wraith_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's16', name: 'Static', price: 200, tier: 'RARE', shirt: 's16_static_shirt.jpg', jeans: 's16_static_jeans.jpg', shoes: 'shoes_sneakers_black.jpg' },
  { id: 's17', name: 'Marauder', price: 200, tier: 'RARE', shirt: 's17_marauder_shirt.jpg', jeans: 's17_marauder_jeans.jpg', shoes: 'shoes_boots_brown.jpg' },
  { id: 's18', name: 'Nightshift', price: 200, tier: 'RARE', shirt: 's18_nightshift_shirt.jpg', jeans: 's18_nightshift_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's19', name: 'Revolver', price: 200, tier: 'RARE', shirt: 's19_revolver_shirt.jpg', jeans: 's19_revolver_jeans.jpg', shoes: 'shoes_boots_brown.jpg' },
  { id: 's20', name: 'Toxic', price: 400, tier: 'LEGENDARY', shirt: 's20_toxic_shirt.jpg', jeans: 's20_toxic_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's21', name: 'Riptide', price: 200, tier: 'RARE', shirt: 's21_riptide_shirt.jpg', jeans: 's21_riptide_jeans.jpg', shoes: 'shoes_sneakers_white.jpg', print: 'anchor' },
  { id: 's22', name: 'Copperhead', price: 200, tier: 'RARE', shirt: 's22_copperhead_shirt.jpg', jeans: 's22_copperhead_jeans.jpg', shoes: 'shoes_boots_brown.jpg', print: 'snake' },
  { id: 's23', name: 'Frostbite', price: 200, tier: 'RARE', shirt: 's23_frostbite_shirt.jpg', jeans: 's23_frostbite_jeans.jpg', shoes: 'shoes_sneakers_white.jpg', print: 'snowflake' },
  { id: 's24', name: 'Dune Rat', price: 200, tier: 'RARE', shirt: 's24_dune_rat_shirt.jpg', jeans: 's24_dune_rat_jeans.jpg', shoes: 'shoes_boots_tan.jpg' },
  { id: 's25', name: 'Blackout', price: 300, tier: 'EPIC', shirt: 's25_blackout_shirt.jpg', jeans: 's25_blackout_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's26', name: 'Signal', price: 200, tier: 'RARE', shirt: 's26_signal_shirt.jpg', jeans: 's26_signal_jeans.jpg', shoes: 'shoes_sneakers_grey.jpg' },
  { id: 's27', name: 'Pinstripe', price: 200, tier: 'RARE', shirt: 's27_pinstripe_shirt.jpg', jeans: 's27_pinstripe_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's28', name: 'Crimson Tide', price: 200, tier: 'RARE', shirt: 's28_crimson_tide_shirt.jpg', jeans: 's28_crimson_tide_jeans.jpg', shoes: 'shoes_boots_brown.jpg' },
  { id: 's29', name: 'Sage', price: 200, tier: 'RARE', shirt: 's29_sage_shirt.jpg', jeans: 's29_sage_jeans.jpg', shoes: 'shoes_boots_tan.jpg' },
  { id: 's30', name: 'Bone Collector', price: 400, tier: 'LEGENDARY', shirt: 's30_bone_collector_shirt.jpg', jeans: 's30_bone_collector_jeans.jpg', shoes: 'shoes_boots_black.jpg', print: 'skull' },
  { id: 's31', name: 'Overgrown', price: 200, tier: 'RARE', shirt: 's31_overgrown_shirt.jpg', jeans: 's31_overgrown_jeans.jpg', shoes: 'shoes_boots_olive.jpg' },
  { id: 's32', name: 'Blueprint', price: 200, tier: 'RARE', shirt: 's32_blueprint_shirt.jpg', jeans: 's32_blueprint_jeans.jpg', shoes: 'shoes_sneakers_black.jpg' },
  { id: 's33', name: 'Magma', price: 200, tier: 'RARE', shirt: 's33_magma_shirt.jpg', jeans: 's33_magma_jeans.jpg', shoes: 'shoes_boots_black.jpg', print: 'flame' },
  { id: 's34', name: 'Snowblind', price: 200, tier: 'RARE', shirt: 's34_snowblind_shirt.jpg', jeans: 's34_snowblind_jeans.jpg', shoes: 'shoes_sneakers_white.jpg' },
  { id: 's35', name: 'Ironclad', price: 300, tier: 'EPIC', shirt: 's35_ironclad_shirt.jpg', jeans: 's35_ironclad_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's36', name: 'Wasteland', price: 200, tier: 'RARE', shirt: 's36_wasteland_shirt.jpg', jeans: 's36_wasteland_jeans.jpg', shoes: 'shoes_boots_brown.jpg' },
  { id: 's37', name: 'Solar Flare', price: 200, tier: 'RARE', shirt: 's37_solar_flare_shirt.jpg', jeans: 's37_solar_flare_jeans.jpg', shoes: 'shoes_sneakers_white.jpg', print: 'sun' },
  { id: 's38', name: 'Deep Sea', price: 200, tier: 'RARE', shirt: 's38_deep_sea_shirt.jpg', jeans: 's38_deep_sea_jeans.jpg', shoes: 'shoes_boots_black.jpg', print: 'wave' },
  { id: 's39', name: 'Graffiti', price: 200, tier: 'RARE', shirt: 's39_graffiti_shirt.jpg', jeans: 's39_graffiti_jeans.jpg', shoes: 'shoes_sneakers_white.jpg', print: 'star' },
  { id: 's40', name: 'Burnout', price: 400, tier: 'LEGENDARY', shirt: 's40_burnout_shirt.jpg', jeans: 's40_burnout_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's41', name: 'Royal Blood', price: 200, tier: 'RARE', shirt: 's41_royal_blood_shirt.jpg', jeans: 's41_royal_blood_jeans.jpg', shoes: 'shoes_boots_black.jpg', print: 'crown' },
  { id: 's42', name: 'Dust Devil', price: 200, tier: 'RARE', shirt: 's42_dust_devil_shirt.jpg', jeans: 's42_dust_devil_jeans.jpg', shoes: 'shoes_boots_tan.jpg' },
  { id: 's43', name: 'Cyanide', price: 200, tier: 'RARE', shirt: 's43_cyanide_shirt.jpg', jeans: 's43_cyanide_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's44', name: 'Gold Rush', price: 200, tier: 'RARE', shirt: 's44_gold_rush_shirt.jpg', jeans: 's44_gold_rush_jeans.jpg', shoes: 'shoes_boots_brown.jpg', print: 'diamond' },
  { id: 's45', name: 'Mud Dog', price: 300, tier: 'EPIC', shirt: 's45_mud_dog_shirt.jpg', jeans: 's45_mud_dog_jeans.jpg', shoes: 'shoes_boots_brown.jpg' },
  { id: 's46', name: 'Pavement', price: 200, tier: 'RARE', shirt: 's46_pavement_shirt.jpg', jeans: 's46_pavement_jeans.jpg', shoes: 'shoes_sneakers_grey.jpg' },
  { id: 's47', name: 'Redline', price: 200, tier: 'RARE', shirt: 's47_redline_shirt.jpg', jeans: 's47_redline_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's48', name: 'Wildfire', price: 200, tier: 'RARE', shirt: 's48_wildfire_shirt.jpg', jeans: 's48_wildfire_jeans.jpg', shoes: 'shoes_boots_brown.jpg', print: 'flame' },
  { id: 's49', name: 'Silverback', price: 200, tier: 'RARE', shirt: 's49_silverback_shirt.jpg', jeans: 's49_silverback_jeans.jpg', shoes: 'shoes_boots_black.jpg' },
  { id: 's50', name: 'Endzone', price: 400, tier: 'LEGENDARY', shirt: 's50_endzone_shirt.jpg', jeans: 's50_endzone_jeans.jpg', shoes: 'shoes_sneakers_black.jpg' },
];
export function outfitById(id) { return OUTFIT_SKINS.find(o => o.id === id) || null; }
export function outfitUrl(file) { return OUTFIT_BASE + file; }
export function outfitThumb(o) { return OUTFIT_BASE + o.shirt; }
// item-grid icons: t-shirt / jeans silhouettes filled with the outfit sheet
export function outfitShirtIcon(o) { return OUTFIT_ICON_BASE + 'shirt_' + o.id + '.png'; }
export function outfitJeansIcon(o) { return OUTFIT_ICON_BASE + 'jeans_' + o.id + '.png'; }
