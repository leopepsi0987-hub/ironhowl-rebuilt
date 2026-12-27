// Restored original-game items: medkits and the three throwables (frag, flash,
// smoke). Assets come from the recovered original game (bomb.glb, medkit.mp3).
import * as THREE from 'three';

export const NADE_KINDS = ['frag', 'flash', 'smoke'];
export const NADE_INFO = {
  frag:  { fuse: 2.0, name: 'FRAG' },
  flash: { fuse: 1.6, name: 'FLASH' },
  smoke: { fuse: 0,   name: 'SMOKE' },  // puffs on ground impact
};

export function makeItems(opts = {}) {
  return {
    kits: 2, kitHeal: 75, kitTime: 3.0, healing: 0,
    nades: { frag: 2, flash: 2, smoke: 2 }, sel: 'frag',
    live: [],   // { mesh, vel, kind, t, bounced }
    puffs: [],  // { mesh, t, life }
    lowFx: !!opts.lowFx, // ?lowfx=1: cheaper puff spheres and a hard cap on live puffs
  };
}

const GRAV = 22, THROW_SPEED = 14;

export function throwNade(G, world, pos, dir) {
  const it = G.items;
  if (it.nades[it.sel] <= 0) return false;
  it.nades[it.sel]--;
  const kind = it.sel;
  const mesh = (world.nadeProto ? world.nadeProto.clone(true) : new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0x333a40 })));
  mesh.scale.setScalar(0.16);
  mesh.position.copy(pos);
  world.scene.add(mesh);
  const v = dir.clone().normalize();
  v.y += 0.22;
  v.normalize().multiplyScalar(THROW_SPEED);
  it.live.push({ mesh, vel: v, kind, t: 0, bounced: false });
  return true;
}

function capPuffs(G) {
  if (!G.items.lowFx) return;
  while (G.items.puffs.length > 4) {
    const old = G.items.puffs.shift();
    old.mesh.removeFromParent();
  }
}

function explode(G, n, ctx) {
  const { fighters, damage, thrower, uiFlash, playSnd } = ctx;
  const p = n.mesh.position;
  const lowFx = !!G.items.lowFx;
  if (n.kind === 'frag') {
    for (const f of fighters()) {
      if (!f.alive) continue;
      const d = f.pos.distanceTo(p);
      if (d < 6.5) {
        const dmg = Math.round(85 - (d / 6.5) * 70);
        if (dmg > 0) damage(f, dmg, thrower(), false);
      }
    }
    const boom = new THREE.Mesh(new THREE.SphereGeometry(1, lowFx ? 8 : 16, lowFx ? 6 : 12), new THREE.MeshBasicMaterial({ color: 0xffa94d, transparent: true, opacity: 0.85 }));
    boom.position.copy(p); G.items.puffs.push({ mesh: boom, t: 0, life: 0.35, grow: 14 });
    G.items.puffs[G.items.puffs.length - 1].isBoom = true;
    capPuffs(G);
    if (playSnd) playSnd('shotgun', 0.85);
  } else if (n.kind === 'flash') {
    for (const f of fighters()) {
      if (!f.alive || !f.isPlayer) continue;
      if (f.pos.distanceTo(p) < 11 && uiFlash) uiFlash();
    }
    const fl = new THREE.Mesh(new THREE.SphereGeometry(1, lowFx ? 8 : 12, lowFx ? 6 : 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
    fl.position.copy(p); G.items.puffs.push({ mesh: fl, t: 0, life: 0.3, grow: 20 });
    capPuffs(G);
  }
  // smoke handled on impact/fuse below via puffSmoke
}

function puffSmoke(G, scene, pos) {
  const lowFx = !!G.items.lowFx;
  const mat = new THREE.MeshBasicMaterial({ color: 0xc9d2d9, transparent: true, opacity: 0.68, depthWrite: false });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, lowFx ? 9 : 18, lowFx ? 6 : 12), mat);
  s.position.copy(pos); s.position.y += 0.8;
  G.items.puffs.push({ mesh: s, t: 0, life: 8, grow: 0.9, targetR: 3.4, isSmoke: true });
  capPuffs(G);
}

export function updateItems(G, world, dt, ctx) {
  const it = G.items;
  if (!it) return;
  // heal channel
  if (it.healing > 0) {
    it.healing -= dt;
    if (it.healing <= 0) {
      const p = ctx.player();
      if (p && p.alive && p.hp < ctx.maxHp()) { p.hp = Math.min(ctx.maxHp(), p.hp + it.kitHeal); if (ctx.playSnd) ctx.playSnd('medkit', 0.7); }
    }
  }
  // projectiles
  for (let i = it.live.length - 1; i >= 0; i--) {
    const n = it.live[i];
    n.t += dt;
    n.vel.y -= GRAV * dt;
    n.mesh.position.addScaledVector(n.vel, dt);
    n.mesh.rotation.x += dt * 7;
    const groundY = ctx.groundAt(n.mesh.position.x, n.mesh.position.z, n.mesh.position.y);
    let detonate = false;
    if (n.mesh.position.y <= groundY + 0.09) {
      n.mesh.position.y = groundY + 0.09;
      if (n.kind === 'smoke') detonate = true;
      else if (!n.bounced) { n.bounced = true; n.vel.y = Math.abs(n.vel.y) * 0.35; n.vel.x *= 0.55; n.vel.z *= 0.55; }
      else { n.vel.set(0, 0, 0); }
    }
    if (n.kind !== 'smoke' && n.t >= NADE_INFO[n.kind].fuse) detonate = true;
    if (detonate) {
      if (n.kind === 'smoke') puffSmoke(G, world.scene, n.mesh.position);
      else explode(G, n, ctx);
      world.scene.remove(n.mesh);
      it.live.splice(i, 1);
    }
  }
  // puffs
  for (let i = it.puffs.length - 1; i >= 0; i--) {
    const pf = it.puffs[i];
    pf.t += dt;
    if (pf.isSmoke) {
      const k = Math.min(1, pf.t / 0.9);
      pf.mesh.scale.setScalar(0.5 + k * (pf.targetR - 0.5));
      pf.mesh.material.opacity = pf.t > pf.life - 2 ? Math.max(0, 0.68 * ((pf.life - pf.t) / 2)) : 0.68;
    } else {
      pf.mesh.scale.setScalar(1 + pf.t * pf.grow);
      pf.mesh.material.opacity = Math.max(0, 0.9 * (1 - pf.t / pf.life));
    }
    if (pf.t >= pf.life) {
      const sc = pf.mesh.parent; if (sc) sc.remove(pf.mesh);
      it.puffs.splice(i, 1);
    }
  }
}

export function useMedkit(G) {
  const it = G.items;
  if (it.kits <= 0 || it.healing > 0) return 'no';
  it.kits--; it.healing = it.kitTime;
  return 'ok';
}

export function cycleNade(G) {
  const it = G.items;
  const i = NADE_KINDS.indexOf(it.sel);
  it.sel = NADE_KINDS[(i + 1) % NADE_KINDS.length];
  return it.sel;
}
