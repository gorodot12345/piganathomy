import * as THREE from 'three';
import { seededRandom } from './geometry.js';

export function buildFarm(scene, M) {
  const farm = new THREE.Group();
  farm.name = 'Farm';
  scene.add(farm);

  const m = (geo, mat, cast = true, receive = true) => {
    const o = new THREE.Mesh(geo, mat);
    o.castShadow = cast; o.receiveShadow = receive;
    return o;
  };

  // Ground
  const ground = m(new THREE.PlaneGeometry(60, 60), M.dirt, false, true);
  ground.rotation.x = -Math.PI / 2;
  farm.add(ground);

  // Straw bedding area under the pig
  const bedding = m(new THREE.CircleGeometry(2.6, 48), M.straw, false, true);
  bedding.rotation.x = -Math.PI / 2;
  bedding.scale.set(1.25, 0.95, 1);
  bedding.position.set(0.1, 0.006, 0);
  farm.add(bedding);

  // Scattered straw stalks
  const rnd = seededRandom(2024);
  const stalkGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.16, 4);
  stalksGeoTransform(stalkGeo);
  function stalksGeoTransform(g) { g.rotateZ(Math.PI / 2); }
  const stalks = new THREE.InstancedMesh(stalkGeo, M.straw, 420);
  stalks.castShadow = false; stalks.receiveShadow = true;
  const d = new THREE.Object3D();
  for (let i = 0; i < 420; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 2.6;
    d.position.set(0.1 + Math.cos(a) * r * 1.2, 0.012 + rnd() * 0.008, Math.sin(a) * r * 0.9);
    d.rotation.set(0, rnd() * Math.PI, (rnd() - 0.5) * 0.12);
    d.scale.set(0.5 + rnd(), 1, 1);
    d.updateMatrix();
    stalks.setMatrixAt(i, d.matrix);
  }
  stalks.instanceMatrix.needsUpdate = true;
  farm.add(stalks);

  // Mud / water puddle
  const puddleMat = new THREE.MeshStandardMaterial({
    color: '#554333', roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.88
  });
  const puddle = m(new THREE.CircleGeometry(0.85, 32), puddleMat, false, true);
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.set(1.4, 0.8, 1);
  puddle.position.set(-1.75, 0.008, 1.25);
  farm.add(puddle);

  // Wooden fence around the pen
  const postGeo = new THREE.BoxGeometry(0.11, 1.05, 0.11);
  const railGeo = (len) => new THREE.BoxGeometry(len, 0.095, 0.045);
  const addFenceSide = (x1, z1, x2, z2, posts = 4) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(-dz, dx);
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const p = m(postGeo, M.woodDark);
      p.position.set(x1 + dx * t, 0.52, z1 + dz * t);
      p.rotation.y = angle;
      farm.add(p);
      const cap = m(new THREE.ConeGeometry(0.085, 0.07, 4), M.woodDark, false);
      cap.position.set(x1 + dx * t, 1.08, z1 + dz * t);
      cap.rotation.y = angle + Math.PI / 4;
      farm.add(cap);
    }
    for (const y of [0.38, 0.78]) {
      const r = m(railGeo(len), M.wood);
      r.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      r.rotation.y = angle;
      farm.add(r);
    }
  };
  addFenceSide(-2.7, -2.1, 2.7, -2.1, 5);
  addFenceSide(-2.7, -2.1, -2.7, 2.2, 4);
  addFenceSide(2.7, -2.1, 2.7, 2.2, 4);
  // front fence with gate opening near +X
  addFenceSide(-2.7, 2.2, 0.6, 2.2, 3);
  addFenceSide(1.9, 2.2, 2.7, 2.2, 1);

  // Barn building behind the pen
  const barn = new THREE.Group();
  barn.position.set(-0.8, 0, -5.4);
  farm.add(barn);
  const barnBody = m(new THREE.BoxGeometry(8.5, 3.1, 3.2), M.wood);
  barnBody.position.y = 1.55;
  barn.add(barnBody);
  // gabled roof
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5c4438', roughness: 0.92, map: M.wood.map });
  for (const s of [-1, 1]) {
    const roof = m(new THREE.BoxGeometry(9.0, 0.14, 2.25), roofMat);
    roof.position.set(0, 3.65, s * 0.85);
    roof.rotation.x = s * 0.55;
    barn.add(roof);
  }
  // big barn door
  const door = m(new THREE.BoxGeometry(1.75, 2.15, 0.08), M.woodDark);
  door.position.set(0.4, 1.08, 1.62);
  barn.add(door);
  for (const s of [-1, 1]) {
    const brace = m(new THREE.BoxGeometry(1.85, 0.08, 0.03), M.wood);
    brace.position.set(0.4, 1.1 + s * 0.65, 1.68);
    brace.rotation.z = s * 0.7;
    barn.add(brace);
  }
  // hayloft window
  const hayWindow = m(new THREE.BoxGeometry(0.95, 0.85, 0.06), new THREE.MeshStandardMaterial({ color: '#30241d', roughness: 1 }), false);
  hayWindow.position.set(0.4, 2.72, 1.62);
  barn.add(hayWindow);

  // Hay bales
  const bale = (x, z, rot = 0) => {
    const b = m(new THREE.CylinderGeometry(0.52, 0.52, 0.95, 22), M.straw);
    b.rotation.z = Math.PI / 2;
    b.rotation.y = rot;
    b.position.set(x, 0.52, z);
    farm.add(b);
    for (const s of [-1, 1]) {
      const band = m(new THREE.TorusGeometry(0.525, 0.008, 6, 24), M.metal, false);
      band.rotation.y = Math.PI / 2;
      band.position.set(x + s * 0.28, 0.52, z);
      farm.add(band);
    }
  };
  bale(2.1, -3.5, 0.2);
  bale(3.15, -3.35, -0.3);
  bale(2.6, -2.85, 0.1);

  // Wooden feeding trough in front of the pig
  const trough = new THREE.Group();
  trough.position.set(1.52, 0, 0);
  farm.add(trough);
  const troughLen = 0.86; // along Z
  const troughW = 0.36;   // along X
  const troughH = 0.24;
  const base = m(new THREE.BoxGeometry(troughW, 0.05, troughLen), M.woodDark);
  base.position.y = 0.06; trough.add(base);
  for (const s of [-1, 1]) {
    const side = m(new THREE.BoxGeometry(0.045, troughH, troughLen), M.wood);
    side.position.set(s * troughW / 2, troughH / 2 + 0.04, 0);
    trough.add(side);
    const end = m(new THREE.BoxGeometry(troughW, troughH, 0.045), M.wood);
    end.position.set(0, troughH / 2 + 0.04, s * troughLen / 2);
    trough.add(end);
    const leg = m(new THREE.BoxGeometry(0.06, 0.08, 0.08), M.woodDark);
    leg.position.set(s * 0.12, 0.04, 0);
    trough.add(leg);
  }
  // feed fill surface (hidden until feeding)
  const feedSurface = m(new THREE.BoxGeometry(troughW - 0.09, 0.06, troughLen - 0.1), M.feed.grain, false);
  feedSurface.position.set(0, 0.13, 0);
  feedSurface.visible = false;
  trough.add(feedSurface);

  // Feed pellets (instanced, shown while eating)
  const pelletGeo = new THREE.SphereGeometry(0.012, 6, 5);
  const pellets = new THREE.InstancedMesh(pelletGeo, M.feed.grain, 70);
  pellets.castShadow = false;
  pellets.visible = false;
  trough.add(pellets);
  const feedRnd = seededRandom(33);
  for (let i = 0; i < 70; i++) {
    d.position.set((feedRnd() - 0.5) * 0.22, 0.17 + feedRnd() * 0.02, (feedRnd() - 0.5) * 0.68);
    d.rotation.set(feedRnd() * 3, feedRnd() * 3, 0);
    d.scale.set(0.7 + feedRnd() * 0.8, 0.6 + feedRnd() * 0.5, 0.7 + feedRnd() * 0.8);
    d.updateMatrix();
    pellets.setMatrixAt(i, d.matrix);
  }
  pellets.instanceMatrix.needsUpdate = true;

  // Small grass tufts outside the pen
  const grassMat = new THREE.MeshStandardMaterial({ color: '#6b8c3e', roughness: 0.95, side: THREE.DoubleSide });
  const tuftGeo = new THREE.ConeGeometry(0.035, 0.22, 3);
  const tufts = new THREE.InstancedMesh(tuftGeo, grassMat, 260);
  tufts.castShadow = false;
  for (let i = 0; i < 260; i++) {
    const x = (rnd() - 0.5) * 22, z = (rnd() - 0.5) * 22;
    if (Math.abs(x) < 3.1 && Math.abs(z) < 2.7) { d.scale.setScalar(0); }
    else d.scale.setScalar(0.6 + rnd() * 1.2);
    d.position.set(x, 0.09, z);
    d.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6, (rnd() - 0.5) * 0.3);
    d.updateMatrix();
    tufts.setMatrixAt(i, d.matrix);
  }
  tufts.instanceMatrix.needsUpdate = true;
  farm.add(tufts);

  // Distant soft hills
  const hillMat = new THREE.MeshStandardMaterial({ color: '#7d945c', roughness: 1 });
  for (let i = 0; i < 5; i++) {
    const hill = m(new THREE.SphereGeometry(8 + rnd() * 6, 20, 10), hillMat, false, false);
    hill.scale.set(1.8, 0.32, 1);
    hill.position.set(-22 + i * 11, -1.3, -22 - rnd() * 9);
    farm.add(hill);
  }

  // Sky dome
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color('#6fa9dd') },
      bottom: { value: new THREE.Color('#e8dfc8') }
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = clamp(normalize(vP).y * 0.85 + 0.18, 0.0, 1.0);
      gl_FragColor = vec4(mix(bottom, top, pow(h, 0.65)), 1.0); }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 16), skyMat);
  farm.add(sky);

  // Lighting
  const hemi = new THREE.HemisphereLight('#cfe5ff', '#8b7052', 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff2d8', 1.8);
  sun.position.set(4.5, 7.5, 5.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 25;
  sun.shadow.camera.left = -6; sun.shadow.camera.right = 6;
  sun.shadow.camera.top = 6; sun.shadow.camera.bottom = -6;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#ffd9c5', 0.45);
  fill.position.set(-5, 3, -4);
  scene.add(fill);
  const rim = new THREE.DirectionalLight('#ffffff', 0.35);
  rim.position.set(-2, 4, 6);
  scene.add(rim);

  const presets = {
    morning: { top: '#8ab8e2', bottom: '#f2dcc0', sun: '#ffe2b0', intensity: 1.55, hemi: 0.8, pos: [6, 4.2, 5] },
    day:     { top: '#6fa9dd', bottom: '#e8dfc8', sun: '#fff2d8', intensity: 1.8,  hemi: 0.85, pos: [4.5, 7.5, 5.5] },
    sunset:  { top: '#886d9e', bottom: '#f0a56d', sun: '#ffad6a', intensity: 1.5,  hemi: 0.55, pos: [-7, 2.6, 3.5] }
  };
  const setTimeOfDay = (name) => {
    const p = presets[name] || presets.day;
    skyMat.uniforms.top.value.set(p.top);
    skyMat.uniforms.bottom.value.set(p.bottom);
    sun.color.set(p.sun);
    sun.intensity = p.intensity;
    hemi.intensity = p.hemi;
    sun.position.set(...p.pos);
    scene.fog = new THREE.FogExp2(p.bottom, 0.011);
  };
  setTimeOfDay('day');

  return { farm, trough, feedSurface, pellets, setTimeOfDay, sun };
}
