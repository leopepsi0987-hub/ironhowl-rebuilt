import { compactProfiles, COMPACT_KEYS } from './compact-arenas.js';

// All dimensions are Ironhowl world units (metres). Set playable bounds
// independently of roof, cover and terrain texture sizes.
const crossroads = ['Wharf-Hall-worn-concrete','house-wood','Saltcourt-House','Breakwater-Cottage','Tidehouse'];
export const SQUAD_ARENAS = {
  ...compactProfiles,
  crossroads: { label:'CROSSROADS', w:121.5,h:86.4, sky:0xb4cad1,light:0xffe6bd, ground:'dust', accent:0xe8decc, feature:'cross', assets:crossroads, truck:true },
  railhead: { label:'CINDER JUNCTION', w:126,h:84, sky:0xa2adb5,light:0xffe2c0, ground:'rail', accent:0xb7a49c,feature:'rail',assets:['Tideway-Service','Farmstead-Barn','Portside-Provisions'] },
  saltworks: { label:'SALTLOCK QUAY', w:118,h:90, sky:0xadced1,light:0xecf2dd, ground:'dock', accent:0xd1e3d8,feature:'quay',assets:['Beacon-House','Brinehook-Fishing-Shack','Portside-Provisions','Cliffgate-Watchtower'] },
  orchard: { label:'EMBER ORCHARD', w:124,h:92, sky:0xb7c9c4,light:0xffddb4, ground:'orchard', accent:0xd4bf91,feature:'orchard',assets:['Farmstead-Barn','Farmstead-Silo','house-wood','Breakwater-Cottage'] },
  halcyon: { label:'HALCYON PLAZA', w:120,h:88, sky:0xbcd2d8,light:0xffe9c8, ground:'concrete', accent:0xe9e5db,feature:'modern',assets:['01-Halcyon-Civic-Quarter','Windward-Court','Cove-Resort','03-Rookridge-Grandstand','03-Copper-Pump-Market'] },
  crossroadsSmall: { label:'CROSSROADS DEPOT', w:90,h:64, sky:0xb4cad1,light:0xffe6bd,ground:'dust',accent:0xe8decc,feature:'cross',assets:crossroads,truck:true,small:true },
};
export const ARENA_ROTATION=Object.freeze(['crossroads','railhead','saltworks','orchard','halcyon']);
export const SMALL_ARENA_ROTATION=Object.freeze(['garage','crossroadsSmall','echoGallery','moonwell']);
export function arenaAssets(id){
  const p=SQUAD_ARENAS[id];if(!p)return [];
  if(p.compactLayout)return [...COMPACT_KEYS];
  return [ ...p.assets.map(k=>'br2_st_'+k), 'br2_prop_tree','br2_prop_rock', ...(p.truck?['car_truck70']:[]),
    ...new Set([p.ground,'road','plaster','container','concrete','planks','burlap',...(p.feature==='orchard'?['dust']:[])].map(k=>'arena_tex_'+k)), ];
}
