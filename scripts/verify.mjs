const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : noop) });
global.document = {
  createElement(tag) {
    if (tag === 'canvas') return { width: 0, height: 0, getContext: () => ctx2d };
    return new FakeImg();
  },
  createElementNS(ns, tag) { return new FakeImg(); }
};
class FakeImg {
  addEventListener(ev, fn){ if(ev==='load') queueMicrotask(fn); }
  removeEventListener(){}
  set src(v) { this._src = v; queueMicrotask(() => this.onload?.()); }
  get src() { return this._src; }
}
global.Image = FakeImg;
global.window = { devicePixelRatio: 1 };

const THREE = await import('three');
const { createMaterials } = await import('../src/textures.js');
const { buildPig } = await import('../src/pig.js');
const { buildFarm } = await import('../src/farm.js');
const { DigestionSim } = await import('../src/digestion.js');
const { PARTS, FEEDS, QUIZ, PART_MAP } = await import('../src/anatomy-data.js');

const M = createMaterials();
const scene = new THREE.Scene();
const farm = buildFarm(scene, M);
const pig = buildPig(M);
scene.add(pig.root);

let meshes = 0, badPos = 0, tris = 0;
pig.root.traverse(o => {
  if (!o.isMesh) return;
  meshes++;
  const pos = o.geometry.attributes.position;
  if (!pos) { console.error('NO POS', o.name); return; }
  for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) badPos++;
  tris += o.geometry.index ? o.geometry.index.count / 3 : pos.count / 3;
});
console.log('Meshes:', meshes, 'Triangles:', Math.round(tris), 'Non-finite coords:', badPos);

const missing = PARTS.filter(p => !pig.parts.has(p.id)).map(p => p.id);
const extra = [...pig.parts.keys()].filter(id => !PART_MAP[id]);
console.log('Missing part geometry:', missing);
console.log('Extra part ids:', extra);
console.log('Layers:', Object.fromEntries(Object.entries(pig.layers).map(([k,v]) => [k, v.children.length])));

// Check all layer groups and part groups are non-empty
const emptyParts = [...pig.parts.entries()].filter(([id, p]) => p.meshes.length === 0).map(([id]) => id);
console.log('Empty parts:', emptyParts);

// Check curves
for (const [k, c] of Object.entries(pig.tracts)) {
  const p = c.getPointAt(0.5);
  console.log('Curve', k, 'len', c.getLength().toFixed(2), 'mid', p.toArray().map(x => x.toFixed(2)).join(','));
}

// Run digestion simulation through full cycle for each feed
let completed = 0, stages = new Set();
const sim = new DigestionSim(pig, farm, { onComplete: () => completed++ });
for (const feed of FEEDS) {
  sim.start(feed.id);
  for (let i = 0; i < 2000 && sim.active; i++) { sim.update(0.1); stages.add(sim.stageIndex); }
}
console.log('Digestion runs completed:', completed, 'stages seen:', [...stages].sort());
console.log('Droppings in scene:', sim.droppings.length);
console.log('Quiz items:', QUIZ.length, 'answers valid:', QUIZ.filter(q => q.choices || PART_MAP[q.answer]).length);
