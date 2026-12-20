// Intersect steep collision triangles with each movement contact height.
// Then sweep an unbroken horizontal body circle against the resulting segments.
import { Vector3 } from 'three';

const a = new Vector3(), b = new Vector3(), c = new Vector3();
const e1 = new Vector3(), e2 = new Vector3();
const verts = [a, b, c];
export function appendWallSlices(tri, matrix, box, heights, out) {
  a.copy(tri.a).applyMatrix4(matrix);
  b.copy(tri.b).applyMatrix4(matrix);
  c.copy(tri.c).applyMatrix4(matrix);
  e1.subVectors(b, a).cross(e2.subVectors(c, a));
  const lenSq = e1.lengthSq();
  if (lenSq < 1e-14 || e1.y * e1.y >= .58 * .58 * lenSq) return;
  for (const y of heights) {
    let count = 0, ax, az, bx, bz;
    for (let i = 0; i < 3; i++) {
      const u = verts[i], v = verts[(i + 1) % 3];
      if ((u.y > y) === (v.y > y)) continue;
      const t = (y - u.y) / (v.y - u.y);
      const x = u.x + (v.x - u.x) * t, z = u.z + (v.z - u.z) * t;
      if (count++ === 0) { ax = x; az = z; } else { bx = x; bz = z; }
    }
    if (count !== 2 || Math.max(ax, bx) < box.min.x || Math.min(ax, bx) > box.max.x ||
        Math.max(az, bz) < box.min.z || Math.min(az, bz) > box.max.z) continue;
    out.push([ax, az, bx, bz, y]);
  }
}

const EPS = 1e-7;
// Direction is unit length; `far` and a contact's `t` are distance in meters.
// Choose the earliest hit on either side of a segment or either round end.
export function sweepDisk(x, z, dx, dz, far, radius, segments, accepts) {
  let best = null, end = far;
  function consider(t, nx, nz, px, pz, height) {
    if (t < -EPS || t > end || dx * nx + dz * nz >= -EPS) return;
    const hit = { t: Math.max(0, t), nx, nz, x: px, z: pz, y: height };
    if (accepts && !accepts(hit)) return;
    best = hit; end = hit.t;
  }
  function point(px, pz, height) {
    const sx = x - px, sz = z - pz, along = sx * dx + sz * dz;
    if (along >= 0) return;
    const d2 = sx * sx + sz * sz, rr = radius * radius;
    const disc = along * along - d2 + rr;
    if (disc < 0) return;
    const t = d2 < rr ? 0 : -along - Math.sqrt(disc);
    if (t > end) return;
    const hx = sx + t * dx, hz = sz + t * dz, len = Math.hypot(hx, hz);
    if (len > EPS) consider(t, hx / len, hz / len, px, pz, height);
  }
  for (const [ax, az, bx, bz, y] of segments) {
    const vx = bx - ax, vz = bz - az, len = Math.hypot(vx, vz);
    if (len < EPS) { point(ax, az, y); continue; }
    const tx = vx / len, tz = vz / len, qx = -tz, qz = tx;
    const offset = (x - ax) * qx + (z - az) * qz;
    const vel = dx * qx + dz * qz;
    const side = offset >= 0 ? 1 : -1;
    const toward = vel * side;
    if (toward < -EPS) {
      const t = Math.max(0, (radius - Math.abs(offset)) / toward);
      if (t <= end) {
        const at = (x + t * dx - ax) * tx + (z + t * dz - az) * tz;
        if (at >= 0 && at <= len) consider(t, qx * side, qz * side, ax + at * tx, az + at * tz, y);
      }
    }
    point(ax, az, y); point(bx, bz, y);
  }
  return best;
}
