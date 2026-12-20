// Vetted ground-level arrivals on the existing Friend Island plaza.
// On this map asset the water mesh's highest bound is y=0.666 m.
const PLAZA_ARRIVALS = [[-115,25],[-121,31],[-109,-29],[-37,7]];
const SUPPORT = [[-1.3,0],[1.3,0],[0,-1.3],[0,1.3]];

export function pickFriendArrival(groundAt, spawnClear, random = Math.random) {
  const first = Math.floor(random() * PLAZA_ARRIVALS.length);
  for (let i = 0; i < PLAZA_ARRIVALS.length; i++) {
    const [x,z] = PLAZA_ARRIVALS[(first+i) % PLAZA_ARRIVALS.length];
    // Cast from above the plaza. Don't pick a roof or a submerged ramp.
    const y = groundAt(x,z,90,95);
    if (y === null || y < .72 || y > 1.1 || !spawnClear(x,y,z)) continue;
    if (SUPPORT.some(([dx,dz]) => {
      const near = groundAt(x+dx,z+dz,90,95);
      return near === null || near < .67 || Math.abs(near-y) > .14;
    })) continue;
    return [x,y,z];
  }
  // Preserve the old arrival route if replacement assets no longer fit.
  return null;
}
