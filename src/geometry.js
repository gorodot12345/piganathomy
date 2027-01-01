import * as THREE from 'three';

/** Catmull-Rom interpolation of a scalar across an array of numbers */
export function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Interpolate an array of loft stations {x, cy, ry, rz, ...} at normalized u in [0,1] */
export function sampleStations(stations, u) {
  const n = stations.length - 1;
  const f = THREE.MathUtils.clamp(u, 0, 1) * n;
  const i = Math.min(Math.floor(f), n - 1);
  const t = f - i;
  const s0 = stations[Math.max(i - 1, 0)];
  const s1 = stations[i];
  const s2 = stations[i + 1];
  const s3 = stations[Math.min(i + 2, n)];
  const out = {};
  for (const k of Object.keys(s1)) {
    if (typeof s1[k] === 'number') out[k] = catmull(s0[k] ?? s1[k], s1[k], s2[k], s3[k] ?? s2[k], t);
  }
  return out;
}

/**
 * Build a smooth closed organic loft along the X axis.
 * stations: [{x, cy, ry, rz, skew?, flat?}] ordered by increasing x.
 * theta = 0 -> +Z, theta = PI/2 -> +Y.
 */
export function loftX(stations, { xSegments = 64, thetaSegments = 32, caps = true, deform = null } = {}) {
  const positions = [], uvs = [], indices = [];
  const minX = stations[0].x, maxX = stations[stations.length - 1].x;
  for (let i = 0; i <= xSegments; i++) {
    const u = i / xSegments;
    const s = sampleStations(stations, u);
    for (let j = 0; j <= thetaSegments; j++) {
      const v = j / thetaSegments;
      const theta = v * Math.PI * 2;
      const sn = Math.sin(theta), cs = Math.cos(theta);
      // slightly fuller dorsal ridge / flatter belly for a natural barrel shape
      const shapeY = sn * (1 + (s.flat ?? 0) * Math.max(0, -sn));
      let y = s.cy + s.ry * shapeY;
      let z = s.rz * cs * (1 + (s.skew ?? 0) * sn);
      let x = s.x;
      if (deform) [x, y, z] = deform(x, y, z, u, theta);
      positions.push(x, y, z);
      uvs.push(u * 2.2, v * 1.6);
    }
  }
  const stride = thetaSegments + 1;
  for (let i = 0; i < xSegments; i++) {
    for (let j = 0; j < thetaSegments; j++) {
      const a = i * stride + j, b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1, d = i * stride + j + 1;
      indices.push(a, b, c, a, c, d);
    }
  }
  if (caps) {
    const s0 = sampleStations(stations, 0), s1 = sampleStations(stations, 1);
    const c0 = positions.length / 3;
    positions.push(s0.x, s0.cy, 0); uvs.push(0, 0.5);
    for (let j = 0; j < thetaSegments; j++) {
      indices.push(c0, j, j + 1);
    }
    const c1 = positions.length / 3;
    positions.push(s1.x, s1.cy, 0); uvs.push(2.2, 0.5);
    const base = xSegments * stride;
    for (let j = 0; j < thetaSegments; j++) {
      indices.push(c1, base + j + 1, base + j);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a smooth tube with per-u variable radius along a CatmullRomCurve3 */
export function variableTube(points, radiusFn, {
  tubularSegments = 96, radialSegments = 12, closed = false, uvScale = 3
} = {}) {
  const curve = points instanceof THREE.Curve ? points : new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubularSegments, closed);
  const positions = [], uvs = [], indices = [];
  const P = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);
    N.copy(frames.normals[i]); B.copy(frames.binormals[i]);
    const r = typeof radiusFn === 'function' ? radiusFn(u) : radiusFn;
    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const a = v * Math.PI * 2;
      const cos = Math.cos(a), sin = Math.sin(a);
      positions.push(
        P.x + r * (cos * N.x + sin * B.x),
        P.y + r * (cos * N.y + sin * B.y),
        P.z + r * (cos * N.z + sin * B.z)
      );
      uvs.push(u * uvScale, v);
    }
  }
  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j, b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1, d = i * stride + j + 1;
      indices.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function tube(points, radius, opts = {}) {
  return variableTube(points, radius, opts);
}

/** An organic ellipsoid with optional warp */
export function blob(rx, ry, rz, { segments = 24, warp = null, center = [0, 0, 0] } = {}) {
  const geo = new THREE.SphereGeometry(1, segments, Math.round(segments * 0.75));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (warp) [x, y, z] = warp(x, y, z);
    pos.setXYZ(i, x * rx + center[0], y * ry + center[1], z * rz + center[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A long bone: tapered shaft + rounded epiphyses */
export function longBone(a, b, rMid, rEnd = rMid * 1.45, mat = null) {
  const group = new THREE.Group();
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(rMid * 1.05, rMid, len * 0.92, 10, 2),
    mat
  );
  shaft.position.copy(va).add(vb).multiplyScalar(0.5);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  group.add(shaft);
  for (const [p, r] of [[va, rEnd], [vb, rEnd * 0.92]]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    cap.position.copy(p);
    cap.scale.set(1, 0.8, 1);
    group.add(cap);
  }
  return group;
}

/** Flat irregular bone plate (scapula, pelvis) from 2D outline in XY, extruded in Z */
export function bonePlate(outline, depth = 0.012, mat = null) {
  const shape = new THREE.Shape();
  outline.forEach(([x, y], i) => i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: depth * 0.35, bevelSize: depth * 0.3, bevelSegments: 2, curveSegments: 8
  });
  geo.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geo, mat);
}

export function seededRandom(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
