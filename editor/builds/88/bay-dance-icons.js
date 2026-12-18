// Original pose pictograms. Coordinates are defined on a 48px square.
export const BAY_DANCE_ICONS = Object.freeze({
  bboy: ['B-Boy',[19,8], 'M22 15l6 7-6 8M22 15l-8 4-6-4m14 0 11-2 5-6M22 30l-10 4-5 8m15-12 12 1 7 7' ],
  breakdance_1: ['Breakdance 1',[16,31], 'M22 30l7-7 1-7m-8 14-4 6-5 7m9-13 6 6 5-3M30 16l-1-8 7-4m-6 12 10-1 3 5' ],
  breakdance_3: ['Breakdance 3',[20,37], 'M24 32l2-9M24 32l-8 1-7 7m15-8 7 5 7-2M26 23l-6-7-9-3m15 10 8-7 4-9' ],
  gangnam_style: ['Gangnam Style',[24,7], 'M24 15v14m-1-13-9 5 15 3m-4-8 9 4-15 6m5 3-9 6v7m9-13 9 6v7' ],
  hip_hop_dancing: ['Hip Hop',[20,9], 'M22 16l4 13M22 16l-8 6-6-3m14-3 7-4 3-8M26 29l-11 3-5 7m16-10 7 6 9-1' ],
  robot_hip_hop: ['Robot Hip Hop',[24,8], 'M24 15v14M21 16H11v-8m16 8h10v8M24 29h-9v12m9-12h9v12' ],
  thriller: ['Thriller',[17,10], 'M21 17l8 13M21 17l9-3 7 1 3 5m-19-3 9 5 10 1 2 5M29 30l-12 3-3 8m15-11 5 7 8 1' ]
});
const torso = {
  bboy:'22 13 29 21 25 32 19 30 24 22 18 16',
  breakdance_1:'19 28 26 22 28 14 33 16 32 25 23 34',
  breakdance_3:'20 30 23 22 29 21 28 32 25 36',
  gangnam_style:'20 14 28 14 28 22 27 31 21 31 20 22',
  hip_hop_dancing:'18 15 24 13 30 28 24 32 22 25',
  robot_hip_hop:'18 14 30 14 28 23 28 30 20 30 20 23',
  thriller:'17 16 24 15 32 28 28 33 24 29',
};
export function bayDanceIcon(id){
  const [,[x,y],pose]=BAY_DANCE_ICONS[id];
  return `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none"><path d="${pose}" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><polygon points="${torso[id]}" fill="currentColor"/><circle cx="${x}" cy="${y}" r="3.8" fill="currentColor"/></svg>`;
}
