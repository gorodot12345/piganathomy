import * as THREE from 'three';
import { loftX, variableTube, tube, blob, longBone, bonePlate, seededRandom } from './geometry.js';
import { PARTS } from './anatomy-data.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const BODY_STATIONS = [
  { x: -0.80, cy: 0.67, ry: 0.055, rz: 0.05 },
  { x: -0.75, cy: 0.66, ry: 0.20, rz: 0.175 },
  { x: -0.64, cy: 0.65, ry: 0.285, rz: 0.235 },
  { x: -0.48, cy: 0.64, ry: 0.315, rz: 0.26 },
  { x: -0.25, cy: 0.63, ry: 0.305, rz: 0.255 },
  { x:  0.02, cy: 0.63, ry: 0.305, rz: 0.255 },
  { x:  0.27, cy: 0.645, ry: 0.325, rz: 0.265 },
  { x:  0.45, cy: 0.655, ry: 0.30, rz: 0.245 },
  { x:  0.58, cy: 0.67, ry: 0.24, rz: 0.21 }
];

const HEAD_STATIONS = [
  { x: 0.48, cy: 0.68, ry: 0.235, rz: 0.205 },
  { x: 0.60, cy: 0.72, ry: 0.245, rz: 0.21 },
  { x: 0.72, cy: 0.71, ry: 0.225, rz: 0.185 },
  { x: 0.84, cy: 0.675, ry: 0.16, rz: 0.14 },
  { x: 0.98, cy: 0.625, ry: 0.105, rz: 0.115 },
  { x: 1.12, cy: 0.605, ry: 0.098, rz: 0.112 }
];

export function buildPig(M) {
  const root = new THREE.Group();
  root.name = 'Pig';

  const layers = {};
  for (const id of ['skin', 'muscles', 'skeleton', 'organs', 'nervous', 'vessels']) {
    layers[id] = new THREE.Group();
    layers[id].name = `layer-${id}`;
    root.add(layers[id]);
  }

  // partId -> { id, layer, group, meshes, focus, radius }
  const parts = new Map();
  const register = (partId, obj, focus = [0, 0.6, 0], radius = 0.3, layerOverride = null) => {
    const layer = layerOverride ?? (PARTS.find(p => p.id === partId)?.layer ?? 'organs');
    const existing = parts.get(partId);
    const g = existing ? existing.group : new THREE.Group();
    if (!existing) { g.name = `part-${partId}`; layers[layer].add(g); }
    const added = [];
    const addOne = (o) => {
      g.add(o);
      o.traverse(c => { if (c.isMesh) { c.userData.partId = partId; added.push(c); } });
    };
    if (Array.isArray(obj)) obj.forEach(addOne); else addOne(obj);
    parts.set(partId, {
      id: partId, layer, group: g,
      meshes: [...(existing?.meshes ?? []), ...added],
      focus: V(...focus), radius
    });
    return g;
  };

  const mesh = (geo, mat, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  };

  // ============================================================
  // 1. SKIN / INTEGUMENT
  // ============================================================
  const bodySkin = mesh(loftX(BODY_STATIONS, { xSegments: 72, thetaSegments: 36 }), M.skin);
  register('skin', bodySkin, [-0.1, 0.64, 0], 0.95);

  // Bristles along the back
  const bristleCount = 700;
  const bristleGeo = new THREE.ConeGeometry(0.0018, 0.03, 4);
  bristleGeo.translate(0, 0.015, 0);
  const bristles = new THREE.InstancedMesh(bristleGeo, M.bristle, bristleCount);
  bristles.castShadow = false;
  const rnd = seededRandom(911);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bristleCount; i++) {
    const x = -0.74 + rnd() * 1.30;
    const u = (x + 0.80) / 1.38;
    // find station interpolation approximately
    let st = BODY_STATIONS[0];
    for (let k = 0; k < BODY_STATIONS.length - 1; k++) {
      const a = BODY_STATIONS[k], b = BODY_STATIONS[k + 1];
      if (x >= a.x && x <= b.x) {
        const t = (x - a.x) / (b.x - a.x);
        st = { cy: a.cy + (b.cy - a.cy) * t, ry: a.ry + (b.ry - a.ry) * t, rz: a.rz + (b.rz - a.rz) * t };
        break;
      }
    }
    const theta = Math.PI * 0.5 + (rnd() - 0.5) * 1.7; // top arc
    const y = st.cy + st.ry * Math.sin(theta);
    const z = st.rz * Math.cos(theta);
    dummy.position.set(x, y - 0.003, z);
    dummy.rotation.set((rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7 - 0.35);
    dummy.scale.setScalar(0.6 + rnd() * 0.8);
    dummy.updateMatrix();
    bristles.setMatrixAt(i, dummy.matrix);
  }
  bristles.instanceMatrix.needsUpdate = true;
  parts.get('skin').group.add(bristles);

  // Head hinge so the pig can lower its head to the trough
  const headPivot = new THREE.Group();
  headPivot.position.set(0.52, 0.68, 0);
  layers.skin.add(headPivot);
  const headLocal = (o) => {
    o.position.sub(headPivot.position);
    headPivot.add(o);
    return o;
  };

  const headSkin = headLocal(mesh(loftX(HEAD_STATIONS, { xSegments: 48, thetaSegments: 32 }), M.skin));
  headSkin.userData.partId = 'skin';

  // Snout disc + nostrils
  const disc = mesh(new THREE.CylinderGeometry(0.098, 0.103, 0.028, 28), M.skin);
  disc.rotation.z = Math.PI / 2;
  disc.position.set(1.125, 0.605, 0);
  disc.scale.set(1, 1, 1.12);
  disc.userData.partId = 'snout';
  const snoutParts = [disc];
  for (const s of [-1, 1]) {
    const n = mesh(new THREE.SphereGeometry(0.016, 12, 10), M.nostril, false);
    n.scale.set(0.35, 1, 0.8);
    n.position.set(1.141, 0.612, s * 0.042);
    n.userData.partId = 'snout';
    snoutParts.push(n);
  }
  // skin crease behind the snout disc
  const snoutFold = mesh(new THREE.TorusGeometry(0.099, 0.008, 8, 24), M.skinInner, false);
  snoutFold.rotation.y = Math.PI / 2;
  snoutFold.position.set(1.10, 0.605, 0);
  snoutFold.userData.partId = 'snout';
  snoutParts.push(snoutFold);
  register('snout', snoutParts, [1.10, 0.61, 0], 0.16, 'skin');
  // move the whole part group under the head hinge, keeping its world placement
  const snoutGroup = parts.get('snout').group;
  snoutGroup.position.sub(headPivot.position);
  headPivot.add(snoutGroup);

  // Ears (sculpted flopped triangular shells)
  const makeEarGeo = (s, width, offsetZ) => {
    const geo = new THREE.BufferGeometry();
    const pos = [], uvs = [], idx = [];
    const N = 10, K = 8;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const w = width * Math.pow(1 - u, 0.75) + 0.006;
      for (let j = 0; j <= K; j++) {
        const v = j / K * 2 - 1;
        // triangular ear flap in the XY plane, angled slightly outward and curled forward
        const x = 0.60 + 0.09 * u + v * w + 0.02 * u * u;
        const y = 0.90 + 0.25 * u - 0.03 * u * u - 0.02 * (1 - v * v) * u;
        const z = s * (0.14 + 0.11 * u + 0.02 * (1 - v * v) * u) + offsetZ;
        pos.push(x, y, z); uvs.push(u, v * 0.5 + 0.5);
      }
    }
    const stride = K + 1;
    for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) {
      const a = i * stride + j, b = (i + 1) * stride + j, c = b + 1, d = a + 1;
      idx.push(a, b, c, a, c, d);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  };
  const earParts = [];
  for (const s of [-1, 1]) {
    const earMat = M.skin.clone(); earMat.side = THREE.DoubleSide;
    const ear = mesh(makeEarGeo(s, 0.105, 0), earMat);
    ear.userData.partId = 'ears';
    earParts.push(ear);
    const innerMat = M.skinInner.clone(); innerMat.side = THREE.DoubleSide;
    const inner = mesh(makeEarGeo(s, 0.072, s * 0.005), innerMat, false);
    inner.userData.partId = 'ears';
    earParts.push(inner);
  }
  register('ears', earParts, [0.68, 0.98, 0], 0.2, 'skin');
  const earGroup = parts.get('ears').group;
  earGroup.position.sub(headPivot.position);
  headPivot.add(earGroup);

  // Eyes with eyelids
  const eyeParts = [];
  for (const s of [-1, 1]) {
    const ball = mesh(new THREE.SphereGeometry(0.019, 16, 12), M.eye, false);
    ball.position.set(0.755, 0.755, s * 0.148);
    ball.userData.partId = 'skin';
    headLocal(ball); eyeParts.push(ball);
    const lid = mesh(new THREE.TorusGeometry(0.020, 0.005, 8, 18), M.skinInner, false);
    lid.position.set(0.756, 0.755, s * 0.151);
    lid.rotation.y = Math.PI / 2;
    lid.userData.partId = 'skin';
    headLocal(lid); eyeParts.push(lid);
    const glint = mesh(new THREE.SphereGeometry(0.004, 8, 6), M.eyeWhite, false);
    glint.position.set(0.765, 0.762, s * 0.164);
    headLocal(glint); eyeParts.push(glint);
  }

  // Lower jaw hinge (chewing animation)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0.68, 0.645, 0).sub(headPivot.position);
  headPivot.add(jawPivot);
  const jaw = mesh(loftX([
    { x: 0.0, cy: 0.0, ry: 0.035, rz: 0.085 },
    { x: 0.12, cy: -0.01, ry: 0.032, rz: 0.07 },
    { x: 0.25, cy: -0.035, ry: 0.028, rz: 0.05 },
    { x: 0.38, cy: -0.055, ry: 0.024, rz: 0.045 }
  ], { xSegments: 20, thetaSegments: 18 }), M.skin);
  jaw.userData.partId = 'skin';
  jawPivot.add(jaw);

  // Legs & hooves
  const legProfileFront = [
    { x: 0.0, cy: 0, ry: 0.055, rz: 0.05 },
    { x: 0.07, cy: 0, ry: 0.105, rz: 0.09 },
    { x: 0.17, cy: 0, ry: 0.082, rz: 0.075 },
    { x: 0.31, cy: 0, ry: 0.055, rz: 0.052 },
    { x: 0.43, cy: 0, ry: 0.045, rz: 0.044 },
    { x: 0.485, cy: 0, ry: 0.04, rz: 0.043 }
  ];
  const legProfileHind = [
    { x: 0.0, cy: 0, ry: 0.065, rz: 0.06 },
    { x: 0.08, cy: -0.008, ry: 0.14, rz: 0.105 },
    { x: 0.19, cy: -0.015, ry: 0.11, rz: 0.085 },
    { x: 0.31, cy: -0.012, ry: 0.068, rz: 0.058 },
    { x: 0.41, cy: 0.012, ry: 0.05, rz: 0.05 },
    { x: 0.485, cy: 0.005, ry: 0.04, rz: 0.043 }
  ];
  const hoofParts = [];
  const legs = [
    { x: 0.36, z: 0.15, front: true }, { x: 0.36, z: -0.15, front: true },
    { x: -0.58, z: 0.155, front: false }, { x: -0.58, z: -0.155, front: false }
  ];
  for (const L of legs) {
    const leg = mesh(loftX(L.front ? legProfileFront : legProfileHind, { xSegments: 28, thetaSegments: 20 }), M.skin);
    leg.rotation.z = -Math.PI / 2;
    leg.position.set(L.x, 0.485, L.z);
    leg.userData.partId = 'skin';
    parts.get('skin').group.add(leg);
    for (const s of [-1, 1]) {
      const hoof = mesh(blob(0.042, 0.032, 0.023, {
        center: [0, 0.028, 0],
        warp: (x, y, z) => [x * (1 - 0.25 * Math.max(0, y)), y < -0.5 ? -0.5 : y, z]
      }), M.hoof);
      hoof.position.set(L.x + 0.012, 0.004, L.z + s * 0.024);
      hoof.scale.set(1.25, 1.1, 1);
      hoof.userData.partId = 'hooves';
      hoofParts.push(hoof);
      // dewclaw
      const dew = mesh(blob(0.014, 0.018, 0.011), M.hoof, false);
      dew.position.set(L.x - 0.042, 0.085, L.z + s * 0.05);
      dew.userData.partId = 'hooves';
      hoofParts.push(dew);
    }
  }
  register('hooves', hoofParts, [0.36, 0.05, 0.16], 0.2, 'skin');

  // Tail (curled, with tuft)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.79, 0.68, 0);
  layers.skin.add(tailPivot);
  const tailPoints = [
    V(-0.79, 0.68, 0), V(-0.86, 0.72, 0.01), V(-0.92, 0.79, 0.03),
    V(-0.88, 0.86, 0.06), V(-0.82, 0.85, 0.07), V(-0.82, 0.79, 0.05)
  ];
  const tailCurve = new THREE.CatmullRomCurve3(tailPoints);
  const tailLocalCurve = new THREE.CatmullRomCurve3(tailPoints.map(p => p.clone().sub(tailPivot.position)));
  const tail = mesh(variableTube(tailLocalCurve, u => 0.026 * (1 - 0.65 * u), { tubularSegments: 40, radialSegments: 10 }), M.skin);
  tail.userData.partId = 'skin';
  tailPivot.add(tail);

  // Mammary glands / teats (6 pairs)
  const teats = [];
  for (let i = 0; i < 6; i++) {
    const x = 0.04 - i * 0.105;
    for (const s of [-1, 1]) {
      const teat = mesh(new THREE.ConeGeometry(0.014, 0.036, 10), M.skinInner);
      teat.rotation.x = Math.PI;
      teat.position.set(x, 0.33, s * (0.075 + 0.02 * Math.sin(i * 0.6)));
      teat.rotation.z = (i - 2.5) * -0.05;
      teat.userData.partId = 'mammary';
      teats.push(teat);
    }
  }
  register('mammary', teats, [-0.22, 0.34, 0], 0.35, 'skin');

  // ============================================================
  // 2. MUSCLES
  // ============================================================
  const muscleEnvelope = mesh(loftX(BODY_STATIONS.map(s => ({
    ...s, ry: s.ry * 0.88, rz: s.rz * 0.88, cy: s.cy - 0.005
  })), { xSegments: 56, thetaSegments: 28 }), M.muscle);
  muscleEnvelope.userData.partId = 'm_longissimus';

  const addMuscle = (id, geo, pos, rot = [0, 0, 0], focus = null) => {
    const m = mesh(geo, M.muscle);
    m.position.set(...pos);
    m.rotation.set(...rot);
    register(id, m, focus ?? pos, 0.18, 'muscles');
    return m;
  };
  addMuscle('m_longissimus', blob(0.46, 0.055, 0.075, { warp: (x, y, z) => [x, y - 0.02 * x * x, z] }), [-0.12, 0.855, 0.095], [0, 0, 0.03]);
  addMuscle('m_longissimus', blob(0.46, 0.055, 0.075), [-0.12, 0.855, -0.095]);
  addMuscle('m_trapezius', blob(0.14, 0.075, 0.10), [0.35, 0.84, 0.11], [0, 0, -0.25]);
  addMuscle('m_trapezius', blob(0.14, 0.075, 0.10), [0.35, 0.84, -0.11], [0, 0, -0.25]);
  addMuscle('m_latissimus', blob(0.28, 0.15, 0.032), [0.02, 0.65, 0.212], [0, 0, 0.12]);
  addMuscle('m_latissimus', blob(0.28, 0.15, 0.032), [0.02, 0.65, -0.212], [0, 0, 0.12]);
  addMuscle('m_deltoideus', blob(0.095, 0.105, 0.055), [0.40, 0.64, 0.20]);
  addMuscle('m_deltoideus', blob(0.095, 0.105, 0.055), [0.40, 0.64, -0.20]);
  addMuscle('m_triceps', blob(0.065, 0.115, 0.055), [0.37, 0.48, 0.185], [0, 0, 0.1]);
  addMuscle('m_triceps', blob(0.065, 0.115, 0.055), [0.37, 0.48, -0.185], [0, 0, 0.1]);
  addMuscle('m_pectoralis', blob(0.14, 0.075, 0.14), [0.41, 0.44, 0]);
  addMuscle('m_obliquus', blob(0.30, 0.09, 0.038), [-0.16, 0.42, 0.205]);
  addMuscle('m_obliquus', blob(0.30, 0.09, 0.038), [-0.16, 0.42, -0.205]);
  addMuscle('m_gluteus', blob(0.16, 0.095, 0.10), [-0.60, 0.81, 0.125]);
  addMuscle('m_gluteus', blob(0.16, 0.095, 0.10), [-0.60, 0.81, -0.125]);
  addMuscle('m_biceps_femoris', blob(0.14, 0.13, 0.055), [-0.57, 0.59, 0.195], [0, 0, -0.2]);
  addMuscle('m_biceps_femoris', blob(0.14, 0.13, 0.055), [-0.57, 0.59, -0.195], [0, 0, -0.2]);
  addMuscle('m_gastrocnemius', blob(0.055, 0.12, 0.05), [-0.59, 0.27, 0.175]);
  addMuscle('m_gastrocnemius', blob(0.055, 0.12, 0.05), [-0.59, 0.27, -0.175]);
  addMuscle('m_masseter', blob(0.075, 0.065, 0.035), [0.74, 0.66, 0.155]);
  addMuscle('m_masseter', blob(0.075, 0.065, 0.035), [0.74, 0.66, -0.155]);
  const lmPart = parts.get('m_longissimus');
  lmPart.group.add(muscleEnvelope);
  lmPart.meshes.unshift(muscleEnvelope);
  // head/neck muscle mass so the masseter and cheek muscles sit on a head silhouette
  const headMuscle = mesh(loftX(HEAD_STATIONS.map(s => ({
    ...s, ry: s.ry * 0.85, rz: s.rz * 0.85, cy: s.cy - 0.008
  })), { xSegments: 36, thetaSegments: 22 }), M.muscle);
  const massPart = parts.get('m_masseter');
  massPart.group.add(headMuscle);
  massPart.meshes.unshift(headMuscle);

  // Thoracic muscles of limbs (closer to the envelope)
  for (const s of [-1, 1]) {
    const fm = mesh(blob(0.075, 0.16, 0.06), M.muscle);
    fm.position.set(0.36, 0.30, s * 0.165);
    parts.get('m_triceps').group.add(fm);
    const hm = mesh(blob(0.09, 0.15, 0.07), M.muscle);
    hm.position.set(-0.54, 0.40, s * 0.17);
    parts.get('m_biceps_femoris').group.add(hm);
  }

  // Diaphragm: domed muscular partition
  const diaphragm = mesh(blob(0.055, 0.20, 0.215, {
    warp: (x, y, z) => [x + 0.45 * Math.max(0, 1 - y * y - z * z), y, z]
  }), M.diaphragm);
  diaphragm.position.set(-0.075, 0.55, 0);
  register('diaphragm', diaphragm, [-0.075, 0.55, 0], 0.25, 'muscles');

  // ============================================================
  // 3. SKELETON
  // ============================================================
  const skullParts = [];
  const cranium = mesh(blob(0.125, 0.105, 0.105), M.bone);
  cranium.position.set(0.715, 0.765, 0);
  skullParts.push(cranium);
  const rostrum = mesh(loftX([
    { x: 0.76, cy: 0.735, ry: 0.085, rz: 0.088 },
    { x: 0.88, cy: 0.695, ry: 0.072, rz: 0.075 },
    { x: 1.00, cy: 0.645, ry: 0.055, rz: 0.06 },
    { x: 1.105, cy: 0.615, ry: 0.045, rz: 0.052 }
  ], { xSegments: 28, thetaSegments: 20 }), M.bone);
  skullParts.push(rostrum);
  const rostralBone = mesh(blob(0.032, 0.018, 0.024), M.bone);
  rostralBone.position.set(1.10, 0.625, 0);
  skullParts.push(rostralBone);
  for (const s of [-1, 1]) {
    const orbit = mesh(new THREE.TorusGeometry(0.033, 0.008, 8, 18), M.bone);
    orbit.position.set(0.755, 0.785, s * 0.088);
    orbit.rotation.y = Math.PI / 2;
    skullParts.push(orbit);
    skullParts.push(mesh(tube([
      [0.68, 0.72, s * 0.095], [0.75, 0.70, s * 0.105], [0.83, 0.71, s * 0.075]
    ], 0.008, { tubularSegments: 18 }), M.bone));
    // upper tooth row
    for (let k = 0; k < 6; k++) {
      const tooth = mesh(new THREE.ConeGeometry(0.007, 0.016, 6), M.bone, false);
      tooth.rotation.x = Math.PI;
      tooth.position.set(0.80 + k * 0.045, 0.66 - k * 0.011, s * (0.075 - k * 0.005));
      skullParts.push(tooth);
    }
  }
  register('skull', skullParts, [0.85, 0.72, 0], 0.3, 'skeleton');

  const mandibleParts = [];
  for (const s of [-1, 1]) {
    mandibleParts.push(mesh(tube([
      [0.66, 0.75, s * 0.09], [0.66, 0.67, s * 0.09], [0.80, 0.625, s * 0.07],
      [0.98, 0.585, s * 0.04], [1.075, 0.575, s * 0.018]
    ], u => 0.013 * (1 - 0.25 * u), { tubularSegments: 30 }), M.bone));
    for (let k = 0; k < 6; k++) {
      const tooth = mesh(new THREE.ConeGeometry(0.006, 0.014, 6), M.bone, false);
      tooth.position.set(0.81 + k * 0.043, 0.64 - k * 0.010, s * (0.068 - k * 0.005));
      mandibleParts.push(tooth);
    }
  }
  mandibleParts.push(mesh(tube([[1.075, 0.575, -0.02], [1.085, 0.575, 0], [1.075, 0.575, 0.02]], 0.012), M.bone));
  register('mandible', mandibleParts, [0.9, 0.62, 0], 0.25, 'skeleton');

  // Vertebral column: 7 C + 14 T + 6 L + 4 S
  const spineParts = [];
  const spineCurve = new THREE.CatmullRomCurve3([
    V(0.60, 0.75, 0), V(0.36, 0.775, 0), V(0.10, 0.765, 0),
    V(-0.20, 0.755, 0), V(-0.48, 0.75, 0), V(-0.70, 0.715, 0)
  ]);
  const vertCount = 31;
  for (let i = 0; i < vertCount; i++) {
    const u = i / (vertCount - 1);
    const p = spineCurve.getPointAt(u);
    const tan = spineCurve.getTangentAt(u);
    const isThoracic = u > 0.22 && u < 0.72;
    const isLumbar = u >= 0.72 && u < 0.87;
    const spinousH = isThoracic ? (0.075 + 0.055 * Math.sin(Math.PI * (u - 0.22) / 0.5)) : (isLumbar ? 0.06 : 0.035);
    const body = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.026, 10), M.bone);
    body.position.copy(p);
    body.quaternion.setFromUnitVectors(V(0, 1, 0), tan);
    spineParts.push(body);
    // spinous process
    const sp = mesh(new THREE.ConeGeometry(0.008, spinousH, 6), M.bone, false);
    sp.position.set(p.x - spinousH * 0.15, p.y + spinousH * 0.5 + 0.015, 0);
    sp.rotation.z = isThoracic ? -0.25 : 0.15;
    spineParts.push(sp);
    // transverse processes
    for (const s of [-1, 1]) {
      const tp = mesh(new THREE.ConeGeometry(0.006, isLumbar ? 0.075 : 0.032, 5), M.bone, false);
      tp.position.set(p.x, p.y + 0.005, s * (isLumbar ? 0.04 : 0.022));
      tp.rotation.x = s * Math.PI / 2;
      spineParts.push(tp);
    }
  }
  register('spine', spineParts, [-0.1, 0.78, 0], 0.65, 'skeleton');

  // 14 pairs of ribs + sternum
  const ribParts = [];
  const ribCount = 14;
  for (let i = 0; i < ribCount; i++) {
    const f = i / (ribCount - 1);
    const x = 0.30 - f * 0.55;
    const ySpine = 0.775 - f * 0.015;
    const w = 0.135 + 0.085 * Math.sin(Math.PI * (f * 0.85 + 0.1));
    const floating = i >= 10;
    for (const s of [-1, 1]) {
      const pts = floating ? [
        [x, ySpine, s * 0.03], [x - 0.01, ySpine - 0.06, s * w * 0.8],
        [x - 0.02, ySpine - 0.18, s * w], [x - 0.03, ySpine - 0.27, s * w * 0.75]
      ] : [
        [x, ySpine, s * 0.03], [x - 0.01, ySpine - 0.05, s * w * 0.72],
        [x - 0.025, ySpine - 0.17, s * w], [x - 0.045, ySpine - 0.30, s * w * 0.78],
        [x - 0.06, 0.42, s * 0.025]
      ];
      ribParts.push(mesh(tube(pts, u => 0.009 - 0.002 * u, { tubularSegments: 26, radialSegments: 7 }), M.bone));
    }
  }
  const sternum = mesh(blob(0.19, 0.018, 0.028), M.bone);
  sternum.position.set(0.14, 0.415, 0);
  ribParts.push(sternum);
  register('ribs', ribParts, [0.06, 0.58, 0], 0.4, 'skeleton');

  // Scapulae
  const scapulaParts = [];
  for (const s of [-1, 1]) {
    const plate = bonePlate([
      [-0.07, -0.10], [0.06, -0.10], [0.09, 0.06], [0.02, 0.16], [-0.08, 0.11]
    ], 0.012, M.bone);
    plate.position.set(0.32, 0.62, s * 0.165);
    plate.rotation.set(0, s * 0.15, s * 0.18);
    scapulaParts.push(plate);
    const spineRidge = mesh(new THREE.BoxGeometry(0.018, 0.20, 0.012), M.bone);
    spineRidge.position.set(0.33, 0.63, s * 0.175);
    spineRidge.rotation.z = s * 0.18;
    scapulaParts.push(spineRidge);
  }
  register('scapula', scapulaParts, [0.32, 0.62, 0], 0.2, 'skeleton');

  // Forelimb bones
  const foreParts = [];
  for (const s of [-1, 1]) {
    const z = s * 0.165;
    foreParts.push(longBone([0.35, 0.60, z], [0.385, 0.39, z], 0.016, 0.026, M.bone));
    foreParts.push(longBone([0.385, 0.39, z], [0.365, 0.13, z], 0.013, 0.019, M.bone));
    foreParts.push(longBone([0.365, 0.13, z], [0.365, 0.055, z * 1.02], 0.010, 0.014, M.bone));
    for (const t of [-1, 1]) {
      foreParts.push(longBone([0.365, 0.055, z * 1.02], [0.382, 0.018, z * 1.02 + t * 0.023], 0.006, 0.008, M.bone));
    }
  }
  register('forelimb', foreParts, [0.37, 0.32, 0], 0.3, 'skeleton');

  // Pelvis
  const pelvisParts = [];
  for (const s of [-1, 1]) {
    const wing = bonePlate([
      [-0.10, -0.04], [0.02, 0.11], [0.12, 0.09], [0.07, -0.05], [-0.05, -0.10]
    ], 0.016, M.bone);
    wing.position.set(-0.62, 0.65, s * 0.135);
    wing.rotation.set(0, s * -0.35, s * 0.2);
    pelvisParts.push(wing);
    pelvisParts.push(mesh(tube([
      [-0.62, 0.60, s * 0.13], [-0.68, 0.51, s * 0.10], [-0.62, 0.48, s * 0.02]
    ], 0.013), M.bone));
  }
  register('pelvis', pelvisParts, [-0.62, 0.60, 0], 0.25, 'skeleton');

  // Hindlimb bones
  const hindParts = [];
  for (const s of [-1, 1]) {
    const z = s * 0.17;
    hindParts.push(longBone([-0.60, 0.61, z], [-0.50, 0.38, z], 0.018, 0.030, M.bone));
    const patella = mesh(blob(0.022, 0.022, 0.018), M.bone, false);
    patella.position.set(-0.485, 0.38, z);
    hindParts.push(patella);
    hindParts.push(longBone([-0.51, 0.38, z], [-0.61, 0.14, z * 0.98], 0.015, 0.023, M.bone));
    hindParts.push(longBone([-0.61, 0.14, z * 0.98], [-0.59, 0.055, z * 1.02], 0.010, 0.015, M.bone));
    for (const t of [-1, 1]) {
      hindParts.push(longBone([-0.59, 0.055, z * 1.02], [-0.575, 0.018, z * 1.02 + t * 0.023], 0.006, 0.008, M.bone));
    }
  }
  register('hindlimb', hindParts, [-0.57, 0.34, 0], 0.35, 'skeleton');

  // Tail vertebrae
  const tailBoneParts = [];
  for (let i = 0; i < 13; i++) {
    const p = tailCurve.getPointAt(i / 13);
    const v = mesh(new THREE.CylinderGeometry(0.009 * (1 - i / 16), 0.010 * (1 - i / 16), 0.018, 7), M.bone, false);
    v.position.copy(p);
    v.quaternion.setFromUnitVectors(V(0, 1, 0), tailCurve.getTangentAt(i / 13));
    tailBoneParts.push(v);
  }
  register('tail_bones', tailBoneParts, [-0.87, 0.80, 0.04], 0.14, 'skeleton');

  // ============================================================
  // 4. ORGANS
  // ============================================================
  const esophagusPts = [
    [1.02, 0.605, 0], [0.85, 0.615, 0], [0.66, 0.645, 0],
    [0.44, 0.655, 0], [0.20, 0.635, -0.005], [0.02, 0.605, -0.03], [-0.10, 0.585, -0.06]
  ];
  const esophagusCurve = new THREE.CatmullRomCurve3(esophagusPts.map(p => V(...p)));
  const esophagus = mesh(variableTube(esophagusCurve, u => 0.017 * (1 + 0.04 * Math.sin(u * 90)), {
    tubularSegments: 72, radialSegments: 10
  }), M.stomach);
  register('esophagus', esophagus, [0.35, 0.64, 0], 0.4, 'organs');

  const stomachPts = [
    [-0.10, 0.585, -0.06], [-0.155, 0.575, -0.10], [-0.225, 0.515, -0.11],
    [-0.26, 0.455, -0.065], [-0.215, 0.455, -0.015]
  ];
  const stomachCurve = new THREE.CatmullRomCurve3(stomachPts.map(p => V(...p)));
  const stomach = mesh(variableTube(stomachCurve, u => 0.030 + 0.055 * Math.sin(Math.PI * u) ** 0.8, {
    tubularSegments: 48, radialSegments: 16
  }), M.stomach);
  const fundus = mesh(blob(0.075, 0.065, 0.07), M.stomach);
  fundus.position.set(-0.145, 0.605, -0.105);
  const stomachGroup = register('stomach', [stomach, fundus], [-0.19, 0.54, -0.08], 0.16, 'organs');

  // Liver (multiple lobes)
  const liverParts = [];
  const l1 = mesh(blob(0.16, 0.085, 0.105, { warp: (x, y, z) => [x, y * (1 - 0.35 * Math.max(0, x)), z] }), M.liver);
  l1.position.set(-0.115, 0.605, 0.095); l1.rotation.z = -0.12;
  const l2 = mesh(blob(0.105, 0.065, 0.085), M.liver);
  l2.position.set(-0.255, 0.575, 0.085); l2.rotation.z = 0.2;
  const l3 = mesh(blob(0.075, 0.06, 0.065), M.liver);
  l3.position.set(-0.045, 0.615, 0.02);
  liverParts.push(l1, l2, l3);
  register('liver', liverParts, [-0.14, 0.60, 0.09], 0.2, 'organs');

  const gall = mesh(blob(0.025, 0.036, 0.022), M.gallbladder);
  gall.position.set(-0.155, 0.52, 0.115);
  register('gallbladder', gall, [-0.155, 0.52, 0.115], 0.06, 'organs');

  const spleen = mesh(blob(0.125, 0.042, 0.02), M.spleen);
  spleen.position.set(-0.17, 0.59, -0.165);
  spleen.rotation.set(0, -0.15, -0.35);
  register('spleen', spleen, [-0.17, 0.59, -0.165], 0.14, 'organs');

  const pancreasParts = [];
  for (let i = 0; i < 7; i++) {
    const b = mesh(blob(0.028, 0.020, 0.022), M.pancreas, false);
    b.position.set(-0.21 - i * 0.022, 0.495 + Math.sin(i) * 0.012, 0.025 + i * 0.008);
    pancreasParts.push(b);
  }
  register('pancreas', pancreasParts, [-0.27, 0.50, 0.05], 0.12, 'organs');

  // Small intestine: sinuous coils
  const smallPts = [
    [-0.215, 0.455, -0.015], [-0.245, 0.44, 0.055], [-0.30, 0.47, 0.105],
    [-0.335, 0.505, 0.045], [-0.295, 0.525, -0.07], [-0.355, 0.545, -0.115],
    [-0.41, 0.505, -0.025], [-0.385, 0.455, 0.10], [-0.45, 0.435, 0.125],
    [-0.495, 0.48, 0.025], [-0.45, 0.535, -0.10], [-0.515, 0.545, -0.115],
    [-0.555, 0.49, -0.025], [-0.525, 0.44, 0.105], [-0.585, 0.435, 0.12],
    [-0.605, 0.485, 0.02], [-0.565, 0.525, -0.085], [-0.62, 0.505, -0.04],
    [-0.535, 0.45, 0.055], [-0.505, 0.445, 0.105]
  ];
  const smallCurve = new THREE.CatmullRomCurve3(smallPts.map(p => V(...p)), false, 'centripetal');
  const smallIntestine = mesh(variableTube(smallCurve, u => 0.017 * (1 + 0.05 * Math.sin(u * 260)), {
    tubularSegments: 260, radialSegments: 10, uvScale: 8
  }), M.smallIntestine);
  register('small_intestine', smallIntestine, [-0.42, 0.49, 0], 0.28, 'organs');

  // Mesentery sheet behind the coils
  const mesentery = mesh(blob(0.22, 0.075, 0.13, {
    warp: (x, y, z) => [x, y + 0.02 * Math.sin(x * 20 + z * 15), z]
  }), M.mesentery, false);
  mesentery.position.set(-0.42, 0.49, 0);
  mesentery.castShadow = false;
  register('mesentery', mesentery, [-0.42, 0.49, 0], 0.25, 'organs');

  // Large intestine: cecum + spiral colon + rectum
  const largePts = [
    [-0.505, 0.445, 0.105], [-0.43, 0.43, 0.15], [-0.31, 0.415, 0.165],
    [-0.20, 0.44, 0.14], [-0.185, 0.495, 0.10], [-0.265, 0.525, 0.075],
    [-0.365, 0.51, 0.075], [-0.395, 0.465, 0.055], [-0.325, 0.44, 0.035],
    [-0.24, 0.45, 0.005], [-0.225, 0.495, -0.025], [-0.31, 0.525, -0.055],
    [-0.425, 0.50, -0.08], [-0.505, 0.46, -0.095], [-0.58, 0.44, -0.075],
    [-0.65, 0.43, -0.03], [-0.705, 0.42, 0], [-0.765, 0.40, 0]
  ];
  const largeCurve = new THREE.CatmullRomCurve3(largePts.map(p => V(...p)), false, 'centripetal');
  const largeIntestine = mesh(variableTube(largeCurve, u => 0.026 * (1 + 0.10 * Math.sin(u * 170)), {
    tubularSegments: 220, radialSegments: 12, uvScale: 8
  }), M.largeIntestine);
  const cecum = mesh(blob(0.04, 0.085, 0.038), M.largeIntestine);
  cecum.position.set(-0.555, 0.485, 0.135);
  cecum.rotation.z = 0.2;
  register('large_intestine', [largeIntestine, cecum], [-0.40, 0.46, 0.06], 0.3, 'organs');

  const exitCurve = new THREE.CatmullRomCurve3([
    V(-0.765, 0.40, 0), V(-0.80, 0.34, 0), V(-0.82, 0.20, 0), V(-0.82, 0.055, 0)
  ]);

  // Kidneys, ureters, bladder
  const kidneyParts = [];
  const ureterParts = [];
  for (const s of [-1, 1]) {
    const k = mesh(blob(0.055, 0.036, 0.032, {
      warp: (x, y, z) => [x, y, z - s * 0.3 * Math.exp(-x * x * 10) * Math.max(0, z * s)]
    }), M.kidney);
    k.position.set(-0.40, 0.635, s * 0.115);
    k.rotation.z = s * 0.12;
    kidneyParts.push(k);
    ureterParts.push(mesh(tube([
      [-0.40, 0.61, s * 0.10], [-0.48, 0.55, s * 0.075], [-0.57, 0.47, s * 0.04], [-0.615, 0.445, s * 0.015]
    ], 0.005, { tubularSegments: 24 }), M.bladder));
  }
  register('kidneys', kidneyParts, [-0.40, 0.635, 0], 0.18, 'organs');

  const bladder = mesh(blob(0.046, 0.042, 0.042), M.bladder);
  bladder.position.set(-0.62, 0.435, 0);
  register('ureters_bladder', [bladder, ...ureterParts], [-0.60, 0.46, 0], 0.14, 'organs');

  // Uterus (bicornuate) + ovaries
  const uterusParts = [];
  for (const s of [-1, 1]) {
    uterusParts.push(mesh(tube([
      [-0.57, 0.485, 0], [-0.48, 0.495, s * 0.045], [-0.38, 0.50, s * 0.075], [-0.30, 0.495, s * 0.085]
    ], u => 0.018 - 0.006 * u, { tubularSegments: 28 }), M.uterus));
    const ovary = mesh(blob(0.018, 0.014, 0.013), M.uterus, false);
    ovary.position.set(-0.29, 0.495, s * 0.09);
    uterusParts.push(ovary);
  }
  const cervix = mesh(blob(0.022, 0.018, 0.018), M.uterus, false);
  cervix.position.set(-0.575, 0.485, 0);
  uterusParts.push(cervix);
  register('uterus', uterusParts, [-0.43, 0.495, 0], 0.22, 'organs');

  // Trachea + bronchi
  const tracheaParts = [];
  tracheaParts.push(mesh(variableTube(new THREE.CatmullRomCurve3([
    V(0.62, 0.70, 0), V(0.50, 0.70, 0), V(0.36, 0.685, 0), V(0.27, 0.665, 0)
  ]), u => 0.015 * (1 + 0.10 * Math.sin(u * 140)), { tubularSegments: 48, radialSegments: 10 }), M.trachea));
  for (const s of [-1, 1]) {
    tracheaParts.push(mesh(tube([
      [0.27, 0.665, 0], [0.22, 0.645, s * 0.045], [0.17, 0.63, s * 0.075]
    ], 0.010, { tubularSegments: 18 }), M.trachea));
  }
  register('trachea', tracheaParts, [0.42, 0.69, 0], 0.22, 'organs');

  // Lungs (lobed)
  const lungParts = [];
  const lungDefs = [
    // right lung (+Z), 4 lobes
    { c: [0.20, 0.635, 0.095], r: [0.095, 0.075, 0.062] },
    { c: [0.28, 0.645, 0.085], r: [0.055, 0.055, 0.050] },
    { c: [0.14, 0.61, 0.10], r: [0.075, 0.065, 0.062] },
    { c: [0.05, 0.60, 0.085], r: [0.055, 0.055, 0.052] },
    // left lung (-Z), 3 lobes
    { c: [0.20, 0.64, -0.09], r: [0.095, 0.075, 0.058] },
    { c: [0.28, 0.645, -0.08], r: [0.05, 0.05, 0.045] },
    { c: [0.10, 0.615, -0.095], r: [0.07, 0.06, 0.055] }
  ];
  for (const d of lungDefs) {
    const l = mesh(blob(...d.r, {
      warp: (x, y, z) => [x, y * (1 - 0.18 * Math.max(0, -y)), z]
    }), M.lung);
    l.position.set(...d.c);
    lungParts.push(l);
  }
  register('lungs', lungParts, [0.16, 0.63, 0], 0.25, 'organs');

  // Heart
  const heartParts = [];
  const heartBody = mesh(blob(0.055, 0.072, 0.048, {
    warp: (x, y, z) => [x * (1 - 0.25 * Math.max(0, -y)), y, z * (1 - 0.2 * Math.max(0, -y))]
  }), M.heart);
  heartBody.position.set(0.165, 0.555, -0.025);
  heartBody.rotation.z = 0.35;
  heartParts.push(heartBody);
  for (const s of [-1, 1]) {
    const atrium = mesh(blob(0.026, 0.024, 0.025), M.heart, false);
    atrium.position.set(0.185, 0.615, -0.025 + s * 0.028);
    heartParts.push(atrium);
  }
  register('heart', heartParts, [0.165, 0.57, -0.025], 0.13, 'organs');

  // ============================================================
  // 5. NERVOUS SYSTEM
  // ============================================================
  const brain = mesh(blob(0.068, 0.05, 0.058, {
    warp: (x, y, z) => [x, y + 0.06 * Math.sin(x * 60) * Math.cos(z * 50), z]
  }), M.brain);
  brain.position.set(0.735, 0.80, 0);
  register('brain', brain, [0.735, 0.80, 0], 0.12, 'nervous');
  const cerebellum = mesh(blob(0.028, 0.025, 0.032), M.brain, false);
  cerebellum.position.set(0.665, 0.775, 0);
  parts.get('brain').group.add(cerebellum);
  cerebellum.userData.partId = 'brain';

  const cordCurve = spineCurve.clone();
  const spinalCord = mesh(variableTube(cordCurve, u => 0.012 * (1 - 0.45 * u), {
    tubularSegments: 64, radialSegments: 8
  }), M.nerve);
  spinalCord.position.y = -0.022;
  register('spinal_cord', spinalCord, [-0.1, 0.74, 0], 0.5, 'nervous');

  // ============================================================
  // 6. MAJOR VESSELS
  // ============================================================
  const aorta = mesh(variableTube(new THREE.CatmullRomCurve3([
    V(0.175, 0.585, -0.015), V(0.215, 0.675, 0.0), V(0.12, 0.705, 0.005),
    V(-0.05, 0.695, 0.005), V(-0.25, 0.685, 0.005), V(-0.52, 0.685, 0.005)
  ]), u => 0.014 * (1 - 0.3 * u), { tubularSegments: 52, radialSegments: 9 }), M.artery);
  const vena = mesh(variableTube(new THREE.CatmullRomCurve3([
    V(0.18, 0.60, 0.03), V(0.14, 0.685, 0.035), V(-0.08, 0.675, 0.035),
    V(-0.30, 0.665, 0.035), V(-0.52, 0.655, 0.035)
  ]), u => 0.013 * (1 - 0.3 * u), { tubularSegments: 48, radialSegments: 9 }), M.vein);
  const renal = [];
  for (const s of [-1, 1]) {
    renal.push(mesh(tube([
      [-0.39, 0.685, 0], [-0.395, 0.66, s * 0.06], [-0.40, 0.625, s * 0.11]
    ], 0.005, { tubularSegments: 16 }), M.artery));
  }
  register('aorta', [aorta, vena, ...renal], [-0.05, 0.68, 0], 0.4, 'vessels');

  // ============================================================
  // Animation hooks
  // ============================================================
  return {
    root, layers, parts,
    headPivot, jawPivot, tailPivot,
    stomachGroup, heartBody, lungParts,
    tracts: { esophagus: esophagusCurve, stomach: stomachCurve, small: smallCurve, large: largeCurve, exit: exitCurve },
    centers: {
      stomach: V(-0.19, 0.54, -0.08),
      small: V(-0.42, 0.49, 0),
      large: V(-0.40, 0.46, 0.05),
      heart: V(0.165, 0.57, -0.025),
      mouth: V(1.06, 0.60, 0),
      anus: V(-0.80, 0.32, 0),
      body: V(-0.05, 0.62, 0)
    }
  };
}
