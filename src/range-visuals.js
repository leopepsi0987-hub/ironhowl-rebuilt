import * as THREE from 'three';

function seedRandom(seed) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
}

// Color and relief are drawn together so the shaded cracks follow the surface detail.
export function finishFrostWall(model, anisotropy) {
  const size = 512;
  const ice = document.createElement('canvas');
  const relief = document.createElement('canvas');
  for (const c of [ice, relief]) c.width = c.height = size;
  const ctx = ice.getContext('2d'), h = relief.getContext('2d');
  const rand = seedRandom(17216);
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#759fae'); grad.addColorStop(.45, '#c9e9ef'); grad.addColorStop(1, '#6898af');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, size, size);
  h.fillStyle = '#929292'; h.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const x = rand() * size, y = rand() * size, r = 0.7 + rand() * 4.8;
    const shade = rand();
    ctx.fillStyle = shade > .47 ? 'rgba(241,254,255,.18)' : 'rgba(12,52,70,.13)';
    h.fillStyle = shade > .47 ? 'rgba(255,255,255,.19)' : 'rgba(0,0,0,.15)';
    for (const c of [ctx, h]) { c.beginPath(); c.ellipse(x, y, r, r * .46, -.46, 0, Math.PI * 2); c.fill(); }
  }
  for (let i = 0; i < 30; i++) {
    let x = rand() * size, y = rand() * size, a = rand() * Math.PI * 2;
    for (const c of [ctx, h]) { c.beginPath(); c.moveTo(x, y); }
    for (let j = 0; j < 6; j++) {
      a += (rand() - .5) * 1.8;
      const len = 12 + rand() * 35;
      x += Math.cos(a) * len; y += Math.sin(a) * len;
      for (const c of [ctx, h]) c.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(17,66,87,.55)'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(236,255,255,.64)'; ctx.lineWidth = .8;
    ctx.save(); ctx.translate(1.5, -1.5); ctx.stroke(); ctx.restore();
    h.strokeStyle = 'rgba(5,5,5,.72)'; h.lineWidth = 2.1; h.stroke();
  }
  function map(canvas, color) {
    const tex = new THREE.CanvasTexture(canvas);
    if (color) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.6, 1.6); tex.anisotropy = Math.min(8, anisotropy);
    return tex;
  }
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xd4ebff, map: map(ice, true), bumpMap: map(relief, false), bumpScale: .14,
    roughness: .37, metalness: .04, clearcoat: .62, clearcoatRoughness: .28,
    emissive: 0x17435a, emissiveIntensity: .17,
  });
  const box = new THREE.Box3().setFromObject(model);
  const s = box.getSize(new THREE.Vector3());
  const scale = Math.min(3.6 / s.x, 2.5 / s.y);
  model.scale.setScalar(scale);
  const fitted = new THREE.Box3().setFromObject(model, true);
  fitted.getCenter(s);
  model.position.set(-s.x, -fitted.min.y, -s.z);
  model.traverse(o => { if (o.isMesh) o.material = material; });
  const root = new THREE.Group(); root.add(model);
  return root;
}

export function finishCinderSkin(gun, wear) {
  wear.wrapS = wear.wrapT = THREE.RepeatWrapping;
  wear.colorSpace = THREE.SRGBColorSpace;
  gun.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const mat = mesh.material.clone();
    mat.color.set(0xaca1a5); mat.roughness = .49; mat.metalness = .22;
    mat.onBeforeCompile = shader => {
      shader.uniforms.cinderWear = { value: wear };
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_pars_fragment>',
        '#include <map_pars_fragment>\nuniform sampler2D cinderWear;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 wear = texture2D(cinderWear, vMapUv * vec2(1.7, 1.35)).rgb;
        float detail = clamp(dot(diffuseColor.rgb, vec3(.22,.70,.08)) * 1.8, .05, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.58,.46,.49), wear * (.45 + detail * .94), .75);
      `);
    };
    mat.customProgramCacheKey = () => 'range-cinder-steel-v1';
    mesh.material = mat;
  });
}

// The snake is one animated strip in the model's coordinate space, plus a head
// mesh riding the end of the same path. Everything inherits the model's motion.
const Z_AXIS = new THREE.Vector3(0, 0, 1);
export function makeCinderCurl(gun, camera) {
  const box = new THREE.Box3().setFromObject(gun, true);
  const c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3());
  const len = Math.max(d.x, d.y, d.z);

  // snake path: coils around the barrel, tail at u=0, head at u=1
  const T = { v: 0 };
  function pathPoint(u, t, out, radial) {
    const a = u * Math.PI * 4.65 - t * 2.8;
    const taper = THREE.MathUtils.smoothstep(u, .52, .85);
    const xRad = len * .062;
    const yRad = len * .052;
    const wobble = 1 + .05 * Math.sin(u * 34 - t * 5.5);
    out.set(
      c.x + Math.cos(a) * xRad * wobble,
      c.y + d.y * (.26 + .035 * Math.sin(u * 5)) + Math.sin(a) * yRad * wobble,
      c.z + d.z * (-.35 + .74 * u)
    );
    // leave the coil near the end and run straight to the muzzle, so the head
    // seats at the barrel tip facing forward instead of swinging on the coil arc
    const k = THREE.MathUtils.smoothstep(u, .78, 1) ** 2;
    if (k > 0) {
      out.x = THREE.MathUtils.lerp(out.x, c.x + d.x * .05, k);
      out.y = THREE.MathUtils.lerp(out.y, c.y + d.y * .30, k);
      out.z = THREE.MathUtils.lerp(out.z, c.z + d.z * .58, k);
    }
    if (radial) radial.set(Math.cos(a), Math.sin(a), 0).normalize();
    return out;
  }

  const count = 96;
  function buildStrip(opacityScale, additive) {
    const vertices = new Float32Array((count + 1) * 6), uv = [], index = [];
    for (let i = 0; i <= count; i++) {
      uv.push(i / count, 0, i / count, 1);
      if (i < count) { const j = 2 * i; index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    }
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(vertices, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pos);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    const uniforms = { time: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `varying vec2 vRibbon;
        void main(){vRibbon=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 vRibbon; uniform float time;
        void main(){
          float x=vRibbon.x, y=vRibbon.y;
          float wave=.5+.5*sin(x*34.-time*9.);
          float shape=smoothstep(.0,.10,y)*(1.-smoothstep(.90,1.,y));
          float ends=smoothstep(.0,.04,x)*(1.-smoothstep(.94,1.,x));
          float heat=(1.-smoothstep(.12,.55,y))*(.78+.22*wave);
          // near-black body into deep crimson glow
          vec3 col=mix(vec3(.022,.002,.008),vec3(.42,.004,.060),heat);
          float alpha=ends*shape*(.90+.10*wave);
          ${additive
            ? 'gl_FragColor=vec4(col*alpha*' + opacityScale.toFixed(2) + ', alpha*.12);'
            : 'gl_FragColor=vec4(col, alpha*' + opacityScale.toFixed(2) + ');'}
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false; mesh.frustumCulled = false;
    gun.add(mesh);
    return { mesh, pos, uniforms };
  }
  const body = buildStrip(1.0, false);
  const halo = buildStrip(1.0, true);

  // head: skull + tapered snout + lower jaw + side-mounted glowing eyes + forked tongue
  const head = new THREE.Group();
  const skullMat = new THREE.MeshStandardMaterial({ color: 0x24060b, roughness: .45, metalness: .15, emissive: 0x5a0212, emissiveIntensity: .35 });
  const L = len * .06;
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.x = rx; head.add(m); return m;
  };
  add(new THREE.SphereGeometry(L, 14, 10), skullMat, 0, 0, -L * .1, .8, .62, 1.45);          // skull
  const snout = new THREE.Mesh(new THREE.ConeGeometry(L * .68, L * 2.4, 10), skullMat);
  snout.geometry.rotateX(Math.PI / 2); snout.position.set(0, -L * .12, L * 2.0); snout.scale.set(.9, .7, 1); head.add(snout);
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(L * .5, L * 1.35, 8), skullMat);
  jaw.geometry.rotateX(Math.PI / 2); jaw.position.set(0, -L * .6, L * 1.7); jaw.rotation.x = .24; jaw.scale.set(.8, .5, 1); head.add(jaw);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a3c });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x14000a });
  for (const sx of [-1, 1]) {
    add(new THREE.SphereGeometry(L * .34, 10, 8), eyeMat, sx * L * .62, L * .2, L * .42, 1, 1.05, 1.3);
    add(new THREE.SphereGeometry(L * .12, 8, 6), pupilMat, sx * L * .82, L * .2, L * .48, .5, 1.5, .8);
  }
  const tongue = new THREE.MeshBasicMaterial({ color: 0xc4102c });
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(L * .07, L * .06, L * .7), tongue);
    f.position.set(sx * L * .12, -L * .55, L * 3.7); f.rotation.y = sx * .35; head.add(f);
  }
  const stem = new THREE.Mesh(new THREE.BoxGeometry(L * .08, L * .06, L * .9), tongue);
  stem.position.set(0, -L * .55, L * 3.3); head.add(stem);
  const glow = new THREE.PointLight(0xa4031f, 0, len * 2.6, 1.8);
  head.add(glow);
  head.visible = false;
  gun.add(head);

  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), R = new THREE.Vector3(), F = new THREE.Vector3(), CAM = new THREE.Vector3(), W = new THREE.Vector3();
  let t = 0;
  return { ribbon: body.mesh, update(dt, visible) {
    body.mesh.visible = halo.mesh.visible = head.visible = visible;
    if (!visible) { glow.intensity = 0; return; }
    t += dt;
    body.uniforms.time.value = halo.uniforms.time.value = t;
    const du = 1 / count;
    gun.worldToLocal(CAM.copy(camera.position));
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      pathPoint(u, t, P0, R);
      pathPoint(Math.min(u + du, 1), t, P1);
      pathPoint(Math.max(u - du, 0), t, P2);
      F.subVectors(P1, P2).normalize();               // tangent along the body
      W.subVectors(CAM, P0).cross(F);                 // face the camera: reads as a round body
      if (W.lengthSq() < 1e-8) W.copy(R); else W.normalize();
      // body thickness: thin tail, full mid-body, tucking under the head
      const thick = len * .13 * (0.22 + 0.78 * THREE.MathUtils.smoothstep(u, .02, .25))
        * (1 - .5 * THREE.MathUtils.smoothstep(u, .86, 1));
      const breathe = .92 + .16 * (.5 + .5 * Math.sin(u * 27 - t * 5));
      const w = thick * breathe * .5;
      body.pos.setXYZ(i * 2, P0.x - W.x * w, P0.y - W.y * w, P0.z - W.z * w);
      body.pos.setXYZ(i * 2 + 1, P0.x + W.x * w, P0.y + W.y * w, P0.z + W.z * w);
      const wh = w * 1.55;
      halo.pos.setXYZ(i * 2, P0.x - W.x * wh, P0.y - W.y * wh, P0.z - W.z * wh);
      halo.pos.setXYZ(i * 2 + 1, P0.x + W.x * wh, P0.y + W.y * wh, P0.z + W.z * wh);
    }
    body.pos.needsUpdate = halo.pos.needsUpdate = true;
    // head rides the path end, facing along the direction of travel
    pathPoint(1, t, P0); pathPoint(.965, t, P1);
    F.subVectors(P0, P1).normalize();
    head.position.copy(P0).addScaledVector(F, len * .03);
    head.quaternion.setFromUnitVectors(Z_AXIS, F);   // F is gun-local, so no world lookAt
    glow.intensity = len * (2.2 + 1.0 * Math.sin(t * 6.5));
  } };
}
