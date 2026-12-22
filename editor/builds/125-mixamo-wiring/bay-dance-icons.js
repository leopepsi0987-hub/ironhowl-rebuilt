// Original pose pictograms. Coordinates are defined on a 48px square.
export const BAY_DANCE_ICONS = Object.freeze({
  bboy: ['B-Boy',[19,8], 'M22 15l6 7-6 8M22 15l-8 4-6-4m14 0 11-2 5-6M22 30l-10 4-5 8m15-12 12 1 7 7' ],
  breakdance_1: ['Breakdance 1',[16,31], 'M22 30l7-7 1-7m-8 14-4 6-5 7m9-13 6 6 5-3M30 16l-1-8 7-4m-6 12 10-1 3 5' ],
  breakdance_3: ['Breakdance 3',[20,37], 'M24 32l2-9M24 32l-8 1-7 7m15-8 7 5 7-2M26 23l-6-7-9-3m15 10 8-7 4-9' ],
  gangnam_style: ['Gangnam Style',[24,7], 'M24 15v14m-1-13-9 5 15 3m-4-8 9 4-15 6m5 3-9 6v7m9-13 9 6v7' ],
  hip_hop_dancing: ['Hip Hop',[20,9], 'M22 16l4 13M22 16l-8 6-6-3m14-3 7-4 3-8M26 29l-11 3-5 7m16-10 7 6 9-1' ],
  robot_hip_hop: ['Robot Hip Hop',[24,8], 'M24 15v14M21 16H11v-8m16 8h10v8M24 29h-9v12m9-12h9v12' ],
  thriller: ['Thriller',[17,10], 'M21 17l8 13M21 17l9-3 7 1 3 5m-19-3 9 5 10 1 2 5M29 30l-12 3-3 8m15-11 5 7 8 1' ],
  step_hip_hop: ['Step Hip Hop',[22,8], 'M23 15l2 14M23 16l-10 3-5-6m15 3 9-5 6 3M25 29l-12 2-6 8m18-10 8 7 9 2' ],
  chicken: ['Chicken',[24,8], 'M24 15v14M23 17l-11-4-3 8m14-4 11-4 3 8M24 29l-8 8-6-2m14-6 8 8 6-2' ],
  twist: ['Twist',[23,8], 'M24 15l-2 14M23 16l-11 6 6 6m5-12 10-4 4 8M22 29l-10 5-2 8m12-13 11 4 4 8' ],
  ymca: ['YMCA',[24,7], 'M24 16v13M23 17L12 6m12 11L35 6M24 29l-8 12m8-12 8 12' ],
  macarena: ['Macarena',[24,8], 'M24 15v14M23 16l-12-2 4 9m8-7 12-2-4 9M24 29l-7 12m7-12 7 12' ],
  samba: ['Samba',[21,8], 'M22 15l3 14M22 16l-11-6-4 7m15-1 11-7 5 6M25 29l-13 4-4 8m17-12 9 6 8-1' ],
  northern_soul: ['Northern Soul',[20,9], 'M21 16l6 12M21 16l-12 2-5-7m17 5 12-3 5-7M27 28l-14 1-7 7m21-8 10 8 7 5' ],
  house: ['House',[23,8], 'M23 15l1 14M23 16l-10 8-7-3m17-5 8-9 7 2M24 29l-11 7-8-3m19-4 7 9 9 3' ],
  swing: ['Swing',[22,8], 'M23 15l-1 14M23 16l-12-5-3 9m15-4 11 6 8-3M22 29l-12 8 3 6m9-14 12 5 2 9' ]
});
const torso = {
  bboy:'22 13 29 21 25 32 19 30 24 22 18 16',
  breakdance_1:'19 28 26 22 28 14 33 16 32 25 23 34',
  breakdance_3:'20 30 23 22 29 21 28 32 25 36',
  gangnam_style:'20 14 28 14 28 22 27 31 21 31 20 22',
  hip_hop_dancing:'18 15 24 13 30 28 24 32 22 25',
  robot_hip_hop:'18 14 30 14 28 23 28 30 20 30 20 23',
  thriller:'17 16 24 15 32 28 28 33 24 29',
  step_hip_hop:'19 14 26 14 28 30 21 31 22 22',
  chicken:'20 14 28 14 27 30 21 30',
  twist:'19 14 27 15 25 30 18 29 22 22',
  ymca:'20 15 28 15 27 30 21 30',
  macarena:'20 14 28 14 27 30 21 30',
  samba:'18 14 25 14 28 30 21 31 22 22',
  northern_soul:'17 15 24 14 30 29 23 31 21 23',
  house:'19 14 27 14 27 30 20 30',
  swing:'19 14 27 15 25 30 18 30 22 22',
};
export function bayDanceIcon(id){
  const [,[x,y],pose]=BAY_DANCE_ICONS[id];
  return `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none"><path d="${pose}" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><polygon points="${torso[id]}" fill="currentColor"/><circle cx="${x}" cy="${y}" r="3.8" fill="currentColor"/></svg>`;
}
