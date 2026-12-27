#!/usr/bin/env python3
"""Build 125 lobby lighting bake: static shadow map rendered once, 9 dynamic
lights folded into sun + hemisphere with warm pools baked into the floor
overlay canvas. Patches main.js and lobby-scene.js in the repo tree (cwd by
default)."""
import sys, os

root = sys.argv[1] if len(sys.argv) > 1 else '.'
base = os.path.join(root, 'editor/builds/125-finished-game-v15-audio')

def patch(name, subs):
    p = os.path.join(base, name)
    s = open(p, encoding='utf-8').read()
    for old, new in subs:
        c = s.count(old)
        assert c == 1, '%s: expected 1 match, got %d for: %s' % (name, c, old[:90].replace('\n', ' '))
        s = s.replace(old, new)
    open(p, 'w', encoding='utf-8').write(s)
    print('patched', name)

# ---------------- lobby-scene.js ----------------
scene = []

scene.append((
r'''  if (renderer && renderer.shadowMap) {
    if (LOW_SHADOW === 'off') renderer.shadowMap.enabled = false;
    else { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  }''',
r'''  if (renderer && renderer.shadowMap) {
    if (LOW_SHADOW === 'off') {
      renderer.shadowMap.enabled = false;
    } else {
      renderer.shadowMap.enabled = true;
      // Baked static shadow (Fares 27 Dec): the hangar rig never moves, so the
      // sun's shadow map is drawn once (autoUpdate off, needsUpdate one frame)
      // instead of re-rendering the whole room every menu frame, with the
      // cheaper 4-tap PCF filter instead of PCFSoft.
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    }
  }
  // Re-run the one-off shadow bake (the renderer is shared with the match).
  function bakeShadow() {
    if (!renderer || !renderer.shadowMap || !renderer.shadowMap.enabled) return;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }'''
))

scene.append((
r'''  for (let i = 0; i < 16; i++) {
    const x = r() * 1024, y = r() * 1024, rad = 60 + r() * 120;
    const rg = g.createRadialGradient(x, y, 2, x, y, rad);
    rg.addColorStop(0, 'rgba(230,228,220,0.09)'); rg.addColorStop(1, 'rgba(230,228,220,0)');
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return c;
}''',
r'''  for (let i = 0; i < 16; i++) {
    const x = r() * 1024, y = r() * 1024, rad = 60 + r() * 120;
    const rg = g.createRadialGradient(x, y, 2, x, y, rad);
    rg.addColorStop(0, 'rgba(230,228,220,0.09)'); rg.addColorStop(1, 'rgba(230,228,220,0)');
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Baked practicals (Fares 27 Dec, lobby lag): the five warm/cool point lights
  // and two pendant SpotLight pools that used to cost a 9-light loop per
  // fragment on every standard material are painted here as soft pools on this
  // same floor overlay, so the lobby runs on the sun + one hemisphere light.
  // Canvas -> world: overlay plane is x -11.15..11.15, z ROOM_MID +- (ROOM_LEN-0.1)/2.
  const Z0 = ROOM_MID - (ROOM_LEN - 0.1) / 2;
  const sPool = (x, z, rad, cr, cg, cb, a) => {
    const cx = (x + 11.15) / 22.3 * 1024, cy = (z - Z0) / (ROOM_LEN - 0.1) * 1024;
    const rx = rad / 22.3 * 1024, ry = rad / (ROOM_LEN - 0.1) * 1024;
    g.save();
    g.translate(cx, cy); g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    rg.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
    rg.addColorStop(0.45, `rgba(${cr},${cg},${cb},${+(a * 0.55).toFixed(3)})`);
    rg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = rg;
    g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
    g.restore();
  };
  sPool(0, 2.5, 5.2, 255, 190, 130, 0.18);      // pendant pool 1 + lamp1 (was SpotLight 68 + Point 7)
  sPool(-6.5, 6.0, 4.4, 255, 190, 130, 0.14);   // pendant pool 2 + lamp2 (was SpotLight 30 + Point 6)
  sPool(6.5, -1.6, 4.0, 255, 190, 130, 0.10);   // lamp3 (was Point 6)
  sPool(0, -2.4, 5.6, 205, 224, 255, 0.12);     // daylight spill at the opening (was Point 5)
  sPool(-8.8, 1.9, 3.4, 255, 168, 105, 0.16);   // ember bay-door lamp (was Point 7)
  return c;
}'''
))

scene.append((
r'''const fillL = new THREE.DirectionalLight(0xb9c7d2, 0.18);
fillL.position.set(3, 6, 12); fillL.target.position.set(0, 1.2, 0); scene.add(fillL, fillL.target);
scene.add(new THREE.HemisphereLight(0xdfe8ef, 0x242826, 0.25));
scene.add(new THREE.AmbientLight(0xdce6ea, 0.03));
// soft daylight spill from the hangar opening so the eye is pulled outside
const openL = new THREE.PointLight(0xdbe9ff, 5, 24, 2); openL.position.set(0, 4.2, FAR_Z + 1.4); scene.add(openL);
const lamp1 = new THREE.PointLight(0xffd2a0, 7, 14, 2); lamp1.position.set(0, 5.8 + CEIL_DY, 2.5); scene.add(lamp1);
const lamp2 = new THREE.PointLight(0xffd2a0, 6, 12, 2); lamp2.position.set(-6.5, 5.4 + CEIL_DY, 6.0); scene.add(lamp2);
const lamp3 = new THREE.PointLight(0xffd2a0, 6, 12, 2); lamp3.position.set(6.5, 5.0 + CEIL_DY, -1.6); scene.add(lamp3);
const bayLamp = new THREE.PointLight(0xffb877, 7, 9, 2); bayLamp.position.set(-9.2, 2.3, 1.9); scene.add(bayLamp);
// warm pendant pools on the floor
const pool = new THREE.SpotLight(0xffc58a, 68, 20, 0.62, 0.8, 2);
pool.position.set(0, 5.72 + CEIL_DY, 2.5); pool.target.position.set(0, 0, 2.5); scene.add(pool, pool.target);
const pool2 = new THREE.SpotLight(0xffc58a, 30, 16, 0.55, 0.85, 2);
pool2.position.set(-6.5, 5.32 + CEIL_DY, 6.0); pool2.target.position.set(-6.5, 0, 6.0); scene.add(pool2, pool2.target);''',
r'''// Baked lighting (Fares 27 Dec: "if it's lighting problem bake the lighting into it").
// Sun (static shadow map, rendered once) + one hemisphere fill is the whole rig.
// The old fill light, ambient, five point practicals and two pendant spot pools
// were 9 extra lights evaluated per fragment on every standard material; their
// spill is now baked into the floor overlay canvas (floorGrimeCanvas) and the
// pendant bulbs stay emissive (M_COOL). One-directional-light + hemisphere
// keeps the hangar's look without flattening it into unlit colour.
scene.add(new THREE.HemisphereLight(0xdfe8ef, 0x2a2d29, 0.46));'''
))

scene.append((
r'''  // 12.1 is the standalone preview's distance; a menu also has an operative
  // standing on the podium, so the same rig sits a little closer and keeps the
  // turntable, rack and opening in frame. Portrait still pulls back for width.
  const LOBBY_CAM_RADIUS = 5.15; // Fares's numbers 20:19 (radius 5.15, fov 80, pitch 0.075, target 1.15/4.30)
  const state = { t: 0, fov: 0 };''',
r'''  // 12.1 is the standalone preview's distance; a menu also has an operative
  // standing on the podium, so the same rig sits a little closer and keeps the
  // turntable, rack and opening in frame. Portrait still pulls back for width.
  const LOBBY_CAM_RADIUS = 5.15; // Fares's numbers 20:19 (radius 5.15, fov 80, pitch 0.075, target 1.15/4.30)
  const camTargetBase = camTarget.clone();
  const state = { t: 0, fov: 0 };'''
))

scene.append((
r'''      const pitch = OC ? OC.pitch : 0.075;
      const cp = Math.cos(pitch);
      const tgt = OC ? new THREE.Vector3(0, OC.ty, OC.tz) : camTarget;''',
r'''      const pitch = OC ? OC.pitch : 0.075;
      const cp = Math.cos(pitch);
      if (OC) camTarget.set(0, OC.ty, OC.tz); else camTarget.copy(camTargetBase);
      const tgt = camTarget; // reused: no per-frame Vector3 allocation'''
))

scene.append((
r'''  return {
    anchors,
    shadow,
    frame,
    update,
    dispose,
    info,''',
r'''  return {
    anchors,
    shadow,
    bakeShadow,
    frame,
    update,
    dispose,
    info,'''
))

patch('lobby-scene.js', scene)

# ---------------- main.js ----------------
main = []

main.append((
r'''function startMatch(deployByAir = false) {
  clearTimeout(G._menuT);
  applyRenderScale(true);''',
r'''function startMatch(deployByAir = false) {
  clearTimeout(G._menuT);
  applyRenderScale(true);
  if (renderer.shadowMap) renderer.shadowMap.autoUpdate = true; // lobby bakes its static shadow map with autoUpdate off'''
))

main.append((
r'''    ui.showMenu(false);ensureWorld('waiting');
    if(G.musicOn)musicStart();''',
r'''    ui.showMenu(false);ensureWorld('waiting');
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = true; // lobby bakes its static shadow map with autoUpdate off
    if(G.musicOn)musicStart();'''
))

main.append((
r'''  lobby.char.group.rotation.y = 0; // model faces +Z, toward the camera
  lobby.scene.add(lobby.char.group);
  playAnim(lobby.char, idleClip());''',
r'''  lobby.char.group.rotation.y = 0; // model faces +Z, toward the camera
  lobby.scene.add(lobby.char.group);
  // the sun's shadow map is baked once for the static hangar: animated lobby
  // extras keep their blob contact shadows and cast nothing dynamic
  lobby.char.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  playAnim(lobby.char, idleClip());'''
))

main.append((
r'''    lobby.scene.add(pet);
    lobby.pet = pet; lobby.petBaseScale=pet.scale.clone();''',
r'''    pet.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    lobby.scene.add(pet);
    lobby.pet = pet; lobby.petBaseScale=pet.scale.clone();'''
))

main.append((
r'''      const car = makeLobbyCar(src.scene, key, { carId, skinId });
      car.position.set(0, -0.018, 0); // tyres sit on the turntable plate, 1.8 cm below the anchor origin''',
r'''      const car = makeLobbyCar(src.scene, key, { carId, skinId });
      car.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      car.position.set(0, -0.018, 0); // tyres sit on the turntable plate, 1.8 cm below the anchor origin'''
))

main.append((
r'''        const m = src.clone(true);
        const box = new THREE.Box3().setFromObject(m);''',
r'''        const m = src.clone(true);
        m.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        const box = new THREE.Box3().setFromObject(m);'''
))

main.append((
r'''  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;''',
r'''  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false; o.receiveShadow = true; // static shadow map is baked before the badge arrives'''
))

main.append((
r'''  refreshGuestStage();
  void stageRankBadge();
}''',
r'''  refreshGuestStage();
  void stageRankBadge();
  if (lobby.stage && lobby.stage.bakeShadow) lobby.stage.bakeShadow();
}'''
))

patch('main.js', main)
