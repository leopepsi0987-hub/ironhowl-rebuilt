import * as THREE from 'three';
export function finishCinderSkin(gun, wear, crest) {
  wear.wrapS = wear.wrapT = THREE.RepeatWrapping;
  wear.colorSpace = crest.colorSpace = THREE.SRGBColorSpace;
  gun.updateMatrixWorld(true);
  const inv = gun.matrixWorld.clone().invert();
  gun.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const mat = mesh.material.clone();
    const local = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    const normalLocal = new THREE.Matrix3().getNormalMatrix(local);
    mat.color.set(0xffffff); mat.roughness = .43; mat.metalness = .24;
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        cinderWear: { value: wear }, cinderCrest: { value: crest },
        cinderLocal: { value: local }, cinderNorm: { value: normalLocal },
      });
      shader.vertexShader = 'uniform mat4 cinderLocal; uniform mat3 cinderNorm; varying vec3 cinderPosition; varying vec3 cinderN;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        cinderPosition = (cinderLocal * vec4(position, 1.)).xyz;
        cinderN = normalize(cinderNorm * normal);`);
      shader.fragmentShader = 'uniform sampler2D cinderWear; uniform sampler2D cinderCrest; varying vec3 cinderPosition; varying vec3 cinderN;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 wearTex = texture2D(cinderWear, vMapUv * vec2(1.7, 1.35)).rgb;
        float detail = clamp(dot(diffuseColor.rgb, vec3(.22,.70,.08)) * 1.6, .05, 1.0);
        vec2 side = vec2(-cinderPosition.z, cinderPosition.y);
        float face = abs(normalize(cinderN).x);
        float band = .66 * smoothstep(.08,.11,side.y + abs(side.x + .16)*.33) * (1.-smoothstep(.123,.143,side.y + abs(side.x + .16)*.33));
        float stock = smoothstep(.265,.310,side.x) * step(.025,side.y) * .86;
        float grip = smoothstep(.052,.105,-side.y) * .54;
        float railLine = smoothstep(.070,.077,abs(side.y + side.x*.11)) * (1.-smoothstep(.084,.09,abs(side.y + side.x*.11)));
        vec3 dark = vec3(.019,.013,.027);
        vec3 oxblood = vec3(.26,.016,.045);
        vec3 base = mix(dark, oxblood, max(band, max(stock,grip)));
        base += railLine * vec3(.15,.024,.023) * smoothstep(.35,.88,face);
        base = base * (.64 + detail*.68) + wearTex * .125;
        vec2 crestUV = (side - vec2(.12,.061)) / vec2(.335,.128) + .5;
        if (cinderN.x < 0.) crestUV.x = 1.-crestUV.x;
        vec4 crestArt = texture2D(cinderCrest, clamp(crestUV,0.,1.));
        float crestMask = crestArt.a * smoothstep(.35,.73,face);
        diffuseColor.rgb = mix(base, crestArt.rgb, crestMask);
      `).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += crestArt.rgb * crestMask * .12;`);
    };
    mat.customProgramCacheKey = () => 'range-cinder-crest-v1';
    mesh.material = mat;
  });
}

// The snake is one animated strip in the model's coordinate space, plus a head
// mesh riding the end of the same path. Everything inherits the model's motion.
export function headTexture() {
  const W = 640, H = 400, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shape = () => {
    g.beginPath();
    g.moveTo(0, 150); g.bezierCurveTo(60, 120, 120, 84, 200, 72);   // neck to brow
    g.bezierCurveTo(300, 60, 400, 80, 500, 128);                     // crown to snout
    g.bezierCurveTo(540, 146, 560, 160, 566, 176);                   // nose
    g.bezierCurveTo(560, 192, 540, 200, 506, 204);                   // upper lip
    g.bezierCurveTo(440, 214, 380, 222, 320, 232);                   // mouth line
    g.bezierCurveTo(260, 300, 160, 330, 80, 314);                    // jaw
    g.bezierCurveTo(40, 304, 14, 282, 0, 262); g.closePath();
  };
  // forked tongue first (behind the head)
  g.strokeStyle = '#a3112a'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(520, 206); g.quadraticCurveTo(580, 214, 606, 206); g.stroke();
  g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(606, 206); g.lineTo(634, 190); g.moveTo(606, 206); g.lineTo(634, 224); g.stroke();
  // base skin: warm near-black on top, lighter belly-scale jaw
  shape();
  const sk = g.createLinearGradient(0, 70, 0, 330);
  sk.addColorStop(0, '#1d0a0d'); sk.addColorStop(.45, '#2f0f14'); sk.addColorStop(.62, '#3d1a1a'); sk.addColorStop(1, '#6b3a30');
  g.fillStyle = sk; g.fill();
  g.save(); shape(); g.clip();
  // overlapping scales, rows follow the head
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 30; col++) {
      const x = col * 22 + (row % 2) * 11 - 6 + rnd() * 2, y = 70 + row * 17 + col * -0.55;
      const sh = .75 + rnd() * .5;
      const gr = g.createRadialGradient(x - 2, y - 3, 1, x, y, 13);
      gr.addColorStop(0, `rgba(150,52,48,${.5 * sh})`); gr.addColorStop(.6, `rgba(70,18,22,${.35 * sh})`); gr.addColorStop(1, 'rgba(6,1,3,.75)');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(x, y, 11.5, 9, 0, 0, Math.PI * 2); g.fill();
    }
  }
  // dorsal sheen along the crown and snout
  const sheen = g.createLinearGradient(0, 70, 0, 150);
  sheen.addColorStop(0, 'rgba(255,120,110,.30)'); sheen.addColorStop(1, 'rgba(255,120,110,0)');
  g.fillStyle = sheen; g.fillRect(0, 60, W, 100);
  // underside shadow
  const sh2 = g.createLinearGradient(0, 200, 0, 330);
  sh2.addColorStop(0, 'rgba(0,0,0,0)'); sh2.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = sh2; g.fillRect(0, 200, W, 130);
  // labial plates along the mouth
  g.strokeStyle = 'rgba(15,3,6,.85)'; g.lineWidth = 2.2;
  for (let x = 330; x < 556; x += 20) { g.beginPath(); g.moveTo(x, 232 - (x - 330) * .1); g.lineTo(x + 5, 206 - (x - 330) * .03); g.stroke(); }
  // ventral plates on jaw
  g.strokeStyle = 'rgba(30,8,10,.7)'; g.lineWidth = 2;
  for (let x = 30; x < 330; x += 18) { g.beginPath(); g.moveTo(x, 300 - Math.abs(x - 150) * .1); g.quadraticCurveTo(x + 10, 262, x + 5, 238 + (x < 150 ? 20 : 0)); g.stroke(); }
  // dark eye stripe running back from the eye
  g.fillStyle = 'rgba(8,2,4,.65)'; g.beginPath(); g.moveTo(250, 150); g.quadraticCurveTo(160, 176, 70, 226); g.quadraticCurveTo(160, 190, 262, 176); g.closePath(); g.fill();
  // brow ridge
  g.strokeStyle = 'rgba(8,2,4,.9)'; g.lineWidth = 7; g.beginPath(); g.moveTo(254, 128); g.quadraticCurveTo(300, 112, 350, 136); g.stroke();
  // heat pit + nostril
  g.fillStyle = '#050102'; g.beginPath(); g.ellipse(498, 168, 7, 4, -.4, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(430, 190, 5, 3.4, -.3, 0, Math.PI * 2); g.fill();
  // mouth line
  g.strokeStyle = 'rgba(4,0,2,.95)'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(320, 232); g.bezierCurveTo(380, 222, 440, 214, 560, 190); g.stroke();
  g.restore();
  // fang
  g.fillStyle = '#e8dcd2'; g.beginPath(); g.moveTo(470, 210); g.lineTo(484, 207); g.lineTo(474, 246); g.closePath(); g.fill();
  // eye: amber iris with slit pupil and catchlight
  const ex = 300, ey = 168;
  g.save(); g.shadowColor = 'rgba(255,60,40,.8)'; g.shadowBlur = 14;
  const ir = g.createRadialGradient(ex - 4, ey - 5, 2, ex, ey, 22);
  ir.addColorStop(0, '#ffd27a'); ir.addColorStop(.5, '#e0661a'); ir.addColorStop(1, '#6d1208');
  g.fillStyle = ir; g.beginPath(); g.ellipse(ex, ey, 22, 18, -.25, 0, Math.PI * 2); g.fill(); g.restore();
  g.strokeStyle = '#120305'; g.lineWidth = 3; g.beginPath(); g.ellipse(ex, ey, 22, 18, -.25, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#050001'; g.beginPath(); g.ellipse(ex + 1, ey, 4.6, 16, -.25, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(ex - 9, ey - 8, 3.4, 0, Math.PI * 2); g.fill();
  // soft crimson edge light (thin, not an outline) on the top contour only
  g.save(); shape(); g.clip(); g.strokeStyle = 'rgba(210,30,60,.55)'; g.lineWidth = 6; g.filter = 'blur(2px)';
  g.beginPath(); g.moveTo(0, 150); g.bezierCurveTo(60, 120, 120, 84, 200, 72); g.bezierCurveTo(300, 60, 400, 80, 500, 128); g.bezierCurveTo(540, 146, 560, 160, 566, 176); g.stroke(); g.restore();
  // fade the neck into the coil so there is no hard sticker edge
  g.globalCompositeOperation = 'destination-out';
  const fade = g.createLinearGradient(0, 0, 95, 0); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 95, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = document.createElement('canvas'); m.width = W; m.height = H;
  const mg = m.getContext('2d'); mg.translate(W, 0); mg.scale(-1, 1); mg.drawImage(c, 0, 0);
  const tl = new THREE.CanvasTexture(m); tl.colorSpace = THREE.SRGBColorSpace; tl.anisotropy = 4;
  return { right: t, left: tl };
}

const Z_AXIS = new THREE.Vector3(0, 0, 1);

function scaleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#16050a'; g.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) {
    const x = q * 16 + (r % 2) * 8, y = r * 16;
    const gr = g.createRadialGradient(x + 8, y + 5, 1, x + 8, y + 8, 11);
    gr.addColorStop(0, '#7a1424'); gr.addColorStop(.55, '#3a0912'); gr.addColorStop(1, '#0d0307');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + 16, y + 8); g.lineTo(x + 8, y + 16); g.lineTo(x, y + 8); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,90,110,.22)'; g.lineWidth = 1; g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Cinder snake: a real lit 3D tube (scaled skin, tapered tail, sculpted head) coiled on the gun.
// Everything is parented to the gun, so it follows aim, recoil and firing.
export function makeCinderCurl(gun, camera) {
  const box = new THREE.Box3().setFromObject(gun, true);
  const c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3());
  const len = Math.max(d.x, d.y, d.z);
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

  const SEG = 90, RAD = 7;
  function makeTube(material) {
    const pos = new THREE.BufferAttribute(new Float32Array((SEG + 1) * (RAD + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = [], index = [];
    for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) {
      uv.push(i / SEG * 46, j / RAD * 2);
      if (i < SEG && j < RAD) { const a = i * (RAD + 1) + j, b = a + RAD + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', pos); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, material);
    mesh.visible = false; mesh.frustumCulled = false; gun.add(mesh);
    return { mesh, pos, geo };
  }
  const bodyMat = new THREE.MeshStandardMaterial({
    map: scaleTexture(), color: 0xffffff, roughness: .38, metalness: .25,
    emissive: 0x4a0612, emissiveIntensity: .28,
  });
  const timeU = { value: 0 };
  bodyMat.onBeforeCompile = sh => {   // fresnel ember rim + dark-red glow pulse rolling tail to head
    sh.uniforms.uTime = timeU;
    sh.fragmentShader = ('uniform float uTime;\n' + sh.fragmentShader).replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), 2.4);
       totalEmissiveRadiance += vec3(.85, .03, .12) * rim * .6;
       float su = vMapUv.x / 46.0;
       float wave = fract(su - uTime * .30);
       float pulse = smoothstep(0.0, .08, wave) * (1.0 - smoothstep(.08, .34, wave));
       totalEmissiveRadiance += vec3(1.05, .05, .13) * pulse * (0.45 + 0.55 * rim);`);
  };
  const body = makeTube(bodyMat);
  
  const len2 = len;
  // head: ONE flat sprite (no extra geometry or lights). Drawn pointing right, then
  // turned on screen to follow the snake's direction of travel.
  const headTex = headTexture();
  const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: headTex.right, transparent: true, depthWrite: false, sizeAttenuation: true }));
  head.center.set(.10, .45);
  head.scale.set(len * .26, len * .1625, 1);
  const glow = { intensity: 0 };
  head.visible = false;
  head.renderOrder = 5;
  gun.add(head);

  const A = new THREE.Vector3(), B2 = new THREE.Vector3(), P = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Vector3(), F = new THREE.Vector3();
  const sm = THREE.MathUtils.smoothstep;
  function fill(tube, t, radMul) {
    N.set(0, 1, 0);
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      pathPoint(u, t, P);
      pathPoint(Math.min(u + 1 / SEG, 1), t, P1); pathPoint(Math.max(u - 1 / SEG, 0), t, P2);
      T.subVectors(P1, P2).normalize();
      N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) N.set(1, 0, 0); N.normalize();
      B.crossVectors(T, N);
      const r = len * .03 * (.2 + .8 * sm(u, 0, .3)) * (1 - .35 * sm(u, .88, 1)) * (1 + .06 * Math.sin(u * 40 - t * 4)) * radMul;
      for (let j = 0; j <= RAD; j++) {
        const a = j / RAD * Math.PI * 2;
        Q.copy(P).addScaledVector(N, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r);
        tube.pos.setXYZ(i * (RAD + 1) + j, Q.x, Q.y, Q.z);
      }
    }
    tube.pos.needsUpdate = true;
    tube.geo.computeVertexNormals();
  }
  let t = 0;
  return { ribbon: body.mesh, headTextures: [headTex.left,headTex.right], update(dt, visible) {
    body.mesh.visible = head.visible = visible;
    if (!visible) { glow.intensity = 0; return; }
    t += dt;
    timeU.value = t;
    fill(body, t, 1);
    pathPoint(1, t, P); pathPoint(.97, t, P1);
    F.subVectors(P, P1).normalize();
    head.position.copy(P).addScaledVector(F, len * .02);
    // head always faces down the barrel (gun-local +z), away from the player
    F.set(0, 0, 1);
    A.copy(head.position); gun.localToWorld(A); A.project(camera);
    B2.copy(head.position).addScaledVector(F, len * .1); gun.localToWorld(B2); B2.project(camera);
    const dx = (B2.x - A.x) * camera.aspect, dy = B2.y - A.y;
    if (dx >= 0) { head.material.map = headTex.right; head.center.set(.10, .45); head.material.rotation = Math.atan2(dy, dx); }
    else { head.material.map = headTex.left; head.center.set(.90, .45); head.material.rotation = Math.atan2(dy, dx) - Math.PI; }
  } };
}
