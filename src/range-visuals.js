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

// A single two-sided strip in the model's coordinate space. Only the strip moves;
// it inherits every motion of the game model instead of leaving world-space particles.
export function makeCinderCurl(gun) {
  const box = new THREE.Box3().setFromObject(gun, true);
  const c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3());
  const count = 96, vertices = new Float32Array((count + 1) * 6), uv = [], index = [];
  for (let i = 0; i <= count; i++) {
    uv.push(i / count, 0, i / count, 1);
    if (i < count) { const j = 2 * i; index.push(j,j+1,j+2,j+1,j+3,j+2); }
  }
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(vertices, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',pos); geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); geo.setIndex(index);
  const uniforms = { time: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vRibbon;
      void main(){vRibbon=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vRibbon; uniform float time;
      void main(){
        float x=vRibbon.x, y=vRibbon.y;
        float wave=.5+.5*sin(x*117.-time*13.+.6*sin(x*243.+time*8.));
        float tongue=pow(wave,3.2);
        float edge=.57+.36*tongue+.055*sin(x*311.-time*19.);
        float shape=smoothstep(.04,.2,y)*(1.-smoothstep(edge-.20,edge,y));
        float ends=smoothstep(.0,.09,x)*(1.-smoothstep(.9,1.,x));
        float heat=(1.-smoothstep(.25,.73,y))*(.72+.28*wave);
        vec3 col=mix(vec3(.029,.001,.009),vec3(.88,.039,.063),heat);
        gl_FragColor=vec4(col, ends*shape*(.57+.37*wave));
        #include <colorspace_fragment>
      }`,
  });
  const ribbon = new THREE.Mesh(geo, mat);
  ribbon.name = 'Cinder curl'; ribbon.visible = false; ribbon.frustumCulled = false;
  gun.add(ribbon);
  let t = 0;
  return { ribbon, update(dt, visible) {
    ribbon.visible = visible;
    if (!visible) return;
    t += dt; uniforms.time.value = t;
    for (let i = 0; i <= count; i++) {
      const u = i / count, a = u * Math.PI * 4.65 - t * 2.8;
      const taper = THREE.MathUtils.smoothstep(u, .52, .85);
      const xRad = d.x * (.69 - .23 * taper);
      const yRad = d.y * (.25 - .10 * taper);
      const wobble = 1 + .12 * Math.sin(u * 34 - t * 5.5);
      const cy = c.y + d.y * (.26 + .035 * Math.sin(u * 5));
      const s = .18 + .45 * (.5 + .5 * Math.sin(u * 27 - t * 5)) ** 3;
      const z = c.z + d.z * (-.35 + .74 * u);
      pos.setXYZ(i*2, c.x + Math.cos(a)*xRad*wobble, cy + Math.sin(a)*yRad*wobble, z);
      pos.setXYZ(i*2+1, c.x + Math.cos(a)*xRad*(wobble+s), cy + Math.sin(a)*yRad*(wobble+s), z + d.z*.018);
    }
    pos.needsUpdate = true;
  } };
}
