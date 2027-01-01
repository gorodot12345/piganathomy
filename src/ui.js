import { LAYERS, PARTS, PART_MAP, SYSTEMS, FEEDS, DIGESTION_STAGES, QUIZ } from './anatomy-data.js';

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class UI {
  constructor(app) {
    this.app = app;
    this.tab = 'layers';
    this.search = '';
    this.collapsed = new Set();
    this.quiz = { active: false, index: 0, score: 0, answered: false, options: [], wrongPick: null };
    this.toastTimer = null;

    this.tabContent = document.getElementById('tabContent');
    this.infoContent = document.getElementById('infoContent');
    this.tooltip = document.getElementById('tooltip');
    this.toastEl = document.getElementById('toast');
    this.modal = document.getElementById('modal');

    document.querySelectorAll('.tab').forEach(btn => {
      btn.addEventListener('click', () => this.setTab(btn.dataset.tab));
    });
    this.tabContent.addEventListener('click', e => this.onTabClick(e));
    this.tabContent.addEventListener('input', e => {
      if (e.target.id === 'partSearch') { this.search = e.target.value.toLowerCase(); this.renderTab(); }
    });
    this.infoContent.addEventListener('click', e => this.onInfoClick(e));
    document.getElementById('modalClose').addEventListener('click', () => this.hideModal());
    this.modal.addEventListener('click', e => { if (e.target === this.modal) this.hideModal(); });

    this.renderTab();
    this.showInfo(null);
  }

  setTab(tab) {
    this.tab = tab;
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    this.renderTab();
  }

  toast(msg, ms = 2600) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  showModal(html) {
    document.getElementById('modalContent').innerHTML = html;
    this.modal.classList.remove('hidden');
  }
  hideModal() { this.modal.classList.add('hidden'); }

  renderTab() {
    if (this.tab === 'layers') this.renderLayers();
    else if (this.tab === 'atlas') this.renderAtlas();
    else if (this.tab === 'feed') this.renderFeed();
    else if (this.tab === 'quiz') this.renderQuiz();
  }

  renderLayers() {
    const A = this.app;
    const h = [];
    h.push(`<div class="section-title">Слои модели</div>`);
    for (const L of LAYERS) {
      const st = A.layers[L.id];
      h.push(`<div class="card">
        <div class="row-between">
          <div class="row">
            <span class="swatch" style="background:${L.color}"></span>
            <div><div class="layer-name">${L.name}</div><div class="layer-desc">${L.desc}</div></div>
          </div>
          <button class="switch ${st.on ? 'on' : ''}" data-action="toggle-layer" data-id="${L.id}"></button>
        </div>
      </div>`);
    }
    h.push(`<div class="section-title">Быстрые режимы</div><div class="btn-grid">
      <button class="btn btn-small" data-action="preset" data-preset="outside">Внешний вид</button>
      <button class="btn btn-small" data-action="preset" data-preset="muscles">Мышцы</button>
      <button class="btn btn-small" data-action="preset" data-preset="skeleton">Скелет</button>
      <button class="btn btn-small" data-action="preset" data-preset="organs">Органы</button>
      <button class="btn btn-small" data-action="preset" data-preset="xray">Рентген</button>
      <button class="btn btn-small" data-action="preset" data-preset="all">Показать всё</button>
    </div>`);

    h.push(`<div class="section-title">Убрать отдельные органы</div>`);
    const grouped = {};
    for (const P of PARTS) {
      if (P.layer !== 'organs' && P.layer !== 'nervous' && P.layer !== 'vessels' && P.layer !== 'muscles') continue;
      (grouped[P.system] ||= []).push(P);
    }
    for (const [sys, list] of Object.entries(grouped)) {
      const S = SYSTEMS[sys];
      const hiddenCount = list.filter(p => A.partHidden.has(p.id)).length;
      const collapsed = this.collapsed.has(sys);
      h.push(`<div class="group-header" data-action="collapse" data-id="${sys}">
        <div class="g-title"><span class="swatch" style="background:${S.color}"></span>${S.name}</div>
        <span class="g-count">${hiddenCount ? `${hiddenCount} скрыто · ` : ''}${collapsed ? '▸' : '▾'}</span>
      </div>`);
      if (!collapsed) {
        for (const P of list) {
          const hidden = A.partHidden.has(P.id);
          h.push(`<div class="part-row ${hidden ? 'hidden-part' : ''}" data-action="select-part" data-id="${P.id}">
            <span class="p-name">${P.name}</span>
            <button class="eye-btn" title="${hidden ? 'Показать' : 'Убрать'}" data-action="toggle-part" data-id="${P.id}">${hidden ? '🚫' : '👁'}</button>
          </div>`);
        }
      }
    }
    this.tabContent.innerHTML = h.join('');
  }

  renderAtlas() {
    const A = this.app;
    const h = [];
    h.push(`<input type="search" id="partSearch" placeholder="Поиск по названию или латинице…" value="${esc(this.search)}">`);
    h.push(`<div class="muted small" style="margin:8px 2px 4px">${PARTS.length} анатомических структур · нажмите для изучения</div>`);
    const grouped = {};
    for (const P of PARTS) {
      const hay = (P.name + ' ' + P.latin + ' ' + P.keywords).toLowerCase();
      if (this.search && !hay.includes(this.search)) continue;
      (grouped[P.system] ||= []).push(P);
    }
    for (const [sys, list] of Object.entries(grouped)) {
      const S = SYSTEMS[sys];
      h.push(`<div class="section-title" style="color:${S.color};display:flex;align-items:center;gap:7px">
        <span class="swatch" style="background:${S.color}"></span>${S.name} (${list.length})</div>`);
      for (const P of list) {
        const hidden = A.partHidden.has(P.id);
        const sel = A.selectedPart === P.id;
        h.push(`<div class="part-row ${sel ? 'selected' : ''} ${hidden ? 'hidden-part' : ''}" data-action="select-part" data-id="${P.id}">
          <span class="p-name">${P.name}</span>
          <button class="eye-btn" data-action="toggle-part" data-id="${P.id}" title="${hidden ? 'Показать' : 'Скрыть'}">${hidden ? '🚫' : '👁'}</button>
        </div>`);
      }
    }
    if (!Object.keys(grouped).length) h.push(`<div class="muted" style="padding:16px">Ничего не найдено</div>`);
    this.tabContent.innerHTML = h.join('');
  }

  renderFeed() {
    const sim = this.app.digestion;
    const st = sim.getState();
    const A = this.app;
    const h = [];
    h.push(`<div class="section-title">Выберите корм</div>`);
    for (const f of FEEDS) {
      h.push(`<div class="feed-card ${A.feedSelected === f.id ? 'active' : ''}" data-action="select-feed" data-id="${f.id}">
        <div class="feed-icon">${f.icon}</div>
        <div class="spacer"><div class="feed-name">${f.name}</div><div class="feed-kcal">${f.kcal} · ${f.composition}</div></div>
      </div>`);
    }
    h.push(`<button class="btn btn-primary btn-full" data-action="feed-start" style="margin:8px 0 12px;padding:11px">🍽️ Покормить и запустить пищеварение</button>`);

    if (st.active) {
      const D = st.stageInfo;
      h.push(`<div class="card">
        <div class="stage-header"><span class="stage-dot" style="background:${D.color}"></span>
          <span class="stage-name">${st.stage + 1}. ${D.name}</span>
          <span class="spacer"></span><span class="muted small">~${st.simHours.toFixed(1)} ч</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${(st.fraction * 100).toFixed(1)}%"></div></div>
        <div class="stage-markers">${DIGESTION_STAGES.map((s, i) =>
          `<span class="stage-marker ${i === st.stage ? 'active' : ''}" data-action="seek-stage" data-stage="${i}">${s.short}</span>`).join('')}</div>
        <p style="font-size:11.8px;line-height:1.55;margin-top:10px">${D.desc}</p>
        <p class="muted small" style="margin-top:6px">${D.detail}</p>
        <div class="row" style="margin-top:10px;gap:6px">
          <button class="btn btn-small" data-action="feed-pause">${st.playing ? '⏸ Пауза' : '▶ Продолжить'}</button>
          ${[1, 2, 4].map(s => `<button class="btn btn-small ${st.speed === s ? 'active' : ''}" data-action="feed-speed" data-speed="${s}">${s}×</button>`).join('')}
          <button class="btn btn-small ${A.lumen ? 'active' : ''}" data-action="toggle-lumen">Просвет</button>
        </div>
        <div class="row" style="margin-top:8px">
          <button class="btn btn-small btn-full" data-action="feed-stop">Завершить опыт</button>
        </div>
      </div>`);
      h.push(`<div class="section-title">Усвоение питательных веществ</div><div class="card">
        ${[['Белки','protein'],['Углеводы','carb'],['Жиры','fat'],['Клетчатка','fiber']].map(([label,key]) =>
          `<div class="abs-row"><span class="abs-label">${label}</span><span class="abs-bar"><i style="width:${st.feed.absorption[key]}%"></i></span><span class="abs-val">${st.feed.absorption[key]}%</span></div>`).join('')}
        <p class="muted small" style="margin-top:9px">${st.feed.note}</p>
      </div>`);
    } else {
      h.push(`<div class="card muted">${FEEDS.find(f => f.id === A.feedSelected).note}<br><br>
        Запустите кормление, чтобы проследить путь пищи: рот → пищевод → желудок → тонкая кишка → толстая кишка → выделение.
        Симуляция учебная: свинья не испытывает дискомфорта и не реагирует на манипуляции.</div>`);
    }
    h.push(`<div class="stat-grid">
      <div class="stat-box"><div class="v">${st.completedCount}</div><div class="l">Порций переварено</div></div>
      <div class="stat-box"><div class="v">${st.nutrientsAbsorbed}</div><div class="l">Порций нутриентов всасено</div></div>
    </div>`);
    this.tabContent.innerHTML = h.join('');
  }

  renderQuiz() {
    const Q = this.quiz;
    const h = [];
    if (!Q.active) {
      h.push(`<div class="welcome-art" style="font-size:34px">🧠</div>
        <div class="welcome-title">Проверьте знания анатомии</div>
        <p class="muted" style="margin-top:8px;text-align:center;line-height:1.6">${QUIZ.length} вопросов. Отвечайте кнопкой или прямо кликом по органу на 3D-модели.</p>
        <button class="btn btn-primary btn-full" data-action="quiz-start" style="margin-top:16px;padding:11px">Начать викторину</button>`);
      this.tabContent.innerHTML = h.join('');
      return;
    }
    if (Q.index >= QUIZ.length) {
      h.push(`<div class="welcome-art" style="font-size:36px">🏆</div>
        <div class="welcome-title" style="text-align:center">Результат: ${Q.score} из ${QUIZ.length}</div>
        <p class="muted" style="margin:10px 0;text-align:center">${Q.score >= QUIZ.length * 0.8 ? 'Отличное знание анатомии свиньи!' : Q.score >= QUIZ.length * 0.5 ? 'Хороший результат — повторите сложные органы в Атласе.' : 'Изучите Атлас и попробуйте ещё раз!'}</p>
        <button class="btn btn-primary btn-full" data-action="quiz-start">Пройти ещё раз</button>`);
      this.tabContent.innerHTML = h.join('');
      return;
    }
    const q = QUIZ[Q.index];
    h.push(`<div class="quiz-progress">Вопрос ${Q.index + 1} из ${QUIZ.length} · Верно: ${Q.score}</div>
      <div class="progress-track" style="margin-top:6px"><div class="progress-fill" style="width:${Q.index / QUIZ.length * 100}%"></div></div>
      <div class="quiz-q">${q.q}</div>
      <div class="quiz-hint">Подсказка: ${q.hint}</div>`);
    if (q.choices) {
      q.choices.forEach((c, i) => {
        let cls = '';
        if (Q.answered) {
          if (i === q.correct) cls = 'correct';
          else if (i === Q.wrongPick) cls = 'wrong';
        }
        h.push(`<button class="quiz-opt ${cls}" data-action="quiz-choice" data-index="${i}">${c}</button>`);
      });
    } else {
      h.push(`<div class="muted small" style="margin-bottom:8px">Найдите орган на модели или выберите ответ:</div>`);
      Q.options.forEach(id => {
        const P = PART_MAP[id];
        let cls = '';
        if (Q.answered) {
          if (id === q.answer) cls = 'correct';
          else if (id === Q.wrongPick) cls = 'wrong';
        }
        h.push(`<button class="quiz-opt ${cls}" data-action="quiz-choice" data-id="${id}">${P.name}</button>`);
      });
    }
    if (Q.answered) {
      const ok = Q.correctFlag;
      const correctName = q.choices ? q.choices[q.correct] : PART_MAP[q.answer]?.name;
      h.push(`<div class="quiz-feedback"><b>${ok ? '✓ Верно!' : '✕ Неверно'}</b> Правильный ответ: ${correctName}.
        ${PART_MAP[q.answer] ? '<br><span class="muted">' + PART_MAP[q.answer].func + '</span>' : ''}</div>
        <button class="btn btn-primary btn-full" data-action="quiz-next" style="margin-top:10px">Следующий вопрос →</button>`);
    }
    this.tabContent.innerHTML = h.join('');
  }

  quizAnswer(value, isPartId = false) {
    const Q = this.quiz;
    if (!Q.active || Q.answered || Q.index >= QUIZ.length) return;
    const q = QUIZ[Q.index];
    let correct;
    if (q.choices) correct = value === q.correct;
    else correct = value === q.answer;
    if (correct) Q.score++;
    else Q.wrongPick = value;
    Q.correctFlag = correct;
    Q.answered = true;
    if (PART_MAP[q.answer]) this.app.selectPart(q.answer, false);
    this.renderQuiz();
  }

  onTabClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const A = this.app;
    const act = el.dataset.action, id = el.dataset.id;
    if (act === 'collapse') {
      if (this.collapsed.has(id)) this.collapsed.delete(id); else this.collapsed.add(id);
      this.renderLayers();
    } else if (act === 'toggle-layer') {
      A.setLayer(id, !A.layers[id].on);
      this.renderLayers();
    } else if (act === 'preset') {
      A.applyPreset(id);
      this.toast({ outside: 'Внешний вид', muscles: 'Мышечная система', skeleton: 'Скелет', organs: 'Внутренние органы', xray: 'Рентген-режим', all: 'Все системы' }[id]);
      this.renderLayers();
    } else if (act === 'toggle-part') {
      e.stopPropagation();
      A.setPartHidden(id, !A.partHidden.has(id));
      this.renderTab();
    } else if (act === 'select-part') {
      A.selectPart(id, true);
    } else if (act === 'select-feed') {
      A.feedSelected = id;
      this.renderFeed();
    } else if (act === 'feed-start') {
      A.startFeed(A.feedSelected);
      this.setTab('feed');
    } else if (act === 'feed-pause') {
      A.digestion.togglePause();
      this.renderFeed();
    } else if (act === 'feed-speed') {
      A.digestion.setSpeed(Number(el.dataset.speed));
      this.renderFeed();
    } else if (act === 'feed-stop') {
      A.digestion.stop();
      this.renderFeed();
    } else if (act === 'seek-stage') {
      const timings = A.digestion.feed.timings;
      const stage = Number(el.dataset.stage);
      const total = A.digestion.total;
      const frac = stage === 5 ? (timings[5] + 0.4) / total : (timings[stage] + timings[stage + 1]) * 0.5 / total;
      A.digestion.seek(frac);
      this.renderFeed();
    } else if (act === 'toggle-lumen') {
      A.setLumen(!A.lumen);
      this.renderFeed();
    } else if (act === 'quiz-start') {
      this.startQuiz();
    } else if (act === 'quiz-choice') {
      if (el.dataset.index !== undefined) this.quizAnswer(Number(el.dataset.index));
      else this.quizAnswer(el.dataset.id, true);
    } else if (act === 'quiz-next') {
      this.quiz.answered = false;
      this.quiz.wrongPick = null;
      this.quiz.index++;
      const q = QUIZ[this.quiz.index];
      if (q && !q.choices) this.prepareOptions(q);
      this.renderQuiz();
    }
  }

  prepareOptions(q) {
    const pool = PARTS.filter(p => p.layer === 'organs' || p.layer === 'muscles' || p.layer === 'skeleton' || p.layer === 'skin').map(p => p.id);
    const distractors = pool.filter(id => id !== q.answer).sort(() => Math.random() - 0.5).slice(0, 3);
    this.quiz.options = [q.answer, ...distractors].sort(() => Math.random() - 0.5);
  }

  startQuiz() {
    this.quiz = { active: true, index: 0, score: 0, answered: false, options: [], wrongPick: null };
    const q = QUIZ[0];
    if (!q.choices) this.prepareOptions(q);
    this.setTab('quiz');
    this.app.applyPreset('organs');
  }

  onInfoClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const A = this.app, id = A.selectedPart;
    if (el.dataset.action === 'info-focus') A.focusPart(id);
    else if (el.dataset.action === 'info-toggle') { A.setPartHidden(id, !A.partHidden.has(id)); this.showInfo(id); this.renderTab(); }
    else if (el.dataset.action === 'info-isolate') { A.isolatePart(id); this.toast('Изолирован выбранный орган'); this.renderTab(); }
    else if (el.dataset.action === 'info-clear-iso') { A.clearIsolation(); this.renderTab(); }
  }

  showInfo(partId) {
    if (!partId || !PART_MAP[partId]) {
      this.infoContent.innerHTML = `
        <div class="welcome-art">🐖</div>
        <div class="welcome-title">Свинья — интерактивный атлас</div>
        <p class="muted" style="text-align:center;margin-top:7px">Выберите любой орган, мышцу или кость на модели или в каталоге</p>
        <ul class="welcome-list">
          <li>Включайте и выключайте слои: кожа, мышцы, скелет, органы, нервы, сосуды</li>
          <li>Убирайте отдельные органы, чтобы увидеть, что находится под ними</li>
          <li>Кормите свинью и наблюдайте весь путь пищи в реальном времени</li>
          <li>Проверьте себя в викторине из ${QUIZ.length} вопросов</li>
        </ul>
        <div class="card" style="margin-top:16px">
          <div class="section-title">Учебный тренажёр</div>
          <p class="muted small">Модель анатомически реалистична, но не симулятор операций: свинья не чувствует боли и не реагирует на удаление слоёв. Все данные — справочные.</p>
        </div>`;
      return;
    }
    const P = PART_MAP[partId];
    const S = SYSTEMS[P.system];
    const hidden = this.app.partHidden.has(partId);
    this.infoContent.innerHTML = `
      <span class="info-badge" style="background:${S.color}26;color:${S.color};border:1px solid ${S.color}55">${S.name}</span>
      <div class="info-title">${P.name}</div>
      <div class="info-latin">${P.latin}</div>
      <div class="info-mass"><b>Масса / размер:</b> ${P.mass}</div>
      <div class="info-block"><h4>Функция</h4><p>${P.func}</p></div>
      <div class="info-block"><h4>Интересные факты</h4><ul class="info-facts">${P.facts.map(f => `<li>${f}</li>`).join('')}</ul></div>
      <div class="info-actions">
        <button class="btn btn-small" data-action="info-focus">🎯 Приблизить</button>
        <button class="btn btn-small" data-action="info-toggle">${hidden ? '👁 Показать' : '🚫 Убрать'}</button>
        <button class="btn btn-small" data-action="info-isolate">🔍 Изолировать</button>
        <button class="btn btn-small" data-action="info-clear-iso">↩ Сбросить</button>
      </div>`;
  }

  /** Called every ~150 ms from the main loop while digestion runs */
  refreshFeedLive() {
    if (this.tab === 'feed' && this.app.digestion.active) this.renderFeed();
  }
}
