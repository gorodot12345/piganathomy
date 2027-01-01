import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMaterials } from './textures.js';
import { buildFarm } from './farm.js';
import { buildPig } from './pig.js';
import { DigestionSim } from './digestion.js';
import { UI } from './ui.js';
import { LAYERS, PART_MAP, QUIZ } from './anatomy-data.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 200);
camera.position.set(2.3, 1.45, 2.5);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.55;
controls.maxDistance = 12;
controls.maxPolarAngle = Math.PI * 0.495;
controls.target.set(-0.05, 0.62, 0);
controls.update();

const M = createMaterials();
const farm = buildFarm(scene, M);
const pig = buildPig(M);
scene.add(pig.root);

// Give every mesh its own material instance so highlighting / x-ray / lumen stay local
pig.root.traverse(o => {
  if (o.isMesh) {
    o.material = o.material.clone();
    o.userData.baseOpacity = o.material.opacity ?? 1;
    o.userData.baseEmissive = o.material.emissive ? o.material.emissive.getHex() : 0x000000;
  }
});

const VIEW_PRESETS = {
  threeQuarter: { pos: [2.3, 1.45, 2.5], target: [-0.05, 0.62, 0] },
  side:         { pos: [0.0, 0.78, 3.0], target: [-0.05, 0.62, 0] },
  front:        { pos: [3.1, 0.92, 0.02], target: [0.15, 0.62, 0] },
  top:          { pos: [-0.05, 3.5, 0.02], target: [-0.05, 0.6, 0] },
  farm:         { pos: [4.4, 2.5, 4.9], target: [0.0, 0.72, -0.3] },
  cutaway:      { pos: [0.05, 0.82, 2.25], target: [-0.08, 0.58, 0], preset: 'xray' }
};

const state = {
  layers: Object.fromEntries(LAYERS.map(L => [L.id, { on: L.defaultOn, opacity: 1 }])),
  partHidden: new Set(),
  selectedPart: null,
  feedSelected: 'grain',
  lumen: false,
  xray: 100,
  goalPos: null,
  goalTarget: null,
  highlight: null
};

function isVisibleChain(obj) {
  let o = obj;
  while (o) { if (!o.visible) return false; o = o.parent; }
  return true;
}

function applyMaterialStates() {
  // Layer visibility
  for (const L of LAYERS) {
    pig.layers[L.id].visible = state.layers[L.id].on;
  }
  // Individual part visibility
  for (const [id, part] of pig.parts) {
    part.group.visible = !state.partHidden.has(id);
  }
  // Skin x-ray opacity (includes headPivot subtree)
  const skinOpacity = state.xray / 100;
  pig.layers.skin.traverse(o => {
    if (!o.isMesh) return;
    const mat = o.material;
    if (mat.transparent !== (skinOpacity < 0.99)) {
      mat.transparent = skinOpacity < 0.99;
      mat.depthWrite = skinOpacity >= 0.99;
      mat.needsUpdate = true;
    }
    mat.opacity = skinOpacity;
  });
  // Lumen / transparent organs for watching digestion
  for (const L of ['organs', 'nervous', 'vessels']) {
    pig.layers[L].traverse(o => {
      if (!o.isMesh) return;
      const mat = o.material;
      const op = state.lumen ? Math.min(0.36, o.userData.baseOpacity) : o.userData.baseOpacity;
      if (mat.transparent !== (op < 0.99)) {
        mat.transparent = op < 0.99;
        mat.depthWrite = op >= 0.99;
        mat.needsUpdate = true;
      }
      mat.opacity = op;
    });
  }
  // Highlight selected part
  pig.root.traverse(o => {
    if (!o.isMesh || !o.material.emissive) return;
    const isSelected = state.highlight && o.userData.partId === state.highlight;
    o.material.emissive.setHex(isSelected ? 0x5a2e16 : o.userData.baseEmissive);
    o.material.emissiveIntensity = isSelected ? 0.85 : 1;
  });
}

const app = {
  layers: state.layers,
  partHidden: state.partHidden,
  digestion: null,
  selectedPart: null,
  feedSelected: state.feedSelected,
  lumen: false,

  setLayer(id, on) {
    state.layers[id].on = on;
    applyMaterialStates();
  },

  setPartHidden(id, hidden) {
    if (hidden) state.partHidden.add(id); else state.partHidden.delete(id);
    applyMaterialStates();
  },

  setXray(v) {
    state.xray = v;
    document.getElementById('xraySlider').value = v;
    document.getElementById('xrayValue').textContent = v + '%';
    applyMaterialStates();
  },

  setLumen(on) {
    state.lumen = on;
    app.lumen = on;
    applyMaterialStates();
    ui.toast(on ? 'Просвет органов: внутренний путь пищи виден сквозь стенки' : 'Прозрачность органов отключена');
  },

  applyPreset(name) {
    const off = () => LAYERS.forEach(L => state.layers[L.id].on = false);
    if (name === 'outside') { off(); state.layers.skin.on = true; state.xray = 100; state.lumen = false; }
    else if (name === 'muscles') { off(); state.layers.muscles.on = true; state.xray = 100; state.lumen = false; }
    else if (name === 'skeleton') { off(); state.layers.skeleton.on = true; state.xray = 100; state.lumen = false; }
    else if (name === 'organs') { off(); state.layers.organs.on = true; state.xray = 100; state.lumen = false; }
    else if (name === 'xray') {
      off(); state.layers.skin.on = true; state.layers.skeleton.on = true; state.layers.organs.on = true;
      state.xray = 22; state.lumen = false;
    } else if (name === 'all') {
      LAYERS.forEach(L => state.layers[L.id].on = true); state.xray = 100; state.lumen = false;
    }
    document.getElementById('xraySlider').value = state.xray;
    document.getElementById('xrayValue').textContent = state.xray + '%';
    if (['organs', 'muscles', 'skeleton', 'xray'].includes(name)) {
      state.goalTarget = new THREE.Vector3(-0.08, 0.60, 0);
      state.goalPos = new THREE.Vector3(1.15, 0.95, 1.75);
    } else if (['outside', 'all'].includes(name)) {
      state.goalTarget = new THREE.Vector3(-0.05, 0.62, 0);
      state.goalPos = new THREE.Vector3(2.3, 1.45, 2.5);
    }
    applyMaterialStates();
  },

  selectPart(id, focus = false) {
    state.selectedPart = id;
    state.highlight = id;
    app.selectedPart = id;
    applyMaterialStates();
    ui.showInfo(id);
    if (ui.tab === 'atlas' || ui.tab === 'layers') ui.renderTab();
    if (focus) app.focusPart(id);
  },

  focusPart(id) {
    const part = pig.parts.get(id);
    if (!part) return;
    if (state.layers[part.layer] && !state.layers[part.layer].on) app.setLayer(part.layer, true);
    if (state.partHidden.has(id)) app.setPartHidden(id, false);
    const dir = camera.position.clone().sub(controls.target).normalize();
    if (dir.lengthSq() < 0.01) dir.set(0.6, 0.35, 0.7).normalize();
    const dist = THREE.MathUtils.clamp(part.radius * 3.3, 0.7, 2.7);
    state.goalTarget = part.focus.clone();
    state.goalPos = part.focus.clone().add(dir.multiplyScalar(dist));
  },

  isolatePart(id) {
    const part = pig.parts.get(id);
    if (!part) return;
    app.applyPreset('outside');
    LAYERS.forEach(L => state.layers[L.id].on = false);
    state.layers[part.layer].on = true;
    for (const pid of pig.parts.keys()) state.partHidden.add(pid);
    state.partHidden.delete(id);
    applyMaterialStates();
    app.selectPart(id, true);
  },

  clearIsolation() {
    state.partHidden.clear();
    applyMaterialStates();
    ui.toast('Все органы снова видимы');
  },

  setView(name) {
    const V = VIEW_PRESETS[name];
    if (!V) return;
    if (V.preset) app.applyPreset(V.preset);
    state.goalPos = new THREE.Vector3(...V.pos);
    state.goalTarget = new THREE.Vector3(...V.target);
    document.querySelectorAll('#viewPresets .pill').forEach(p => p.classList.toggle('active', p.dataset.view === name));
  },

  startFeed(feedId) {
    app.applyPreset('organs');
    state.xray = 20;
    document.getElementById('xraySlider').value = 20;
    document.getElementById('xrayValue').textContent = '20%';
    state.layers.skin.on = true;
    state.layers.skeleton.on = false;
    state.lumen = true;
    app.lumen = true;
    applyMaterialStates();
    app.setView('threeQuarter');
    digestion.start(feedId);
    ui.toast('Кормление начато — следите за движением пищи по тракту');
  }
};

const digestion = new DigestionSim(pig, farm, {
  onStage(stage, info) {
    if (ui.tab === 'feed') ui.renderFeed();
    if (stage === 0) sound.grunt();
    if (stage === 5) ui.toast('Пища прошла весь пищеварительный тракт');
  },
  onState() { /* rendered on a throttle in the animation loop */ },
  onComplete() {
    ui.toast('Пищеварение завершено · порция добавлена в статистику', 3400);
    sound.chime();
    if (ui.tab === 'feed') ui.renderFeed();
  },
  onStop() { if (ui.tab === 'feed') ui.renderFeed(); }
});
app.digestion = digestion;

const ui = new UI(app);
applyMaterialStates();

// ---- Farm ambience (synthesized offline WebAudio) ----
const sound = {
  ctx: null, on: false, timer: null,
  toggle() {
    this.on = !this.on;
    document.getElementById('btnSound').textContent = this.on ? '🔊' : '🔇';
    if (this.on) {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      this.ctx.resume();
      this.startAmbience();
    } else if (this.timer) { clearInterval(this.timer); this.timer = null; }
  },
  startAmbience() {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (!this.on || !this.ctx) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1400 + Math.random() * 800, t);
      o.frequency.exponentialRampToValueAtTime(900 + Math.random() * 500, t + 0.14);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.012, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(this.ctx.destination);
      o.start(t); o.stop(t + 0.2);
    }, 2600);
  },
  grunt() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(85, t + 0.28);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.025, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    o.connect(f).connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + 0.34);
  },
  chime() {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t + i * 0.1);
      g.gain.linearRampToValueAtTime(0.025, t + i * 0.1 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.1 + 0.35);
      o.connect(g).connect(this.ctx.destination);
      o.start(t + i * 0.1); o.stop(t + i * 0.1 + 0.36);
    });
  }
};

// ---- Controls & events ----
document.getElementById('btnSound').addEventListener('click', () => sound.toggle());
document.getElementById('timeOfDay').addEventListener('change', e => farm.setTimeOfDay(e.target.value));
document.getElementById('xraySlider').addEventListener('input', e => app.setXray(Number(e.target.value)));
document.querySelectorAll('#viewPresets .pill').forEach(p => p.addEventListener('click', () => app.setView(p.dataset.view)));
document.getElementById('btnHelp').addEventListener('click', () => {
  ui.showModal(`<h2>Как пользоваться тренажёром</h2>
    <h3>Управление камерой</h3>
    <ul><li>Левая кнопка мыши — вращение вокруг свиньи</li><li>Колесо — приближение / отдаление</li><li>Правая кнопка — панорама</li></ul>
    <h3>Изучение анатомии</h3>
    <ul><li>Вкладка <b>Слои</b>: включайте кожу, мышцы, скелет, органы, нервы и сосуды; используйте ползунок <b>Рентген</b> для полупрозрачной кожи</li>
    <li>Вкладка <b>Атлас</b>: поиск по органам, карточка с функцией, массой и фактами; глазами можно убрать любой орган</li>
    <li>Клик по органу в 3D открывает карточку, кнопка «Приблизить» наводит камеру, «Изолировать» оставляет только выбранную структуру</li></ul>
    <h3>Пищеварение</h3>
    <ul><li>Выберите корм и нажмите «Покормить»: болюс пройдёт рот → пищевод → желудок → тонкую и толстую кишку → выделение</li>
    <li>Можно ставить на паузу, менять скорость 1× / 2× / 4× и перескакивать между стадиями</li></ul>
    <h3>Горячие клавиши</h3>
    <p><kbd>1</kbd>–<kbd>6</kbd> виды · <kbd>H</kbd> скрыть панели · <kbd>R</kbd> сброс камеры · <kbd>Пробел</kbd> пауза кормления · <kbd>Esc</kbd> закрыть окно</p>
    <p class="muted" style="margin-top:14px">Это учебная анатомическая модель: свинья не чувствует боли и не реагирует на отключение слоёв.</p>`);
});

// Raycasting
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downXY = null;

function pickPart(clientX, clientY) {
  pointer.x = (clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pig.root.children, true);
  for (const hit of hits) {
    if (!isVisibleChain(hit.object)) continue;
    const id = hit.object.userData.partId;
    if (id && PART_MAP[id]) return id;
  }
  return null;
}

canvas.addEventListener('pointerdown', e => { downXY = [e.clientX, e.clientY]; });
canvas.addEventListener('pointermove', e => {
  if (e.buttons) { ui.tooltip.style.opacity = 0; return; }
  const id = pickPart(e.clientX, e.clientY);
  if (id) {
    ui.tooltip.textContent = PART_MAP[id].name;
    ui.tooltip.style.left = (e.clientX + 14) + 'px';
    ui.tooltip.style.top = (e.clientY + 14) + 'px';
    ui.tooltip.style.opacity = 1;
    canvas.style.cursor = 'pointer';
  } else {
    ui.tooltip.style.opacity = 0;
    canvas.style.cursor = 'grab';
  }
});
canvas.addEventListener('pointerleave', () => { ui.tooltip.style.opacity = 0; });
canvas.addEventListener('pointerup', e => {
  if (!downXY || Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]) > 5) return;
  const id = pickPart(e.clientX, e.clientY);
  if (!id) return;
  if (ui.quiz.active && !ui.quiz.answered && ui.quiz.index < QUIZ.length) {
    const question = QUIZ[ui.quiz.index];
    if (question.choices) return;
    if (!ui.quiz.options.includes(id) && id !== question.answer) return;
    ui.quizAnswer(id, true);
  } else {
    app.selectPart(id, false);
  }
});

window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const views = ['threeQuarter', 'side', 'front', 'top', 'farm', 'cutaway'];
  if (e.key >= '1' && e.key <= '6') app.setView(views[Number(e.key) - 1]);
  else if (e.key.toLowerCase() === 'r') app.setView('threeQuarter');
  else if (e.key.toLowerCase() === 'h') {
    document.querySelectorAll('.panel, .topbar, .bottombar').forEach(el => el.style.display = el.style.display === 'none' ? '' : 'none');
  } else if (e.code === 'Space' && digestion.active) { e.preventDefault(); digestion.togglePause(); ui.renderFeed(); }
  else if (e.key === 'Escape') ui.hideModal();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Main loop ----
const clock = new THREE.Clock();
let feedRefresh = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Smooth camera transitions
  if (state.goalPos && state.goalTarget) {
    const k = Math.min(1, dt * 5.5);
    camera.position.lerp(state.goalPos, k);
    controls.target.lerp(state.goalTarget, k);
    if (camera.position.distanceTo(state.goalPos) < 0.008 && controls.target.distanceTo(state.goalTarget) < 0.008) {
      state.goalPos = state.goalTarget = null;
    }
  }
  controls.update();

  // Subtle life-like physiology (no pain / reaction to dissection)
  const breath = 1 + 0.025 * Math.sin(t * 1.8);
  for (const l of pig.lungParts) l.scale.setScalar(breath);
  const beat = 1 + 0.03 * Math.pow(Math.max(0, Math.sin(t * 6.5)), 8);
  pig.heartBody.scale.setScalar(beat);
  if (!digestion.active) pig.tailPivot.rotation.y = 0.12 * Math.sin(t * 1.3);

  digestion.update(dt);

  feedRefresh += dt;
  if (feedRefresh > 0.12) { feedRefresh = 0; ui.refreshFeedLive(); }

  renderer.render(scene, camera);
}
animate();
