import * as THREE from 'three';
import { TEXTURES } from './texture-data.js';
import { seededRandom } from './geometry.js';

const loader = new THREE.TextureLoader();

function photo(key, repeatX = 2, repeatY = 2) {
  const tex = loader.load(TEXTURES[key]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function bumpOf(colorTex, scale = 0.012) {
  const b = colorTex.clone();
  b.colorSpace = THREE.NoColorSpace;
  b.needsUpdate = true;
  return { map: b, bumpScale: scale };
}

/** Procedural anatomical texture generator (fully offline, deterministic) */
export function proceduralTexture({
  size = 256, base = '#c47973', dark = '#9b4a48', light = '#e0a09a',
  pattern = 'mottled', seed = 7, repeat = 2
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rnd = seededRandom(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // fine organic grain
  for (let i = 0; i < size * 12; i++) {
    const x = rnd() * size, y = rnd() * size, r = 0.4 + rnd() * 1.6;
    ctx.fillStyle = rnd() > 0.5 ? dark : light;
    ctx.globalAlpha = 0.04 + rnd() * 0.09;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (pattern === 'mottled' || pattern === 'gyri') {
    for (let i = 0; i < 90; i++) {
      const x = rnd() * size, y = rnd() * size, r = 6 + rnd() * 24;
      ctx.fillStyle = rnd() > 0.5 ? dark : light;
      ctx.globalAlpha = 0.06 + rnd() * 0.08;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.5 + rnd()), rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (pattern === 'gyri' || pattern === 'rugae') {
    ctx.lineCap = 'round';
    const count = pattern === 'gyri' ? 55 : 24;
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      let x = rnd() * size, y = rnd() * size;
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (rnd() - 0.5) * 48; y += (rnd() - 0.5) * 48;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = dark;
      ctx.globalAlpha = 0.18 + rnd() * 0.2;
      ctx.lineWidth = 2 + rnd() * 4;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (pattern === 'lobular') {
    for (let i = 0; i < 160; i++) {
      const x = rnd() * size, y = rnd() * size, r = 4 + rnd() * 11;
      ctx.fillStyle = rnd() > 0.4 ? light : dark;
      ctx.globalAlpha = 0.08 + rnd() * 0.1;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = dark; ctx.globalAlpha = 0.14; ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (pattern === 'vessels') {
    for (let i = 0; i < 28; i++) {
      ctx.beginPath();
      let x = rnd() * size, y = rnd() * size;
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (rnd() - 0.3) * 45; y += (rnd() - 0.5) * 45;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = dark; ctx.globalAlpha = 0.16 + rnd() * 0.15;
      ctx.lineWidth = 0.8 + rnd() * 1.8;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (pattern === 'speckle') {
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = rnd() > 0.5 ? dark : light;
      ctx.globalAlpha = 0.08 + rnd() * 0.14;
      ctx.beginPath();
      ctx.arc(rnd() * size, rnd() * size, 0.5 + rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

export function createMaterials() {
  const skinMap = photo('pig_skin', 3, 2);
  const muscleMap = photo('muscle', 2.5, 2);
  const boneMap = photo('bone', 2, 2);
  const woodMap = photo('wood', 2, 1);
  const strawMap = photo('straw', 3, 3);
  const dirtMap = photo('dirt', 6, 6);
  const liverMap = photo('liver', 1.5, 1.5);
  const intestineMap = photo('intestine', 2, 2);
  const lungMap = photo('lung', 1.5, 1.5);

  const std = (opts) => new THREE.MeshStandardMaterial(opts);
  const proc = (opts) => {
    const map = proceduralTexture(opts);
    return std({ map, bumpMap: map, bumpScale: opts.bumpScale ?? 0.008, roughness: opts.roughness ?? 0.52, metalness: 0 });
  };

  const skinMapB = bumpOf(skinMap, 0.012);
  const muscleMapB = bumpOf(muscleMap, 0.016);
  const boneMapB = bumpOf(boneMap, 0.01);
  const liverMapB = bumpOf(liverMap, 0.01);
  const intestineMapB = bumpOf(intestineMap, 0.008);
  const lungMapB = bumpOf(lungMap, 0.012);

  return {
    skin: new THREE.MeshPhysicalMaterial({
      map: skinMap, bumpMap: skinMapB.map, bumpScale: 0.012,
      roughness: 0.72, metalness: 0, sheen: 0.35, sheenRoughness: 0.8,
      sheenColor: new THREE.Color('#ffd5cf')
    }),
    skinInner: std({ color: '#d88e8a', roughness: 0.8, side: THREE.DoubleSide }),
    bristle: std({ color: '#b89684', roughness: 0.9 }),
    hoof: std({ color: '#4a403a', roughness: 0.62, bumpMap: boneMapB.map, bumpScale: 0.006 }),
    eye: new THREE.MeshPhysicalMaterial({ color: '#2b1c17', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
    eyeWhite: std({ color: '#efe3d7', roughness: 0.35 }),
    nostril: std({ color: '#8d5352', roughness: 0.85 }),
    muscle: std({ map: muscleMap, bumpMap: muscleMapB.map, bumpScale: 0.016, roughness: 0.46 }),
    fat: proc({ base: '#f2dfc0', dark: '#dcc29a', light: '#fff1d8', pattern: 'lobular', bumpScale: 0.006, roughness: 0.58 }),
    bone: std({ map: boneMap, bumpMap: boneMapB.map, bumpScale: 0.01, roughness: 0.68 }),
    cartilage: std({ color: '#dcd2c4', roughness: 0.5 }),
    heart: proc({ base: '#a33b3c', dark: '#742326', light: '#c96260', pattern: 'vessels', roughness: 0.38 }),
    lung: std({ map: lungMap, bumpMap: lungMapB.map, bumpScale: 0.012, roughness: 0.58 }),
    trachea: proc({ base: '#d8c4bb', dark: '#b59a90', light: '#eee0d9', pattern: 'rugae', roughness: 0.55 }),
    liver: std({ map: liverMap, bumpMap: liverMapB.map, bumpScale: 0.01, roughness: 0.42 }),
    gallbladder: proc({ base: '#6f8c3b', dark: '#4b6323', light: '#98b35d', pattern: 'mottled', roughness: 0.42 }),
    stomach: proc({ base: '#d79c91', dark: '#b5716a', light: '#ecc0b5', pattern: 'rugae', roughness: 0.48 }),
    spleen: proc({ base: '#7c3f4b', dark: '#572530', light: '#a15b68', pattern: 'mottled', roughness: 0.46 }),
    pancreas: proc({ base: '#e0c29c', dark: '#bd9a70', light: '#f2dec2', pattern: 'lobular', roughness: 0.55 }),
    smallIntestine: std({ map: intestineMap, bumpMap: intestineMapB.map, bumpScale: 0.008, roughness: 0.45 }),
    largeIntestine: proc({ base: '#c58e80', dark: '#9c665a', light: '#e0b3a4', pattern: 'vessels', roughness: 0.5 }),
    mesentery: new THREE.MeshStandardMaterial({ color: '#f0d4b6', roughness: 0.65, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
    kidney: proc({ base: '#9b4c40', dark: '#6d2f28', light: '#bf7365', pattern: 'mottled', roughness: 0.4 }),
    bladder: proc({ base: '#e0b9a8', dark: '#c09482', light: '#f2d8cb', pattern: 'mottled', roughness: 0.48 }),
    uterus: proc({ base: '#d29a94', dark: '#ad726c', light: '#e8bdb7', pattern: 'mottled', roughness: 0.5 }),
    brain: proc({ base: '#dfb9ad', dark: '#b78b80', light: '#f0d4ca', pattern: 'gyri', roughness: 0.55 }),
    nerve: std({ color: '#ebd892', roughness: 0.55 }),
    artery: std({ color: '#be3b3d', roughness: 0.42 }),
    vein: std({ color: '#4b5e94', roughness: 0.45 }),
    diaphragm: proc({ base: '#b85555', dark: '#8b3538', light: '#d67c78', pattern: 'vessels', roughness: 0.5, side: THREE.DoubleSide }),
    wood: std({ map: woodMap, bumpMap: woodMap, bumpScale: 0.022, roughness: 0.9 }),
    woodDark: std({ color: '#7b6148', map: woodMap, roughness: 0.92 }),
    straw: std({ map: strawMap, bumpMap: strawMap, bumpScale: 0.03, roughness: 0.96 }),
    dirt: std({ map: dirtMap, bumpMap: dirtMap, bumpScale: 0.028, roughness: 0.98 }),
    metal: std({ color: '#7d8488', roughness: 0.45, metalness: 0.6 }),
    feed: {
      grain: std({ color: '#d9b063', roughness: 0.85 }),
      apple: std({ color: '#b63a30', roughness: 0.42 }),
      grass: std({ color: '#6f9c42', roughness: 0.85 }),
      porridge: std({ color: '#e5d5ac', roughness: 0.7 })
    }
  };
}
