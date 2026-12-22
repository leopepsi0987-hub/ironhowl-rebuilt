// Animation-only Gold rig retargets from Ironhowl PR #80, pinned to
// bdbd8116e95467bb90ed316cd22a158437f462e1. Never imported into older builds.
// Only download the packs required by the selectors below. The other approved
// packs are retained as source for later review, not bound to every actor.
export const COMBAT_ANIMATION_USE = Object.freeze({
  1: ['mx_jump_unarmed','mx_pistol_jump','mx_rifle_jump','mx_jump_forward','mx_fall_unarmed','mx_pistol_jump_run'],
  2: ['mx_knockdown','mx_down_crawl','mx_get_up','mx_prone_idle','mx_prone_forward','mx_prone_back'],
  3: ['mx_crouch_walk','mx_prone_left','mx_prone_right','mx_medkit_pill','mx_medkit_inhaler','mx_nade_prone'],
  4: ['mx_crouch_walk_rifle','mx_crouch_left','mx_crouch_right','mx_crouch_back','mx_pistol_walk','mx_prone_to_crouch'],
  5: ['mx_nade_crouch','mx_pistol_idle','mx_pistol_fire','mx_reload','mx_pistol_strafe_left','mx_pistol_strafe_right'],
  6: ['mx_axe_idle','mx_axe_swing','mx_stab','mx_pistol_back','mx_shotgun_fire','mx_draw_rifle'],
  7: ['mx_put_rifle','mx_draw_pistol','mx_holster_pistol','mx_nade_stand','mx_rifle_aim_up','mx_crouch_idle'],
  8: ['mx_crouch_fire','mx_deploy','mx_land_unarmed','mx_land_pistol','mx_land_rifle'],
});
const gold = new Set(Object.values(COMBAT_ANIMATION_USE).flat());
export const isNativeGoldClip = name => gold.has(name);
export const combatAnimationKey = n => `mixamo_${n}`;
