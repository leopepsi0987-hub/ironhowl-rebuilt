// Slot ownership is separate from which weapon is in hand.
export const SLOTS = ['primary1', 'primary2', 'sidearm', 'melee'];
export function weaponSlotType(id) {
  if (id === 'axe' || id === 'fists') return 'melee';
  if (id === 'deagle' || id === 'knife') return 'sidearm';
  return 'primary';
}
export function initialSlots(selected, make) {
  const type = weaponSlotType(selected);
  const slots = {
    primary1: make(type === 'primary' ? selected : 'ak47'), primary2: null,
    sidearm: make(type === 'sidearm' ? selected : 'deagle'),
    melee: make(type === 'melee' ? selected : 'fists'),
  };
  return {slots, activeSlot: type === 'primary' ? 'primary1' : type};
}
export function slotForPickup(slots, activeSlot, id, replaceHeldPrimary) {
  if (Object.values(slots).some(w => w?.id === id)) return null;
  const type = weaponSlotType(id);
  if (type !== 'primary') return type;
  const empty = ['primary1','primary2'].find(k => !slots[k]);
  return empty || (replaceHeldPrimary && activeSlot.startsWith('primary') ? activeSlot : null);
}
export function removeSlotWeapon(slots, slot, make) {
  const w = slots[slot];
  if (!w || w.id === 'fists') return null;
  slots[slot] = slot === 'melee' ? make('fists') : null;
  return w;
}
