// BR inventory rule shared by manual pickup, auto-pickup, and backpack UI.
// All quantities are integers; capacity is stored in sixths of one unit.
export const BR_CAP = 200 * 6;
const WEIGHTS = { wall: 7 * 6, nade: 4 * 6, kit: 5 * 6, gun: 10 * 6, ammo: 1 };
export function carryUsed(p, items) {
  let n = WEIGHTS.wall * (items.walls || 0) + WEIGHTS.kit * items.kits;
  n += WEIGHTS.nade * Object.values(items.nades).reduce((sum, count) => sum + count, 0);
  n += Object.values(p.ammoPool || {}).reduce((sum, count) => sum + count, 0);
  for (const w of Object.values(p.slots || {})) if (w && w.id !== 'fists') n += WEIGHTS.gun + (w.ammoType ? w.ammo : 0);
  return n;
}
export function carryFit(p, items, kind, count) {
  return Math.max(0, Math.min(count, Math.floor((BR_CAP - carryUsed(p, items)) / WEIGHTS[kind])));
}
export const gunWeight = w => !w || w.id === 'fists' ? 0 : WEIGHTS.gun + (w.ammoType ? w.ammo : 0);
