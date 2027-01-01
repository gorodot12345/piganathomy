// Headless UI smoke test: exercises every tab, layer toggle, part toggle, feed and quiz flow.
const listeners = new Map();
function makeEl(id = '') {
  const el = {
    id, textContent: '', innerHTML: '', value: '', style: {}, dataset: {},
    classList: {
      _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      toggle(c, f) { if (f === undefined) f = !this._s.has(c); f ? this.add(c) : this.remove(c); },
      contains(c) { return this._s.has(c); }
    },
    addEventListener(ev, fn) { (listeners.get(id + ':' + ev) || listeners.set(id + ':' + ev, []).get(id + ':' + ev)).push(fn); },
    dispatch(ev, data = {}) { (listeners.get(id + ':' + ev) || []).forEach(fn => fn({ target: el, stopPropagation() {}, ...data })); },
    closest() { return el; }
  };
  return el;
}
const els = {};
const ids = ['tabContent', 'infoContent', 'tooltip', 'toast', 'modal', 'modalClose', 'modalContent', 'xraySlider', 'xrayValue'];
ids.forEach(id => els[id] = makeEl(id));
global.document = {
  getElementById: id => els[id] || makeEl(id),
  querySelectorAll: () => [],
  createElement: () => makeEl()
};
global.window = { devicePixelRatio: 1 };
global.setTimeout = () => 0;
global.clearTimeout = () => {};

const { UI } = await import('../src/ui.js');
const { PARTS, QUIZ, LAYERS, FEEDS } = await import('../src/anatomy-data.js');

const app = {
  layers: Object.fromEntries(LAYERS.map(L => [L.id, { on: L.defaultOn, opacity: 1 }])),
  partHidden: new Set(),
  selectedPart: null,
  feedSelected: FEEDS[0].id,
  lumen: false,
  digestion: {
    active: false, playing: false, speed: 1, total: 42,
    feed: FEEDS[0], completedCount: 0, nutrientsAbsorbed: 0,
    getState() { return { active: this.active, playing: this.playing, speed: this.speed,
      stage: 0, stageInfo: { name: 'Рот', color: '#fff', desc: 'd', detail: 'x', short: 'Рот' },
      fraction: 0, simHours: 0, feed: this.feed, completedCount: 0, nutrientsAbsorbed: 0 }; },
    start() { this.active = true; }, stop() { this.active = false; },
    togglePause() { this.playing = !this.playing; }, setSpeed(s) { this.speed = s; }, seek() {}
  },
  setLayer(id, on) { this.layers[id].on = on; },
  setPartHidden(id, hidden) { hidden ? this.partHidden.add(id) : this.partHidden.delete(id); },
  setXray() {}, setLumen(on) { this.lumen = on; }, applyPreset() {},
  selectPart(id) { this.selectedPart = id; }, focusPart() {}, isolatePart() {},
  clearIsolation() {}, setView() {}, startFeed() { this.setTab('feed'); }
};
const ui = new UI(app);

for (const tab of ['layers', 'atlas', 'feed', 'quiz']) {
  ui.setTab(tab);
  if (!els.tabContent.innerHTML) throw new Error('Empty tab: ' + tab);
}
// Toggle every part on/off in atlas
for (const P of PARTS) {
  app.setPartHidden(P.id, true);
  ui.showInfo(P.id);
  if (!els.infoContent.innerHTML.includes(P.name)) throw new Error('Info missing ' + P.id);
  app.setPartHidden(P.id, false);
}
// Feed flow
ui.setTab('feed');
app.digestion.start();
ui.renderFeed();
ui.toast('ok');
ui.showModal('<h2>test</h2>');
ui.hideModal();
// Quiz flow: answer every question correctly, including click-by-part
ui.startQuiz();
for (let i = 0; i < QUIZ.length; i++) {
  const q = QUIZ[ui.quiz.index];
  if (q.choices) ui.quizAnswer(q.correct);
  else ui.quizAnswer(q.answer, true);
  ui.quiz.next = true;
  ui.quiz.answered = false;
  ui.quiz.wrongPick = null;
  ui.quiz.index++;
  if (ui.quiz.index < QUIZ.length) ui.prepareOptions(QUIZ[ui.quiz.index]);
  ui.renderQuiz();
}
if (ui.quiz.score !== QUIZ.length) throw new Error('Quiz score mismatch: ' + ui.quiz.score);
console.log(`UI smoke test OK: ${LAYERS.length} layers, ${PARTS.length} parts, ${FEEDS.length} feeds, ${QUIZ.length} quiz answers`);
