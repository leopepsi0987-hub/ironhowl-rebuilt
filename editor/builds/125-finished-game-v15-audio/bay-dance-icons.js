import { hudIcon } from './hud-art.js';
// Display labels paired with build-local generated emote images.
export const BAY_DANCE_ICONS = Object.freeze({
  bboy: ['B-Boy'],
  breakdance_1: ['Breakdance 1'],
  breakdance_3: ['Breakdance 3'],
  gangnam_style: ['Gangnam Style'],
  hip_hop_dancing: ['Hip Hop'],
  robot_hip_hop: ['Robot Hip Hop'],
  thriller: ['Thriller']
});
export function bayDanceIcon(id){return BAY_DANCE_ICONS[id]?hudIcon('emote-'+id):'';}
