import {
  awardXp,
  awardEek,
  addStatPoints,
  getStatRank,
  recordBountyProgress,
  recordMistake,
  banishNemesis,
  checkAchievements,
  normalizeEstonian,
  saveState,
} from './state.js';
import { playSfx } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildBlitzQuestions(vocabBank, state, mode = 'words', count = 40) {
  const srsIds = new Set(Object.keys(state?.srs || {}));
  if (mode === 'cases') {
    const nouns = vocabBank
      .map((v) => {
        const parts = String(v.forms || '').split('·').map((p) => p.trim()).filter(Boolean);
        return parts.length === 3 && new Set(parts).size >= 2 ? { ...v, triad: parts } : null;
      })
      .filter(Boolean);
    const prioritized = [
      ...shuffle(nouns.filter((n) => srsIds.has(n.id))),
      ...shuffle(nouns.filter((n) => !srsIds.has(n.id))),
    ];
    const allForms = [...new Set(nouns.flatMap((n) => n.triad))];
    const out = [];
    for (const item of prioritized.slice(0, count)) {
      const [nim, om, os] = item.triad;
      const askOs = out.length % 2 === 1;
      const target = askOs ? os : om;
      const label = askOs ? 'Osastav (кого? что?)' : 'Omastav (кого? чего?)';
      const distractors = shuffle(
        [...new Set([nim, askOs ? om : os, ...shuffle(allForms).slice(0, 12)])]
          .filter((f) => normalizeEstonian(f) !== normalizeEstonian(target))
      ).slice(0, 3);
      if (distractors.length < 3) continue;
      out.push({
        id: `case-${item.id}-${askOs ? 'os' : 'om'}`,
        prompt: `${item.et} (${item.ru}) → ${label}`,
        answer: target,
        options: shuffle([target, ...distractors]),
        topic: 'падежи',
      });
    }
    return out;
  }

  const words = vocabBank.filter((v) => v.et && v.ru);
  const prioritized = [
    ...shuffle(words.filter((w) => srsIds.has(w.id))),
    ...shuffle(words.filter((w) => !srsIds.has(w.id))),
  ];
  const allRu = [...new Set(words.map((w) => w.ru))];
  const out = [];
  for (const w of prioritized.slice(0, count)) {
    const distractors = shuffle(allRu.filter((r) => r !== w.ru)).slice(0, 3);
    if (distractors.length < 3) continue;
    out.push({
      id: `word-${w.id}`,
      prompt: w.et,
      sub: w.forms && w.forms !== w.et ? w.forms : '',
      answer: w.ru,
      options: shuffle([w.ru, ...distractors]),
      topic: 'лексика',
    });
  }
  return out;
}

export function renderBlitzAndNemeses(root, { vocabBank, state, onHeaderUpdate }) {
  let tab = 'blitz'; // 'blitz' | 'nemeses'
  let mode = 'words'; // 'words' | 'cases'
  let timerId = null;
  let run = null; // active blitz run
  let duel = null; // active nemesis duel

  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function speedDuration() {
    const rank = getStatRank(state.stats?.speed || 0).rank;
    return 60 + (rank - 1) * 3;
  }

  function startBlitz(selectedMode) {
    stopTimer();
    mode = selectedMode;
    const totalSec = speedDuration();
    const questions = buildBlitzQuestions(vocabBank, state, mode, 50);
    run = {
      status: 'playing',
      mode,
      totalSec,
      leftSec: totalSec,
      questions,
      qIdx: 0,
      score: 0,
      correct: 0,
      wrong: 0,
      streak: 0,
      bestMult: 1,
      lastFlash: '',
      reward: null,
    };
    timerId = setInterval(() => {
      if (!run || run.status !== 'playing') { stopTimer(); return; }
      run.leftSec -= 1;
      if (run.leftSec <= 0) {
        run.leftSec = 0;
        finishBlitz();
        return;
      }
      const tEl = root.querySelector('[data-blitz-timer]');
      const barEl = root.querySelector('[data-blitz-bar]');
      if (tEl) tEl.textContent = `${run.leftSec}с`;
      if (barEl) barEl.style.width = `${Math.round((run.leftSec / run.totalSec) * 100)}%`;
    }, 1000);
    draw();
  }

  function finishBlitz() {
    stopTimer();
    if (!run || run.status === 'done') return;
    run.status = 'done';
    state.blitz ||= { bestWords: 0, bestCases: 0, played: 0, totalCorrect: 0 };
    state.blitz.played += 1;
    state.blitz.totalCorrect += run.correct;
    const bestKey = run.mode === 'cases' ? 'bestCases' : 'bestWords';
    const prevBest = state.blitz[bestKey] || 0;
    const isRecord = run.score > prevBest;
    if (isRecord) state.blitz[bestKey] = run.score;

    const xpBase = Math.min(80, Math.max(10, Math.round(run.score / 8)));
    const eekBase = Math.min(60, Math.max(8, Math.round(run.score / 10)));
    const gainedXp = run.correct > 0 ? awardXp(state, xpBase, true, { noEek: true, skipAchievements: true }) : 0;
    const gainedEek = run.correct > 0 ? awardEek(state, eekBase) : 0;
    const speedPts = Math.max(2, Math.min(25, run.correct * 2));
    addStatPoints(state, 'speed', speedPts);
    if (run.mode === 'cases' && run.correct > 0) addStatPoints(state, 'grammar', Math.min(12, run.correct));
    if (run.mode === 'words' && run.correct > 0) addStatPoints(state, 'vocab', Math.min(12, run.correct));
    recordBountyProgress(state, 'blitz', 1);
    checkAchievements(state);
    saveState(state);
    run.reward = { gainedXp, gainedEek, speedPts, isRecord, best: state.blitz[bestKey] };
    playSfx(run.correct > 0 ? 'allout' : 'bad');
    onHeaderUpdate();
    draw();
  }

  function answerBlitz(choice) {
    if (!run || run.status !== 'playing') return;
    const q = run.questions[run.qIdx];
    const ok = normalizeEstonian(choice) === normalizeEstonian(q.answer);
    if (ok) {
      run.correct += 1;
      run.streak += 1;
      const mult = run.streak >= 8 ? 3 : run.streak >= 5 ? 2 : run.streak >= 3 ? 1.5 : 1;
      run.bestMult = Math.max(run.bestMult, mult);
      const pts = Math.round(20 * mult);
      run.score += pts;
      run.lastFlash = `ok:+${pts} (${mult}×)`;
      playSfx('ok');
    } else {
      run.wrong += 1;
      run.streak = 0;
      run.lastFlash = `bad:${q.answer}`;
      recordMistake(state, q);
      playSfx('bad');
    }
    run.qIdx += 1;
    if (run.qIdx >= run.questions.length) {
      run.questions = shuffle(run.questions);
      run.qIdx = 0;
    }
    draw();
  }

  function startNemesisDuel(nem) {
    let opts = Array.isArray(nem.options) && nem.options.length >= 2 ? [...nem.options] : null;
    if (!opts) {
      const pool = shuffle(vocabBank.map((v) => v.et).filter((w) => w && normalizeEstonian(w) !== normalizeEstonian(nem.answer))).slice(0, 3);
      if (pool.length >= 3) opts = shuffle([nem.answer, ...pool]);
    }
    duel = { nem, options: opts ? shuffle(opts) : null, typed: '', feedback: null, banished: null };
    draw();
  }

  function submitNemesisAnswer(val) {
    if (!duel || duel.banished) return;
    const ok = normalizeEstonian(val) === normalizeEstonian(duel.nem.answer);
    if (ok) {
      duel.banished = banishNemesis(state, duel.nem.id);
      playSfx('allout');
      onHeaderUpdate();
    } else {
      duel.feedback = `Тень увернулась! Попробуй без подсказок ещё раз.`;
      playSfx('bad');
    }
    draw();
  }

  function draw() {
    const nemCount = (state.nemeses || []).length;
    const dur = speedDuration();
    let body = '';

    if (tab === 'blitz') {
      if (!run) {
        body = `
          <div class="panel blitz-lobby">
            <span class="badge">⚡ АРКАДНЫЙ РЕЖИМ · ${dur} СЕКУНД</span>
            <h2 style="margin:8px 0 6px">Блиц: проверь реакцию!</h2>
            <p class="muted" style="margin:0 0 14px">Серия быстрых ответов разгоняет множитель до <strong>3×</strong>. Прокачивает стат <strong>⚡ Скорость</strong>, приносит XP и кроны EEK.</p>
            <div class="blitz-mode-grid">
              <div class="panel blitz-mode-card">
                <strong>📚 Перевод слов</strong>
                <p class="muted" style="font-size:0.84rem;margin:6px 0 10px">Слова из твоего SRS и общего словаря. Рекорд: <strong>${state.blitz?.bestWords || 0}</strong></p>
                <button type="button" class="btn-primary" data-start-blitz="words">⚡ Старт: Слова (${dur}с)</button>
              </div>
              <div class="panel blitz-mode-card">
                <strong>📐 Падежи (3 формы)</strong>
                <p class="muted" style="font-size:0.84rem;margin:6px 0 10px">Nimetav → Omastav / Osastav на скорость. Рекорд: <strong>${state.blitz?.bestCases || 0}</strong></p>
                <button type="button" class="btn-primary" data-start-blitz="cases">⚡ Старт: Падежи (${dur}с)</button>
              </div>
            </div>
          </div>
        `;
      } else if (run.status === 'playing') {
        const q = run.questions[run.qIdx];
        const mult = run.streak >= 8 ? 3 : run.streak >= 5 ? 2 : run.streak >= 3 ? 1.5 : 1;
        const pct = Math.round((run.leftSec / run.totalSec) * 100);
        body = `
          <div class="panel blitz-arena">
            <div class="blitz-hud">
              <span class="badge">⏱ <strong data-blitz-timer>${run.leftSec}с</strong></span>
              <span class="badge" style="background:rgba(245,158,11,0.2);color:#fde68a">Счёт: <strong>${run.score}</strong></span>
              <span class="badge">Серия: ${run.streak} (${mult}×)</span>
              <button type="button" class="btn-ghost" style="padding:4px 10px;font-size:0.8rem" data-act="finish-blitz">Стоп</button>
            </div>
            <div class="hp-track" style="margin:10px 0 14px"><div class="hp-fill is-player" data-blitz-bar style="width:${pct}%"></div></div>
            <div class="blitz-prompt-box">
              <h2 lang="et" style="margin:0">${esc(q.prompt)}</h2>
              ${q.sub ? `<div class="muted" style="font-size:0.84rem;margin-top:4px">${esc(q.sub)}</div>` : ''}
            </div>
            <div class="blitz-choices">
              ${q.options.map((o, i) => `<button type="button" class="choice-btn blitz-opt" data-blitz-opt="${i}">${esc(o)}</button>`).join('')}
            </div>
            ${run.lastFlash ? `<div class="muted" style="margin-top:10px;font-size:0.84rem;text-align:center">${run.lastFlash.startsWith('ok:') ? `✓ ${esc(run.lastFlash.slice(3))}` : `✕ Верно было: ${esc(run.lastFlash.slice(4))}`}</div>` : ''}
          </div>
        `;
      } else {
        const r = run.reward || {};
        body = `
          <div class="panel blitz-summary">
            <span class="badge">${r.isRecord ? '👑 НОВЫЙ РЕКОРД!' : '⚡ БЛИЦ ЗАВЕРШЁН'}</span>
            <h2 style="margin:8px 0 6px">Итоговый счёт: ${run.score}</h2>
            <p>Верно: <strong>${run.correct}</strong> · Ошибок: <strong>${run.wrong}</strong> · Макс. множитель: <strong>${run.bestMult}×</strong> · Личный рекорд: <strong>${r.best || run.score}</strong></p>
            <p>Награда: <strong>+${r.gainedXp || 0} XP</strong> · <strong>+${r.gainedEek || 0} EEK</strong> · <strong>+${r.speedPts || 0} ⚡ Скорость</strong></p>
            <div class="row-actions">
              <button type="button" class="btn-primary" data-start-blitz="${esc(run.mode)}">🔁 Ещё раз</button>
              <button type="button" class="btn-ghost" data-act="blitz-lobby">← Выбор режима</button>
            </div>
          </div>
        `;
      }
    } else if (duel) {
      if (duel.banished) {
        body = `
          <div class="panel victory-panel">
            <img class="victory-sprite" src="/assets/sprites/mascot_happy.png" alt="Banished" />
            <div class="victory-copy">
              <span class="badge">⚔️ ТЕНЬ ИЗГНАНА</span>
              <h2>${esc(duel.banished.nem.name)} повержена!</h2>
              <p>Награда: <strong>+${duel.banished.gainedXp} XP</strong> · <strong>+${duel.banished.gainedEek} EEK</strong>. Тень удалена из списка охоты.</p>
              <button type="button" class="btn-primary" data-act="duel-back">← К списку Теней</button>
            </div>
          </div>
        `;
      } else {
        body = `
          <div class="panel nemesis-duel">
            <div class="raid-top-bar">
              <button type="button" class="btn-ghost" data-act="duel-back">← Отступить</button>
              <span class="badge badge-danger">БЕЗ ПОДСКАЗОК · ДУЭЛЬ</span>
            </div>
            <h2 style="margin:12px 0 6px">👁 ${esc(duel.nem.name)}</h2>
            <p class="muted" style="margin:0 0 12px">Ошибок ранее: ${duel.nem.mistakes || 2}. Ответь точно, чтобы изгнать Тень!</p>
            <div class="practice-prompt" style="margin-bottom:12px">${esc(duel.nem.prompt)}</div>
            ${duel.options ? `
              <div class="blitz-choices">
                ${duel.options.map((o, i) => `<button type="button" class="choice-btn" data-duel-opt="${i}">${esc(o)}</button>`).join('')}
              </div>
            ` : `
              <form class="gap-form" data-act="duel-form">
                <input type="text" class="text-input" id="nemesisInput" placeholder="Введи точный ответ..." autocomplete="off" value="${esc(duel.typed)}" />
                <button type="submit" class="btn-primary">Изгнать!</button>
              </form>
            `}
            ${duel.feedback ? `<div class="feedback is-bad" style="margin-top:10px">${esc(duel.feedback)}</div>` : ''}
          </div>
        `;
      }
    } else {
      const list = state.nemeses || [];
      body = `
        <div class="panel" style="margin-bottom:14px">
          <span class="badge badge-danger">👁 ОХОТА НА НЕМЕЗИСОВ</span>
          <h2 style="margin:6px 0 4px">Активных Теней: ${list.length} · Изгнано: ${state.nemesesBanished || 0}</h2>
          <p class="muted" style="margin:0">Слова и формы, в которых ты ошибся 2+ раза, превращаются в именных Теней. Изгони их в дуэли без подсказок за +55 XP и +45 EEK!</p>
        </div>
        ${list.length === 0 ? `
          <div class="panel">
            <p class="muted" style="margin:0">Сейчас вокруг чисто — ни одного Немезиса! Как только ошибёшься в одном слове или падеже 2 раза, Тень появится здесь.</p>
          </div>
        ` : `
          <div class="shop-grid">
            ${list.map((n) => `
              <div class="panel nemesis-card">
                <div class="shop-card-top">
                  <strong>👁 ${esc(n.name)}</strong>
                  <span class="badge badge-danger">×${n.mistakes || 2} ошибок</span>
                </div>
                <p class="muted" style="font-size:0.84rem;margin:6px 0 10px">${esc(n.prompt)}</p>
                <button type="button" class="btn-danger" data-duel-id="${esc(n.id)}">⚔️ Изгнать Тень</button>
              </div>
            `).join('')}
          </div>
        `}
      `;
    }

    root.innerHTML = `
      <section class="blitz-shell">
        <div class="sub-tabs" role="tablist">
          <button type="button" class="vn-tab ${tab === 'blitz' ? 'is-active' : ''}" data-btab="blitz">⚡ Блиц 60 сек</button>
          <button type="button" class="vn-tab ${tab === 'nemeses' ? 'is-active' : ''}" data-btab="nemeses">👁 Немезисы (${nemCount})</button>
        </div>
        ${body}
      </section>
    `;

    root.querySelectorAll('[data-btab]').forEach((b) => {
      b.onclick = () => { stopTimer(); run = null; duel = null; tab = b.dataset.btab; draw(); };
    });
    root.querySelectorAll('[data-start-blitz]').forEach((b) => {
      b.onclick = () => startBlitz(b.dataset.startBlitz);
    });
    const finBtn = root.querySelector('[data-act="finish-blitz"]');
    if (finBtn) finBtn.onclick = () => finishBlitz();
    const lobBtn = root.querySelector('[data-act="blitz-lobby"]');
    if (lobBtn) lobBtn.onclick = () => { run = null; draw(); };
    root.querySelectorAll('[data-blitz-opt]').forEach((b) => {
      b.onclick = () => {
        const q = run?.questions?.[run.qIdx];
        if (q) answerBlitz(q.options[Number(b.dataset.blitzOpt)]);
      };
    });
    root.querySelectorAll('[data-duel-id]').forEach((b) => {
      b.onclick = () => {
        const nem = (state.nemeses || []).find((x) => x.id === b.dataset.duelId);
        if (nem) startNemesisDuel(nem);
      };
    });
    const backDuel = root.querySelector('[data-act="duel-back"]');
    if (backDuel) backDuel.onclick = () => { duel = null; draw(); };
    root.querySelectorAll('[data-duel-opt]').forEach((b) => {
      b.onclick = () => {
        if (duel?.options) submitNemesisAnswer(duel.options[Number(b.dataset.duelOpt)]);
      };
    });
    const duelForm = root.querySelector('[data-act="duel-form"]');
    if (duelForm) {
      duelForm.onsubmit = (e) => {
        e.preventDefault();
        const inp = root.querySelector('#nemesisInput');
        if (inp) submitNemesisAnswer(inp.value);
      };
    }
  }

  draw();
  return () => stopTimer();
}
