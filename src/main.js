import './style.css';
import {
  loadState,
  saveState,
  resetState,
  levelForXp,
  exportSaveJson,
  importSaveJson,
  getActUnlockStatus,
  getChapterUnlockStatus,
  drainToastNotifications,
  getActiveTitleLabel,
} from './state.js';
import { playSfx } from './audio.js';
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
import {
  applyTheme,
  renderMascotWidgetHtml,
  bindMascotWidget,
  renderBountiesBannerHtml,
  bindBountiesBanner,
  renderProfileAndShop,
} from './retention.js';
import { renderBlitzAndNemeses } from './blitz.js';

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
let lastKnownLevel = levelForXp(state.xp).level;
let lastUnlockedIds = new Set();
let settingsOpen = false;
let resetConfirmStep = false;
let openingLesson = false;

function downloadBackupJson() {
  const blob = new Blob([exportSaveJson(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `eesti-quest-save-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showPersonaToast(badge, title, sub = '') {
  const host = document.querySelector('#toastHost');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'persona-toast';
  el.innerHTML = `
    <span class="persona-toast-badge">${esc(badge)}</span>
    <strong>${esc(title)}</strong>
    ${sub ? `<small>${esc(sub)}</small>` : ''}
  `;
  host.appendChild(el);
  setTimeout(() => el.classList.add('is-out'), 2900);
  setTimeout(() => el.remove(), 3400);
}

function computeUnlockedSet() {
  const s = new Set();
  for (const c of catalog) {
    if (getChapterUnlockStatus(state, c, catalog).unlocked) s.add(c.id);
  }
  return s;
}

function checkProgressionNotifications() {
  const queued = drainToastNotifications();
  for (const t of queued) {
    showPersonaToast(t.badge, t.title, t.sub);
  }
  const curLvl = levelForXp(state.xp).level;
  if (curLvl > lastKnownLevel) {
    playSfx('allout');
    showPersonaToast('⚡ LEVEL UP!', `Уровень ${curLvl} достигнут!`, `${state.xp} XP · Проверь новые главы и рейды`);
  }
  lastKnownLevel = curLvl;

  if (catalog.length && !state.freeMode) {
    const nowUnlocked = computeUnlockedSet();
    if (lastUnlockedIds.size > 0) {
      for (const c of catalog) {
        if (nowUnlocked.has(c.id) && !lastUnlockedIds.has(c.id)) {
          playSfx('ok');
          showPersonaToast('🔓 NEW CHAPTER UNLOCKED', c.title, c.subtitle || 'Новая глава открыта в кампании');
          break;
        }
      }
    }
    lastUnlockedIds = nowUnlocked;
  }
}

/** Re-render the current view after a state swap (import / sandbox toggle / reset), cleaning up the old one first. */
function rerenderAfterStateChange({ toHub = false } = {}) {
  if (cleanupView) { cleanupView(); cleanupView = null; }
  if (toHub || (activeLesson && !getChapterUnlockStatus(state, catalog.find((c) => c.id === activeLesson.id) || { id: activeLesson.id }, catalog).unlocked)) {
    activeLesson = null;
    activeView = 'hub';
  }
  renderHeader();
  renderCurrentView();
}

function applyImportedState(next) {
  state = next;
  applyTheme(state);
  lastKnownLevel = levelForXp(state.xp).level;
  lastUnlockedIds = computeUnlockedSet();
  rerenderAfterStateChange({ toHub: true });
  showPersonaToast('📂 СОХРАНЕНИЕ ЗАГРУЖЕНО', `LVL ${lastKnownLevel} · ${state.xp} XP`);
}

function renderSettingsModal() {
  const host = document.querySelector('#modalHost');
  if (!host) return;
  if (!settingsOpen) {
    host.innerHTML = '';
    return;
  }
  const lvl = levelForXp(state.xp);
  host.innerHTML = `
    <div class="modal-backdrop" data-act="close-modal">
      <div class="panel modal-card" role="dialog" aria-modal="true" aria-label="Настройки">
        <div class="modal-head">
          <div>
            <span class="badge">НАСТРОЙКИ И ПРОГРЕСС</span>
            <h2 style="margin:6px 0 0">Управление кампанией</h2>
          </div>
          <button type="button" class="btn-icon" data-act="close-modal" title="Закрыть">✕</button>
        </div>

        <div class="settings-section">
          <label class="toggle-row">
            <input type="checkbox" id="freeModeToggle" ${state.freeMode ? 'checked' : ''} />
            <div>
              <strong>Свободный режим (открыть все главы)</strong>
              <div class="muted" style="font-size:0.84rem">Режим песочницы: снимает замки со всех глав, актов и рейд-боссов. По умолчанию выключен.</div>
            </div>
          </label>
        </div>

        <div class="settings-section">
          <div class="muted" style="font-size:0.85rem;margin-bottom:8px">
            Текущий прогресс: <strong>LVL ${lvl.level}</strong> (${state.xp} XP) · Глав пройдено: <strong>${Object.keys(state.bossesDone || {}).length}/${catalog.length}</strong> · Рейдов: <strong>${Object.keys(state.raidsDone || {}).length}</strong> · Стрик дейликов: <strong>${state.dailyRaid?.streak || 0}</strong>
          </div>
          <div class="row-actions">
            <button type="button" class="btn-ghost" data-act="modal-export">💾 Скачать бэкап JSON</button>
            <label class="btn-ghost" style="cursor:pointer">
              📂 Импорт JSON<input type="file" accept="application/json" id="modalImportInput" hidden />
            </label>
          </div>
        </div>

        <div class="settings-section is-danger">
          ${!resetConfirmStep ? `
            <strong>Сброс прогресса (New Game)</strong>
            <p class="muted" style="margin:4px 0 10px;font-size:0.84rem">Начать игру полностью с нуля: LVL 1, 0 XP, открыта только Глава 1.</p>
            <button type="button" class="btn-danger" data-act="ask-reset">🔄 Сбросить прогресс</button>
          ` : `
            <strong style="color:#fda4af">⚠️ Точно сбросить весь прогресс?</strong>
            <p class="muted" style="margin:6px 0 10px;font-size:0.84rem">
              Будут полностью очищены уровень (→ 1), XP (→ 0), пройденные главы, открытые акты, ранги Social Links, стрик дейликов, статистика рейдов и история SRS.
            </p>
            <div class="row-actions">
              <button type="button" class="btn-ghost" data-act="modal-export">💾 Сначала скачать бэкап JSON</button>
              <button type="button" class="btn-danger" data-act="confirm-reset">Да, сбросить всё</button>
              <button type="button" class="btn-ghost" data-act="cancel-reset">Отмена</button>
            </div>
          `}
        </div>
      </div>
    </div>
  `;

  host.querySelectorAll('[data-act="close-modal"]').forEach((el) => {
    el.onclick = (e) => {
      if (e.target !== el && el.classList.contains('modal-backdrop')) return;
      settingsOpen = false;
      resetConfirmStep = false;
      renderSettingsModal();
    };
  });
  const toggle = host.querySelector('#freeModeToggle');
  if (toggle) {
    toggle.onchange = () => {
      state.freeMode = toggle.checked;
      saveState(state);
      if (!state.freeMode) lastUnlockedIds = computeUnlockedSet();
      rerenderAfterStateChange();
    };
  }
  host.querySelectorAll('[data-act="modal-export"]').forEach((b) => {
    b.onclick = downloadBackupJson;
  });
  const imp = host.querySelector('#modalImportInput');
  if (imp) {
    imp.onchange = async () => {
      const file = imp.files?.[0];
      if (!file) return;
      try {
        const next = importSaveJson(await file.text());
        settingsOpen = false;
        resetConfirmStep = false;
        renderSettingsModal();
        applyImportedState(next);
      } catch (err) {
        showPersonaToast('⚠️ ОШИБКА ИМПОРТА', err instanceof SyntaxError ? 'Файл повреждён или это не JSON.' : err.message);
      } finally {
        imp.value = '';
      }
    };
  }
  const askReset = host.querySelector('[data-act="ask-reset"]');
  if (askReset) askReset.onclick = () => { resetConfirmStep = true; renderSettingsModal(); };
  const cancelReset = host.querySelector('[data-act="cancel-reset"]');
  if (cancelReset) cancelReset.onclick = () => { resetConfirmStep = false; renderSettingsModal(); };
  const confirmReset = host.querySelector('[data-act="confirm-reset"]');
  if (confirmReset) {
    confirmReset.onclick = () => {
      if (cleanupView) { cleanupView(); cleanupView = null; }
      state = resetState();
      applyTheme(state);
      activeLesson = null;
      activeAct = 'all';
      activeView = 'hub';
      lastKnownLevel = 1;
      lastUnlockedIds = computeUnlockedSet();
      settingsOpen = false;
      resetConfirmStep = false;
      renderSettingsModal();
      rerenderAfterStateChange({ toHub: true });
      showPersonaToast('🔄 NEW GAME', 'Прогресс сброшен', 'Открыта только Глава 1 · Удачи!');
    };
  }
}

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
  checkProgressionNotifications();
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
        <button type="button" class="nav-pill ${activeView === 'blitz' ? 'is-active' : ''}" data-nav="blitz">⚡ Блиц${(state.nemeses || []).length ? ` (${state.nemeses.length})` : ''}</button>
        <button type="button" class="nav-pill ${activeView === 'profile' || activeView === 'shop' ? 'is-active' : ''}" data-nav="profile">👤 Профиль &amp; Магазин</button>
        <button type="button" class="nav-pill ${activeView === 'exams' ? 'is-active' : ''}" data-nav="exams">🎓 Экзамены</button>
        <button type="button" class="nav-pill ${activeView === 'timemachine' ? 'is-active' : ''}" data-nav="timemachine">📼 90-е</button>
        <button type="button" class="nav-pill ${activeView === 'global' ? 'is-active' : ''}" data-nav="global">📚 Словарь &amp; SRS</button>
      `}
    </nav>

    <div class="hud-stats">
      <div class="xp-chip" title="Уровень, титул и опыт">
        <span class="lvl-badge">LVL ${lvl.level}</span>
        <span class="title-chip">${esc(getActiveTitleLabel(state))}</span>
        <div class="xp-bar"><div class="xp-fill" style="width:${lvl.pct}%"></div></div>
        <strong>${state.xp} XP</strong>
      </div>
      <button type="button" class="eek-chip" data-nav="shop" title="Эстонские кроны (открыть магазин)">🪙 <strong>${state.eek || 0}</strong></button>
      ${(state.mascot?.buffCharges || 0) > 0 ? `<span class="buff-badge" title="Активный бафф Hõbekass">${esc(state.mascot.buffName || '🐟 +15% XP')} (${state.mascot.buffCharges})</span>` : ''}
      ${state.comboShieldActive ? `<span class="combo-badge" title="Страховка комбо активна">🛡</span>` : ''}
      ${(state.dailyRaid?.streak || 0) >= 1 ? `<span class="combo-badge" title="Серия ежедневных рейдов (Mementos)">🔥 ${state.dailyRaid.streak}д</span>` : ''}
      ${state.combo >= 2 ? `<span class="combo-badge">${state.combo}× COMBO</span>` : ''}
      <button type="button" class="btn-icon" data-act="export-save" title="Скачать сохранение">💾</button>
      <label class="btn-icon" title="Загрузить сохранение">
        📂<input type="file" accept="application/json" id="importSaveInput" hidden />
      </label>
      <button type="button" class="btn-icon" data-act="open-settings" title="Настройки, песочница и сброс">⚙️</button>
    </div>
  `;

  headerEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.onclick = () => switchView(btn.dataset.nav);
  });
  const navEl = headerEl.querySelector('.mode-nav');
  const activePill = navEl?.querySelector('.nav-pill.is-active');
  if (navEl && activePill && navEl.scrollWidth > navEl.clientWidth) {
    navEl.scrollLeft = Math.max(0, activePill.offsetLeft - navEl.clientWidth / 2 + activePill.clientWidth / 2);
  }
  const exp = headerEl.querySelector('[data-act="export-save"]');
  if (exp) exp.onclick = downloadBackupJson;
  const cfg = headerEl.querySelector('[data-act="open-settings"]');
  if (cfg) cfg.onclick = () => { settingsOpen = true; resetConfirmStep = false; renderSettingsModal(); };
  const imp = headerEl.querySelector('#importSaveInput');
  if (imp) {
    imp.onchange = async () => {
      const file = imp.files?.[0];
      if (!file) return;
      try {
        applyImportedState(importSaveJson(await file.text()));
      } catch (err) {
        showPersonaToast('⚠️ ОШИБКА ИМПОРТА', err instanceof SyntaxError ? 'Файл повреждён или это не JSON.' : err.message);
      } finally {
        imp.value = '';
      }
    };
  }
}

async function openLesson(entry, initialView = 'vn') {
  const lock = getChapterUnlockStatus(state, entry, catalog);
  if (!lock.unlocked) {
    showPersonaToast('🔒 ГЛАВА ЗАКРЫТА', entry.title, lock.reason);
    return;
  }
  if (openingLesson) return; // ignore double clicks while the chapter is loading
  openingLesson = true;
  try {
    const res = await fetch(entry.dataPath);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    activeLesson = await res.json();
    switchView(initialView);
  } catch (err) {
    showPersonaToast('⚠️ ОШИБКА ЗАГРУЗКИ', entry.title, `Не удалось открыть главу (${err.message}). Проверь соединение.`);
  } finally {
    openingLesson = false;
  }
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
            <button type="button" class="btn-primary" data-quick="raids">⚔️ Рейды &amp; Mementos</button>
            <button type="button" class="btn-primary" data-quick="blitz">⚡ Блиц 60с &amp; Тени</button>
            <button type="button" class="btn-ghost" data-quick="profile">👤 Статы &amp; Магазин</button>
            <button type="button" class="btn-ghost" data-quick="exams">🎓 Экзамены A2/B1/B2</button>
            <button type="button" class="btn-ghost" data-quick="listening">📻 Аудирование B1/B2</button>
            <button type="button" class="btn-ghost" data-quick="reading">📖 Чтение B2</button>
            <button type="button" class="btn-ghost" data-quick="map">🗺 Карта падежей</button>
            <button type="button" class="btn-ghost" data-quick="seasons">🌿 Сезоны</button>
            <button type="button" class="btn-ghost" data-quick="dialogs">🎧 99 диалогов</button>
            <button type="button" class="btn-ghost" data-quick="global">📚 Словарь, Кодекс &amp; SRS</button>
          </div>
        </div>
        ${renderMascotWidgetHtml(state)}
      </div>

      ${renderBountiesBannerHtml(state)}

      <div class="sub-tabs" role="tablist">
        ${ACTS.map((a) => {
          const aLock = getActUnlockStatus(state, a.id, catalog);
          return `
            <button type="button" class="vn-tab ${activeAct === a.id ? 'is-active' : ''} ${aLock.unlocked ? '' : 'is-locked-tab'}" data-act-tab="${a.id}">${aLock.unlocked ? '' : '🔒 '}${esc(a.label)}</button>
          `;
        }).join('')}
      </div>

      ${activeAct !== 'all' && !getActUnlockStatus(state, activeAct, catalog).unlocked ? (() => {
        const aLock = getActUnlockStatus(state, activeAct, catalog);
        return `
          <div class="panel act-lock-banner">
            <div>
              <span class="badge badge-danger">🔒 АКТ ЗАКРЫТ</span>
              <p style="margin:8px 0 6px"><strong>${esc(aLock.reason)}</strong></p>
              ${aLock.neededXp > 0 ? `<div class="hp-track" style="max-width:360px"><div class="hp-fill is-sp" style="width:${aLock.xpPct}%"></div></div><div class="muted" style="font-size:0.82rem;margin-top:4px">Опыт: ${state.xp} / ${aLock.neededXp} XP (нужен LVL ${aLock.minLevel})</div>` : ''}
              <div class="muted" style="font-size:0.84rem;margin-top:6px">💡 Быстрее всего добрать XP: Ежедневный рейд (Mementos), SRS-словарь или повтор босса.</div>
            </div>
            <div class="row-actions">
              <button type="button" class="btn-primary" data-quick="raids">⚔️ Дейлик Mementos</button>
              <button type="button" class="btn-ghost" data-quick="global">📚 SRS-словарь</button>
              <button type="button" class="btn-ghost" data-act="open-settings-inline">⚙️ Песочница</button>
            </div>
          </div>
        `;
      })() : ''}

      <div class="chapter-grid">
        ${filtered.map((item) => {
          const bossWon = !!state.bossesDone[item.id];
          const lock = getChapterUnlockStatus(state, item, catalog);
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
            <article class="chapter-card ${item.kind === 'review' ? 'is-exam-card' : ''} ${lock.unlocked ? '' : 'is-locked'}">
              <div class="chapter-cover" style="background-image:url('${esc(item.cover)}')">
                <span class="chapter-num">${lock.unlocked ? '' : '🔒 '}${esc(label)}</span>
                ${bossWon ? '<span class="chapter-cleared">★ ПРОЙДЕН</span>' : (!lock.unlocked ? '<span class="chapter-locked-badge">🔒 ЗАКРЫТО</span>' : '')}
              </div>
              <div class="chapter-body">
                <div class="chapter-loc">${esc(item.location)}</div>
                <h2 lang="et">${esc(item.title)}</h2>
                <p>${esc(item.subtitle)}</p>
                ${lock.unlocked ? `
                  <div class="row-actions">
                    <button type="button" class="btn-primary" data-open="${esc(item.id)}" data-mode="vn">Начать →</button>
                    <button type="button" class="btn-ghost" data-open="${esc(item.id)}" data-mode="exercises">Практика</button>
                    <button type="button" class="btn-ghost" data-open="${esc(item.id)}" data-mode="vocab">Слова</button>
                  </div>
                ` : `
                  <div class="lock-box">
                    <div class="lock-reason">🔒 ${esc(lock.reason)}</div>
                    ${lock.neededXp > 0 ? `
                      <div class="hp-track" style="margin:6px 0"><div class="hp-fill is-sp" style="width:${lock.xpPct}%"></div></div>
                      <div class="muted" style="font-size:0.78rem">Опыт: ${state.xp}/${lock.neededXp} XP (LVL ${lock.minLevel})</div>
                    ` : ''}
                    <div class="lock-tip">💡 XP быстрее: <button type="button" class="btn-link" data-quick="raids">Дейлик</button> · <button type="button" class="btn-link" data-quick="global">SRS</button></div>
                  </div>
                `}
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
  const openCfg = stage.querySelector('[data-act="open-settings-inline"]');
  if (openCfg) openCfg.onclick = () => { settingsOpen = true; resetConfirmStep = false; renderSettingsModal(); };
  stage.querySelectorAll('[data-open]').forEach((btn) => {
    btn.onclick = () => {
      const entry = catalog.find((c) => c.id === btn.dataset.open);
      if (entry) openLesson(entry, btn.dataset.mode);
    };
  });
  bindMascotWidget(stage, state, () => { renderHeader(); renderHub(stage); });
  bindBountiesBanner(stage, state, () => { renderHeader(); renderHub(stage); });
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
  if (activeView === 'blitz') {
    cleanupView = renderBlitzAndNemeses(stage, { vocabBank, state, onHeaderUpdate: renderHeader });
    return;
  }
  if (activeView === 'profile' || activeView === 'shop') {
    cleanupView = renderProfileAndShop(stage, { state, onHeaderUpdate: renderHeader, initialTab: activeView === 'shop' ? 'shop' : 'stats' });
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
  applyTheme(state);
  app.innerHTML = `
    <header class="top-hud" id="topHud"></header>
    <main class="stage" id="stage"><div class="panel">Загрузка кампании Eesti-Quest...</div></main>
    <div class="toast-host" id="toastHost" aria-live="polite"></div>
    <div id="modalHost"></div>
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
  lastKnownLevel = levelForXp(state.xp).level;
  lastUnlockedIds = computeUnlockedSet();
  renderHeader();
  renderCurrentView();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && settingsOpen) {
    settingsOpen = false;
    resetConfirmStep = false;
    renderSettingsModal();
  }
});

boot().catch((err) => {
  const stage = document.querySelector('#stage');
  if (stage) stage.innerHTML = `<section class="panel"><h2>Не удалось загрузить кампанию</h2><p class="muted">${esc(err.message)}</p></section>`;
});
