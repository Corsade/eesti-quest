import './style.css';
import { loadState, levelForXp, exportSaveJson, importSaveJson } from './state.js';
import { renderVisualNovel } from './vn.js';
import { renderPractice } from './practice.js';
import { renderVocab } from './vocab.js';
import { renderMap } from './map.js';
import { renderSeasons } from './seasons.js';
import { renderTimeMachine } from './timemachine.js';
import { renderDialogs } from './dialogs.js';
import { renderGlobalStudy } from './global_study.js';
import { renderExams } from './exams.js';
import { renderListening } from './listening.js';
import { renderReading } from './reading.js';
import { renderRaids } from './raids.js';

const app = document.querySelector('#app');
let state = loadState();
let catalog = [];
let dialogsBank = [];
let vocabBank = [];
let grammarBank = [];
let grammarCodex = [];
let phrasebook = [];
let phraseTopics = [];
let examsBank = [];
let listeningBank = [];
let readingBank = [];
let activeLesson = null;
let activeView = 'hub'; // 'hub' | 'vn' | 'exercises' | 'boss' | 'vocab' | 'map' | 'seasons' | 'dialogs' | 'timemachine' | 'exams' | 'listening' | 'reading' | 'global'
let activeAct = 'all';
let cleanupView = null;

const ACTS = [
  { id: 'all', label: 'Все главы' },
  { id: 'act1', label: 'Акт I · Основы (1–10)' },
  { id: 'act2', label: 'Акт II · Город (11–20)' },
  { id: 'act3', label: 'Акт III · Жизнь (21–25)' },
  { id: 'act4', label: 'Акт IV · Сезоны (26–30)' },
  { id: 'act5', label: 'Акт V · Продвинутый (A2/B1)' },
  { id: 'act6', label: 'Акт VI · Мастерство (B1/B2)' },
  { id: 'act7', label: 'Акт VII · Бонус B1/B2 (11–20)' },
];

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function renderHeader() {
  const lvl = levelForXp(state.xp);
  const headerEl = app.querySelector('#topHud');
  if (!headerEl) return;
  const inLesson = ['vn', 'exercises', 'boss', 'vocab'].includes(activeView) && activeLesson;

  headerEl.innerHTML = `
    <button type="button" class="brand-btn" data-nav="hub">
      <span class="brand-flag"></span>
      <span class="brand-title">Eesti-Quest</span>
      <span class="brand-tag">ANIME RPG</span>
    </button>

    <nav class="mode-nav" aria-label="Навигация">
      ${inLesson ? `
        <button type="button" class="nav-pill" data-nav="hub">← Кампания</button>
        <button type="button" class="nav-pill ${activeView === 'vn' ? 'is-active' : ''}" data-nav="vn">Новелла</button>
        <button type="button" class="nav-pill ${activeView === 'exercises' ? 'is-active' : ''}" data-nav="exercises">Практика</button>
        <button type="button" class="nav-pill is-boss-pill ${activeView === 'boss' ? 'is-active' : ''}" data-nav="boss">Босс</button>
        <button type="button" class="nav-pill ${activeView === 'vocab' ? 'is-active' : ''}" data-nav="vocab">Словарь урока</button>
      ` : `
        <button type="button" class="nav-pill ${activeView === 'hub' ? 'is-active' : ''}" data-nav="hub">Кампания</button>
        <button type="button" class="nav-pill ${activeView === 'map' ? 'is-active' : ''}" data-nav="map">🗺 Карта</button>
        <button type="button" class="nav-pill ${activeView === 'seasons' ? 'is-active' : ''}" data-nav="seasons">🌿 Сезоны</button>
        <button type="button" class="nav-pill ${activeView === 'dialogs' ? 'is-active' : ''}" data-nav="dialogs">🎧 99 диалогов</button>
        <button type="button" class="nav-pill ${activeView === 'listening' ? 'is-active' : ''}" data-nav="listening">📻 Аудирование</button>
        <button type="button" class="nav-pill ${activeView === 'reading' ? 'is-active' : ''}" data-nav="reading">📖 Чтение B2</button>
        <button type="button" class="nav-pill is-boss-pill ${activeView === 'raids' ? 'is-active' : ''}" data-nav="raids">⚔️ Рейды</button>
        <button type="button" class="nav-pill ${activeView === 'exams' ? 'is-active' : ''}" data-nav="exams">🎓 Экзамены</button>
        <button type="button" class="nav-pill ${activeView === 'timemachine' ? 'is-active' : ''}" data-nav="timemachine">📼 90-е</button>
        <button type="button" class="nav-pill ${activeView === 'global' ? 'is-active' : ''}" data-nav="global">📚 Словарь &amp; SRS</button>
      `}
    </nav>

    <div class="hud-stats">
      <div class="xp-chip" title="Уровень и опыт">
        <span class="lvl-badge">LVL ${lvl.level}</span>
        <div class="xp-bar"><div class="xp-fill" style="width:${lvl.pct}%"></div></div>
        <strong>${state.xp} XP</strong>
      </div>
      ${(state.dailyRaid?.streak || 0) >= 1 ? `<span class="combo-badge" title="Серия ежедневных рейдов (Mementos)">🔥 ${state.dailyRaid.streak}д</span>` : ''}
      ${state.combo >= 2 ? `<span class="combo-badge">${state.combo}× COMBO</span>` : ''}
      <button type="button" class="btn-icon" data-act="export-save" title="Скачать сохранение">💾</button>
      <label class="btn-icon" title="Загрузить сохранение">
        📂<input type="file" accept="application/json" id="importSaveInput" hidden />
      </label>
    </div>
  `;

  headerEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.onclick = () => switchView(btn.dataset.nav);
  });
  const exp = headerEl.querySelector('[data-act="export-save"]');
  if (exp) {
    exp.onclick = () => {
      const blob = new Blob([exportSaveJson(state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'eesti-quest-save.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }
  const imp = headerEl.querySelector('#importSaveInput');
  if (imp) {
    imp.onchange = async () => {
      const file = imp.files?.[0];
      if (!file) return;
      try {
        state = importSaveJson(await file.text());
        renderHeader();
        renderCurrentView();
      } catch (err) {
        alert(err.message);
      }
    };
  }
}

async function openLesson(entry, initialView = 'vn') {
  const res = await fetch(entry.dataPath);
  if (!res.ok) throw new Error(`Не удалось загрузить ${entry.dataPath}`);
  activeLesson = await res.json();
  switchView(initialView);
}

function switchView(view) {
  if (cleanupView) {
    cleanupView();
    cleanupView = null;
  }
  activeView = view;
  renderHeader();
  renderCurrentView();
}

function renderHub(stage) {
  const cleared = Object.keys(state.bossesDone || {}).length;
  const filtered = activeAct === 'all' ? catalog : catalog.filter((c) => c.act === activeAct);

  stage.innerHTML = `
    <section class="hub-shell">
      <div class="hub-hero">
        <div class="hub-copy">
          <span class="badge">EESTI-QUEST ANIME RPG · ПОЛНАЯ КАМПАНИЯ (${cleared}/${catalog.length} ГЛАВ)</span>
          <h1>Учи эстонский от A1 до B2 в аниме-Таллине</h1>
          <p>${catalog.length} глав кампании (A1 → B2), 99 живых аудиодиалогов, ${listeningBank.length} радио- и аудиосюжетов B1/B2, ${readingBank.length} текстов B2 с кликабельным словарём, экзамены CEFR A2/B1/B2, кодекс грамматики (${grammarCodex.length} тем), разговорник (${phrasebook.length} фраз) и глобальный SRS-словарь на ${vocabBank.length} слов.</p>
          <div class="row-actions">
            <button type="button" class="btn-primary" data-quick="raids">⚔️ Рейды на боссов &amp; Mementos</button>
            <button type="button" class="btn-ghost" data-quick="exams">🎓 Экзамены A2/B1/B2</button>
            <button type="button" class="btn-ghost" data-quick="listening">📻 Аудирование B1/B2</button>
            <button type="button" class="btn-ghost" data-quick="reading">📖 Чтение B2</button>
            <button type="button" class="btn-ghost" data-quick="map">🗺 Карта падежей</button>
            <button type="button" class="btn-ghost" data-quick="seasons">🌿 Сезоны</button>
            <button type="button" class="btn-ghost" data-quick="dialogs">🎧 99 диалогов</button>
            <button type="button" class="btn-ghost" data-quick="global">📚 Словарь, Кодекс &amp; SRS</button>
          </div>
        </div>
        <img class="hub-mascot" src="/assets/sprites/mascot_happy.png" alt="Hõbekass" />
      </div>

      <div class="sub-tabs" role="tablist">
        ${ACTS.map((a) => `
          <button type="button" class="vn-tab ${activeAct === a.id ? 'is-active' : ''}" data-act-tab="${a.id}">${esc(a.label)}</button>
        `).join('')}
      </div>

      <div class="chapter-grid">
        ${filtered.map((item) => {
          const bossWon = !!state.bossesDone[item.id];
          const label = item.kind === 'review'
            ? 'ЭКЗАМЕН'
            : item.sourceBook === 'course-b2-bonus'
              ? `Акт VII · Глава ${item.lessonNumber}`
              : item.sourceBook === 'course-b2'
                ? `Акт VI · Глава ${item.lessonNumber}`
                : item.sourceBook === 'course-b1'
                  ? `Акт V · Глава ${item.lessonNumber}`
                  : `Урок ${item.lessonNumber}`;
          return `
            <article class="chapter-card ${item.kind === 'review' ? 'is-exam-card' : ''}">
              <div class="chapter-cover" style="background-image:url('${esc(item.cover)}')">
                <span class="chapter-num">${esc(label)}</span>
                ${bossWon ? '<span class="chapter-cleared">★ ПРОЙДЕН</span>' : ''}
              </div>
              <div class="chapter-body">
                <div class="chapter-loc">${esc(item.location)}</div>
                <h2 lang="et">${esc(item.title)}</h2>
                <p>${esc(item.subtitle)}</p>
                <div class="row-actions">
                  <button type="button" class="btn-primary" data-open="${esc(item.id)}" data-mode="vn">Начать →</button>
                  <button type="button" class="btn-ghost" data-open="${esc(item.id)}" data-mode="exercises">Практика</button>
                  <button type="button" class="btn-ghost" data-open="${esc(item.id)}" data-mode="vocab">Слова</button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-act-tab]').forEach((b) => {
    b.onclick = () => { activeAct = b.dataset.actTab; renderHub(stage); };
  });
  stage.querySelectorAll('[data-quick]').forEach((b) => {
    b.onclick = () => switchView(b.dataset.quick);
  });
  stage.querySelectorAll('[data-open]').forEach((btn) => {
    btn.onclick = () => {
      const entry = catalog.find((c) => c.id === btn.dataset.open);
      if (entry) openLesson(entry, btn.dataset.mode);
    };
  });
}

function renderCurrentView() {
  const stage = app.querySelector('#stage');
  if (!stage) return;
  if (activeView === 'map') {
    cleanupView = renderMap(stage, { state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'seasons') {
    cleanupView = renderSeasons(stage, { catalog, state, onOpenLesson: openLesson, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'timemachine') {
    cleanupView = renderTimeMachine(stage, { state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'dialogs') {
    cleanupView = renderDialogs(stage, { dialogs: dialogsBank, state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'raids') {
    cleanupView = renderRaids(stage, { catalog, vocabBank, grammarBank, examsBank, listeningBank, state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'exams') {
    cleanupView = renderExams(stage, { examsBank, state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'listening') {
    cleanupView = renderListening(stage, { listeningBank, state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'reading') {
    cleanupView = renderReading(stage, { readingBank, state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'global') {
    cleanupView = renderGlobalStudy(stage, { vocabBank, grammarBank, grammarCodex, phrasebook, phraseTopics, state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'hub' || !activeLesson) {
    renderHub(stage);
    return;
  }
  if (activeView === 'vn') {
    cleanupView = renderVisualNovel(stage, {
      lesson: activeLesson,
      state,
      onHeaderUpdate: renderHeader,
      onGoPractice: () => switchView('exercises'),
    });
  } else if (activeView === 'exercises' || activeView === 'boss') {
    cleanupView = renderPractice(stage, {
      lesson: activeLesson,
      state,
      mode: activeView,
      onHeaderUpdate: renderHeader,
      onGoBoss: () => switchView('boss'),
      onGoVocab: () => switchView('vocab'),
    });
  } else if (activeView === 'vocab') {
    cleanupView = renderVocab(stage, {
      lesson: activeLesson,
      state,
      onHeaderUpdate: renderHeader,
    });
  }
}

async function boot() {
  app.innerHTML = `
    <header class="top-hud" id="topHud"></header>
    <main class="stage" id="stage"><div class="panel">Загрузка кампании Eesti-Quest...</div></main>
  `;
  const [idxRes, dlgRes, vocRes, gramRes, codexRes, pbRes, examRes, lstRes, rdRes] = await Promise.all([
    fetch('/data/lessons/index.json'),
    fetch('/data/dialogs.json').catch(() => null),
    fetch('/data/global_vocab.json').catch(() => null),
    fetch('/data/global_grammar.json').catch(() => null),
    fetch('/data/grammar_codex.json').catch(() => null),
    fetch('/data/phrasebook.json').catch(() => null),
    fetch('/data/exams.json').catch(() => null),
    fetch('/data/listening.json').catch(() => null),
    fetch('/data/reading_b2.json').catch(() => null),
  ]);
  const idxData = await idxRes.json();
  catalog = idxData.lessons || [];
  if (dlgRes?.ok) dialogsBank = (await dlgRes.json()).dialogs || [];
  if (vocRes?.ok) vocabBank = (await vocRes.json()).vocab || [];
  if (gramRes?.ok) grammarBank = (await gramRes.json()).grammar || [];
  if (codexRes?.ok) {
    const cj = await codexRes.json();
    grammarCodex = cj.grammar || cj.topics || [];
  }
  if (pbRes?.ok) {
    const pbJson = await pbRes.json();
    phrasebook = pbJson.phrases || [];
    phraseTopics = pbJson.topics || [];
  }
  if (examRes?.ok) examsBank = (await examRes.json()).exams || [];
  if (lstRes?.ok) listeningBank = (await lstRes.json()).tracks || [];
  if (rdRes?.ok) readingBank = (await rdRes.json()).texts || [];
  renderHeader();
  renderCurrentView();
}

boot();
