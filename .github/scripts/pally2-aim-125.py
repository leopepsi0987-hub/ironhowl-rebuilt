import os, shutil, subprocess

P = 'editor/builds/125-finished-game-v15-audio/main.js'
s = open(P, encoding='utf-8').read()
if "from './aim-assist.js'" in s:
    print('already patched')
else:
    def rep(old, new, label):
        global s
        n = s.count(old)
        if n != 1:
            raise SystemExit('FAIL %s: expected 1 occurrence, found %d' % (label, n))
        s = s.replace(old, new)
        print('ok', label)

    rep("import { ui, owns, ownedCars } from './ui.js';\n",
        "import { ui, owns, ownedCars } from './ui.js';\nimport { AIM, createAimAssist } from './aim-assist.js';\n",
        'import')

    rep("  G.onTarget = false; G.aimProbeT = 0; G.brAimTarget=null;\n  ui.zoneTint(false);\n",
        "  G.onTarget = false; G.aimProbeT = 0; G.brAimTarget=null;\n  aim.reset();\n  ui.zoneTint(false);\n",
        'startRound reset')

    rep("function backToMenu() {\n  closeBuyView();clearCages();\n",
        "function backToMenu() {\n  aim.reset(); aim.hide();\n  closeBuyView();clearCages();\n",
        'backToMenu reset')

    old_shoot = """  const assistEnabled=IS_TOUCH&&G.assist&&!sniperAim(p);
  const sticky=curMode().br&&assistEnabled;
  const engaged=sticky&&trackBody(G.brAimTarget,p,G.fighters,camera,rayHit,G.assistWin==='wide');
  if(engaged)bodyPoint(engaged,shotDir).sub(shotOrigin).normalize();
  // Preserve the legacy nudge in other modes only.
  if (!sticky && assistEnabled) {
    let bestAng = G.assistWin === 'wide' ? 0.10 : 0.06, bestDir = null, closest = Infinity;
    for (const f of G.fighters) {
      if (f.team === 'blue' || !f.alive) continue;
      const to = new THREE.Vector3(f.pos.x, f.pos.y + f.height * 0.55, f.pos.z).sub(shotOrigin).normalize();
      const ang = to.angleTo(shotDir);
      if (ang < closest) closest = ang;
      if (ang < bestAng) { bestAng = ang; bestDir = to; }
    }
    if (bestDir) shotDir.lerp(bestDir, 0.55).normalize();
    window.__lastAssist = { closest, bent: !!bestDir, ads: !!input.ads, win: G.assistWin };
  } else if (IS_TOUCH) window.__lastAssist = null;
"""
    new_shoot = """  // Single aim-assist path: aim-assist.js pulled the view each frame (step).
  // Keep our world hitscan + spread/recoil; no second correction on the shot.
  window.__lastAssist = aim.state.locked ? { locked: true, lift: aim.state.lift } : null;
"""
    rep(old_shoot, new_shoot, 'playerShoot assist block')

    rep("const lookSensBase = 0.0023;\n",
        "const lookSensBase = 0.0023;\nconst aim = createAimAssist();\n",
        'createAimAssist')

    rep("      // downed: can look around, prone low camera, no movement or actions\n      p._windowCross=null;\n",
        "      // downed: can look around, prone low camera, no movement or actions\n      p._windowCross=null;\n      aim.state.locked = null; aim.hide();\n",
        'downed hide')

    old_look = """      if (p.weapon.def.zoom <= 1) clearScope();
      // look
      const [dx, dy] = consumeLook(lookSensBase * G.sens * (input.ads ? G.adsSens / Math.max(1, p.weapon.def.zoom || 1) : 1)); // pixel-matched ADS (review F2)
      p.yaw -= dx; p.pitch = THREE.MathUtils.clamp(p.pitch - dy * (G.invertY ? -1 : 1), -1.45, 1.45);
      const _magA = new THREE.Vector3(), _magB = new THREE.Vector3();
      // Scope magnet (the scopePull setting): while aiming on touch, drift the view
      // toward the nearest visible enemy inside a small cone.
      if (IS_TOUCH && input.ads && G.scopePull && G.state === 'live' && !p.weapon.melee && !sniperAim(p)) {
        let bestA = 0.07, bestT = null;
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        for (const f of G.fighters) {
          if (!f.alive || f.team === p.team) continue;
          const vx = f.pos.x - p.pos.x, vz = f.pos.z - p.pos.z;
          const d = Math.hypot(vx, vz) || 1;
          const ang = Math.acos(THREE.MathUtils.clamp((fx * vx + fz * vz) / d, -1, 1));
          if (ang < bestA) { _magA.set(p.pos.x, p.pos.y + p.height * .8, p.pos.z); _magB.set(f.pos.x, f.pos.y + f.height * .6, f.pos.z); if (losClear(_magA, _magB)) { bestA = ang; bestT = f; } }
        }
        if (bestT) {
          const wantYaw = Math.atan2(-(bestT.pos.x - p.pos.x), -(bestT.pos.z - p.pos.z));
          let dyaw = wantYaw - p.yaw;
          while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
          p.yaw += THREE.MathUtils.clamp(dyaw, -1.2 * dt, 1.2 * dt);
          const wantPitch = Math.atan2((bestT.pos.y + bestT.height * .6) - (p.pos.y + p.height * .8), Math.hypot(bestT.pos.x - p.pos.x, bestT.pos.z - p.pos.z));
          p.pitch = THREE.MathUtils.clamp(p.pitch + THREE.MathUtils.clamp(wantPitch - p.pitch, -0.9 * dt, 0.9 * dt), -1.45, 1.45);
        }
      }
      p.recoilP = Math.max(0, p.recoilP - dt * 0.35);
"""
    new_look = """      if (p.weapon.def.zoom <= 1) clearScope();
      // look: scoped keeps the game's ADS sensitivity path; hip drag gets the aim-test
      // friction (0.7 while locked) and 0.4x while dragging on FIRE.
      const aimZoom = Math.max(1, p.weapon.def.zoom || 1);
      const aimScoped = !!input.ads && aimZoom > 1;
      let aimLookSens = lookSensBase * G.sens * (input.ads ? G.adsSens / aimZoom : 1); // pixel-matched ADS (review F2)
      if (IS_TOUCH && input.fire) aimLookSens *= 0.4;
      if (!aimScoped && aim.state.locked) aimLookSens *= AIM.friction;
      const aimRawDY = input.lookDY;
      const [dx, dy] = consumeLook(aimLookSens);
      p.yaw -= dx; p.pitch = THREE.MathUtils.clamp(p.pitch - dy * (G.invertY ? -1 : 1), -1.45, 1.45);
      if (aim.state.locked && input.fire) aim.addLift(-aimRawDY * AIM.hip * (IS_TOUCH ? 0.35 : 1.6));
      p.recoilP = Math.max(0, p.recoilP - dt * 0.35);
"""
    rep(old_look, new_look, 'look + scope magnet')

    old_assist = """      // Player-controlled assist, with mode-specific settings and an occlusion check.
      if (!curMode().br && IS_TOUCH && !drivenCar && p.alive && G.scopePull && input.ads && !sniperAim(p)) {
        camera.getWorldPosition(shotOrigin); camera.getWorldDirection(shotDir);
        let bestA = .15, bt = null, bd = 0;
        for (const f of G.fighters) {
          if (f.team === p.team || !f.alive) continue;
          const to = new THREE.Vector3(f.pos.x,f.pos.y+f.height*.55,f.pos.z).sub(shotOrigin), dist=to.length();
          if(dist>Math.min(camera.far,160))continue;
          to.normalize();const ang=to.angleTo(shotDir);
          if (ang < bestA) { bestA=ang;bt=to;bd=dist; }
        }
        if (bt && !rayHit(shotOrigin,bt,Math.max(0,bd-.6))) {
          const want = Math.atan2(-bt.x, -bt.z);
          let dy = want - p.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
          const flat = Math.hypot(bt.x, bt.z);
          const wantP = Math.atan2(bt.y, flat);
          const k = 1 - Math.exp(-7 * dt);
          p.yaw += dy * k;
          p.pitch += THREE.MathUtils.clamp(wantP - p.pitch, -0.6, 0.6) * k;
          window.__lastPull = { ang: bestA, pulled: true };
        } else window.__lastPull = { ang: Infinity, pulled: false };
      } else window.__lastPull = null;
"""
    new_assist = """      // Single aim-assist path (capsules aim test): hysteresis, torso attraction,
      // stored lift, occlusion check. Applies on touch and desktop, hip and scope.
      aim.step(dt, {
        p, camera, fighters: G.fighters, firing: !!input.fire, ads: !!input.ads,
        scope: aimScoped, enabled: G.assist !== false && G.state === 'live' && !drivenCar &&
          !curMode().hangout && !p.weapon.melee && p.alive && !p.downed,
      });
      window.__lastPull = aim.state.locked ? { locked: true, visible: aim.state.visible } : null;
"""
    rep(old_assist, new_assist, 'assist block')

    old_cross = """      const sniper = sniperAim(p);
      const canTrack=IS_TOUCH&&curMode().br&&G.assist&&!drivenCar&&!p.weapon.melee&&!sniper&&G.state==='live';
      let targetPoint=null;
      if(canTrack){
        G.brAimTarget=trackBody(G.brAimTarget,p,G.fighters,camera,rayHit,G.assistWin==='wide');
        if(G.brAimTarget){const v=bodyPoint(G.brAimTarget,new THREE.Vector3()).project(camera);targetPoint=[v.x,v.y];}
      } else G.brAimTarget=null;
      G.aimProbeT=(G.aimProbeT||0)-dt;
      if(G.aimProbeT<=0&&!targetPoint){
        G.aimProbeT=.085;
        camera.getWorldPosition(shotOrigin);camera.getWorldDirection(shotDir);
        G.onTarget=!hg&&!drivenCar&&G.fighters.some(f=>f.alive&&f.team!==p.team)&&!!hitscan(p,shotOrigin,shotDir,G.fighters,200)?.fighter;
      }
      ui.crosshair(p.weapon.def.spread*420*(input.ads?.4:1)+p.weapon.recoil*7,!drivenCar&&!hg&&!scopeOn,!!targetPoint||G.onTarget,targetPoint,sniper);
      showScope(scopeOn, sniper);
      if (scopeOn) scopeEl.classList.toggle('on-target', !!targetPoint || G.onTarget);
"""
    new_cross = """      const sniper = sniperAim(p);
      const spreadPx = p.weapon.def.spread*420*(input.ads?.4:1)+p.weapon.recoil*7;
      G.onTarget = !!aim.state.locked;
      ui.crosshair(spreadPx, false, !!aim.state.locked, null, sniper);
      showScope(scopeOn, sniper);
      if (scopeOn) scopeEl.classList.toggle('on-target', !!aim.state.locked);
      aim.drawHud({
        p, camera, scopeOn, sniper, spreadPx,
        visible: !drivenCar && !hg && G.state === 'live' && p.alive,
      });
"""
    rep(old_cross, new_cross, 'crosshair block')

    rep("    } else {\n      consumeLook(1);\n      // spectate teammate\n",
        "    } else {\n      consumeLook(1);\n      aim.hide();\n      // spectate teammate\n",
        'spectate hide')

    open(P, 'w', encoding='utf-8').write(s)
    print('main.js patched, new size', len(s))

# Claim row (dated, OPEN) in the shared work log.
C = "don't step on me .MD"
c = open(C, encoding='utf-8').read()
if 'pally2/aim-125' in c:
    print('claim row already there')
else:
    if not c.endswith('\n'):
        c += '\n'
    c += """

### Build 125 aim-assist port (from #78)

| Date (Algiers) | Owner | State | Files or paths | Why and what will change | Branch / handoff |
| --- | --- | --- | --- | --- | --- |
| 2026-12-23 | Pally2 | OPEN | `editor/builds/125-finished-game-v15-audio/aim-assist.js`, `editor/builds/125-finished-game-v15-audio/main.js` | Port the capsules aim assist from PR #78 (`pally/aim-default`) to the live Build 125 folder: new `aim-assist.js` (AIM constants, stepAim hysteresis, torso pull, stored lift, 0.4x FIRE drag, occlusion check, FF reticle + scoped reticle; the #78 ?debug readout dropped), and main.js wiring hunks only (look path, single `aim.step` per frame replacing both old scope magnets and the playerShoot nudge, crosshair/reticle, reset on round/menu). No other build, art or launcher touched. | Branch `pally2/aim-125` off main; open for room review, pally merges. Not phone-tested. |
"""
    open(C, 'w', encoding='utf-8').write(c)
    print('claim row added')
