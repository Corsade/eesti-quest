import { playSegment, stopSegment, playSfx, createMicRecorder, setPlaybackRate, getPlaybackRate } from './audio.js';
import { awardXp, saveState, recordMistake, gradeSrs, normalizeEstonian, isAnswerCorrect, maskSpoilers, claimXpOnce, addStatPoints, recordBountyProgress, useConsumable, recordFlawlessBoss } from './state.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Swallow the 2nd click of a double-click on «Дальше» so it cannot answer the next question blindly. */
export function armGhostClickGuard(root, ms = 400) {
  const until = Date.now() + ms;
  const block = (e) => {
    if (Date.now() > until) { root.removeEventListener('click', block, true); return; }
    e.stopPropagation();
    e.preventDefault();
  };
  root.addEventListener('click', block, true);
  setTimeout(() => root.removeEventListener('click', block, true), ms + 50);
}

export function renderPractice(root, { lesson, state, mode = 'exercises', onHeaderUpdate, onGoBoss, onGoVocab }) {
  const isBoss = mode === 'boss';
  const items = isBoss ? lesson.boss.rounds : lesson.exercises;
  let idx = 0;
  let bossHp = isBoss ? lesson.boss.hp : 0;
  let playerHp = 3;
  let builtTokens = [];
  let bankTokens = [];
  let feedback = null;
  let solved = false;
  let showHint = false;
  let micRecorder = null;
  let micRecording = false;
  let micAudioUrl = '';
  let micError = '';
  let typed = '';
  let wrongPicks = new Set();
  let samplePlayed = false;
  let wrongCount = 0; // failed attempts on the current item
  let revealed = false; // player gave up: answer shown, 0 XP

  function releaseMic() {
    if (micRecorder && micRecording) micRecorder.cancel?.();
    micRecorder = null;
    micRecording = false;
  }

  function initRound() {
    const item = items[idx];
    stopSegment();
    releaseMic();
    typed = '';
    wrongPicks = new Set();
    samplePlayed = false;
    wrongCount = 0;
    revealed = false;
    builtTokens = [];
    bankTokens = item?.tokens ? shuffle(item.tokens.map((t, i) => ({ id: i, text: t }))) : [];
    feedback = null;
    solved = false;
    showHint = false;
    micError = '';
    if (micAudioUrl) {
      URL.revokeObjectURL(micAudioUrl);
      micAudioUrl = '';
    }
  }

  function checkAnswer(userValue) {
    if (solved) return;
    const item = items[idx];
    if (!String(userValue ?? '').trim()) return; // empty submit is ignored, never graded
    const accepted = item.accepted && item.accepted.length ? item.accepted : [item.answer];
    const ok = isAnswerCorrect(userValue, accepted);
    if (ok) {
      solved = true;
      playSfx('ok');
      let gained = 0;
      if (!isBoss) {
        const exKey = `${lesson.id}:${item.id}`;
        if (!state.exercisesDone[exKey]) {
          state.exercisesDone[exKey] = true;
          gained = awardXp(state, 15, true, { stat: 'grammar' });
          addStatPoints(state, 'grammar', 3);
        }
        recordBountyProgress(state, 'exercises', 1);
        saveState(state);
      } else {
        bossHp = Math.max(0, bossHp - 1);
        // XP per boss round only once ever: losing on purpose and replaying must not farm XP.
        if (!state.bossesDone[lesson.id]) {
          gained = claimXpOnce(state, `boss:${lesson.id}:${item.id}`, 30);
        }
        addStatPoints(state, 'grammar', 5);
        recordBountyProgress(state, 'exercises', 1);
        saveState(state);
      }
      onHeaderUpdate();
      feedback = {
        ok: true,
        text: gained > 0
          ? `Верно! +${gained} XP. ${item.explanation || ''}`
          : `Верно! (повторное прохождение без XP) ${item.explanation || ''}`,
      };
    } else {
      playSfx('bad');
      if (item.kind === 'choice') wrongPicks.add(String(userValue));
      wrongCount += 1;
      awardXp(state, 0, false);
      queueReview(item);
      if (isBoss) playerHp = Math.max(0, playerHp - 1);
      onHeaderUpdate();
      feedback = {
        ok: false,
        text: isBoss
          ? `Промах! Босс атакует. Попробуй точнее.`
          : item.kind === 'choice'
            ? 'Неверно. Попробуй другой вариант.'
            : item.kind === 'listen_build'
              ? 'Порядок слов не совпадает. Переслушай фразу и собери заново.'
              : 'Почти! Проверь падеж, окончание или диакритику (õ, ä, ö, ü).',
      };
      if (wrongCount >= 3) feedback.text += ' Третья ошибка подряд — можно открыть ответ кнопкой ниже.';
    }
    draw();
  }

  /**
   * Put a missed item into the review queues: the daily-raid «работа над ошибками» list (needs 4 clean
   * options, so free-input items borrow distractors from sibling answers of the same kind) and, when the
   * answer is a lesson word, the SRS box 0 of that word.
   */
  function queueReview(item) {
    let options = Array.isArray(item.options) ? item.options : null;
    if (!options && item.kind !== 'listen_build' && item.kind !== 'speak') {
      const ans = normalizeEstonian(item.answer);
      const pool = [...new Set(items
        .filter((x) => x !== item && x.kind === item.kind && x.answer && normalizeEstonian(x.answer) !== ans)
        .map((x) => x.answer))];
      if (pool.length >= 3) options = shuffle([item.answer, ...shuffle(pool).slice(0, 3)]);
    }
    recordMistake(state, {
      ...item,
      prompt: item.etTemplate ? `${item.prompt} — ${item.etTemplate}` : item.prompt,
      options,
      hint: item.explanation || item.hint || '',
      topic: item.kind === 'listen_build' ? 'аудирование' : 'грамматика',
    });
    const ans = normalizeEstonian(item.answer);
    const word = (lesson.vocab || []).find((v) => normalizeEstonian(v.et) === ans);
    if (word?.id) gradeSrs(state, word.id, 'again');
  }

  /** Give up on the current item: show the answer + explanation, 0 XP, combo reset, queue for review. */
  function revealAnswer() {
    if (solved) return;
    const item = items[idx];
    stopSegment();
    releaseMic();
    solved = true;
    revealed = true;
    awardXp(state, 0, false); // resets combo, never awards XP
    queueReview(item);
    if (isBoss) playerHp = Math.max(0, playerHp - 1); // surrendering a boss round costs a heart
    if (item.kind === 'listen_build') {
      // show the correct order in the tray
      builtTokens = (item.tokens || []).map((t, i) => ({ id: i, text: t }));
      bankTokens = [];
    }
    if (!['choice', 'listen_build', 'speak'].includes(item.kind)) typed = item.answer;
    playSfx('bad');
    onHeaderUpdate();
    feedback = {
      ok: false,
      reveal: true,
      text: `Правильный ответ: «${item.answer}». ${item.explanation || ''} XP за это задание не начислен, слово отправлено на повторение.${isBoss ? ' Босс бьёт: −1 HP.' : ''}`,
    };
    draw();
  }

  function drawVictory() {
    if (isBoss) {
      state.bossesDone[lesson.id] = true;
      if (playerHp >= 3) recordFlawlessBoss(state);
      saveState(state);
      onHeaderUpdate();
    }
    root.innerHTML = `
      <section class="panel victory-panel">
        <img class="victory-sprite" src="${esc(isBoss ? '/assets/sprites/mare_happy.png' : '/assets/sprites/mascot_happy.png')}" alt="Victory" />
        <div class="victory-copy">
          <span class="badge">${isBoss ? 'BOSS DEFEATED' : 'ТРЕНИРОВКА ЗАВЕРШЕНА'}</span>
          <h2>${esc(isBoss ? lesson.boss.name + ' повержен!' : 'Упражнения урока пройдены!')}</h2>
          <p>${esc(isBoss ? lesson.boss.victory : 'Все задания главы выполнены. Готов к боссу без подсказок?')}</p>
          <div class="row-actions">
            ${!isBoss ? `<button class="btn-primary" data-act="go-boss">Выйти на Босс-файт →</button>` : ''}
            <button class="btn-ghost" data-act="go-vocab">Открыть SRS-словарь</button>
            <button class="btn-ghost" data-act="restart">Пройти ещё раз</button>
          </div>
        </div>
      </section>
    `;
    const goBoss = root.querySelector('[data-act="go-boss"]');
    if (goBoss) goBoss.onclick = () => onGoBoss();
    root.querySelector('[data-act="go-vocab"]').onclick = () => onGoVocab();
    root.querySelector('[data-act="restart"]').onclick = () => {
      idx = 0;
      bossHp = lesson.boss.hp;
      playerHp = 3;
      initRound();
      draw();
    };
  }

  function drawDefeat() {
    root.innerHTML = `
      <section class="panel victory-panel is-defeat">
        <img class="victory-sprite" src="/assets/sprites/mascot_strict.png" alt="Retry" />
        <div class="victory-copy">
          <span class="badge badge-danger">HP = 0</span>
          <h2>Босс устоял — но это только разминка!</h2>
          <p>Загляни в заметки по грамматике или словарь и попробуй снова.</p>
          <div class="row-actions">
            <button class="btn-primary" data-act="restart">Реванш!</button>
            <button class="btn-ghost" data-act="go-vocab">Повторить слова</button>
          </div>
        </div>
      </section>
    `;
    root.querySelector('[data-act="restart"]').onclick = () => {
      idx = 0;
      bossHp = lesson.boss.hp;
      playerHp = 3;
      initRound();
      draw();
    };
    root.querySelector('[data-act="go-vocab"]').onclick = () => onGoVocab();
  }

  function draw() {
    if (isBoss && playerHp <= 0) { drawDefeat(); return; }
    if (idx >= items.length) { drawVictory(); return; }
    const item = items[idx];

    const bossBanner = isBoss ? `
      <div class="boss-hud">
        <div class="boss-portrait">
          <img src="${esc(lesson.boss.sprite)}" alt="${esc(lesson.boss.name)}" />
        </div>
        <div class="boss-meta">
          <div class="boss-title-row">
            <strong>${esc(lesson.boss.name)}</strong>
            <span class="badge badge-danger">БЕЗ ПОДСКАЗОК</span>
          </div>
          <div class="hp-bars">
            <div class="hp-row">
              <span>Босс HP</span>
              <div class="hp-track"><div class="hp-fill is-boss" style="width:${Math.round((bossHp / lesson.boss.hp) * 100)}%"></div></div>
              <b>${bossHp}/${lesson.boss.hp}</b>
            </div>
            <div class="hp-row">
              <span>Твоё HP</span>
              <div class="hp-track"><div class="hp-fill is-player" style="width:${Math.round((playerHp / 3) * 100)}%"></div></div>
              <b>${playerHp}/3</b>
            </div>
          </div>
        </div>
      </div>
    ` : '';

    let bodyHtml = '';
    if (item.kind === 'choice') {
      bodyHtml = `
        <div class="choice-grid">
          ${item.options.map((opt, i) => `
            <button type="button" class="choice-btn ${wrongPicks.has(opt) ? 'is-bad' : ''} ${solved && isAnswerCorrect(opt, [item.answer]) ? (revealed ? 'is-revealed' : 'is-ok') : ''}" data-choice="${i}" ${solved || wrongPicks.has(opt) ? 'disabled' : ''}>${esc(opt)}</button>
          `).join('')}
        </div>
      `;
    } else if (item.kind === 'listen_build') {
      const curRate = getPlaybackRate();
      bodyHtml = `
        <div class="listen-bar row-actions" style="align-items:center;margin-bottom:10px">
          <button type="button" class="btn-primary" data-act="play-clip">🔊 Прослушать фразу</button>
          <button type="button" class="btn-ghost" data-act="play-clip-repeat">🔁 Повтор</button>
          <div class="speed-group">
            ${[0.75, 1].map((r) => `<button type="button" class="speed-btn ${Math.abs(curRate - r) < 0.05 ? 'is-on' : ''}" data-rate="${r}">${r}×</button>`).join('')}
          </div>
        </div>
        <div class="token-tray">
          ${builtTokens.length
            ? builtTokens.map((t, i) => `<button type="button" class="token-chip is-placed" data-unplace="${i}" ${solved ? 'disabled' : ''}>${esc(t.text)}</button>`).join('')
            : '<span class="muted">Нажимай на слова ниже, чтобы собрать фразу...</span>'}
        </div>
        <div class="token-bank">
          ${bankTokens.map((t, i) => `<button type="button" class="token-chip" data-place="${i}" ${solved ? 'disabled' : ''}>${esc(t.text)}</button>`).join('')}
        </div>
        ${!solved ? `<button type="button" class="btn-primary" data-act="check-build" ${builtTokens.length === 0 ? 'disabled' : ''}>Проверить фразу</button>` : ''}
      `;
    } else if (item.kind === 'speak') {
      bodyHtml = `
        <div class="speak-box">
          <p class="speak-model" lang="et">${esc(item.answer)}</p>
          <div class="row-actions">
            <button type="button" class="btn-ghost" data-act="play-clip">🔊 Образец диктора</button>
            <button type="button" class="btn-primary ${micRecording ? 'is-recording' : ''}" data-act="mic">
              ${micRecording ? '⏹ Остановить запись' : '🎙 Записать голос'}
            </button>
          </div>
          ${micError ? `<p class="feedback is-bad">${esc(micError)}</p>` : ''}
          ${micAudioUrl ? `<audio controls src="${micAudioUrl}" class="mic-player"></audio>` : ''}
          ${!solved ? `<button type="button" class="btn-primary" data-act="speak-ok" ${samplePlayed || micAudioUrl ? '' : 'disabled'} title="Сначала прослушай образец или запиши себя">Я произнёс и сверил с образцом ✓</button>` : ''}
        </div>
      `;
    } else {
      // fill_gap, compound, fix_error
      bodyHtml = `
        ${item.etTemplate ? `<p class="et-template" lang="et">${esc(item.etTemplate)}</p>` : ''}
        <div class="diacritic-bar">
          ${['õ', 'ä', 'ö', 'ü', 'š', 'ž'].map((ch) => `<button type="button" class="dia-btn" data-char="${ch}" ${solved ? 'disabled' : ''}>${ch}</button>`).join('')}
        </div>
        <form class="gap-form" data-act="gap-form">
          <input type="text" class="text-input" id="gapInput" placeholder="Введи ответ на эстонском..." autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(typed)}" ${solved ? 'disabled' : ''} />
          <button type="submit" class="btn-primary" data-act="check-gap" ${solved || !typed.trim() ? 'disabled' : ''}>Проверить</button>
        </form>
      `;
    }

    const inv = state.inventory || {};
    const canCoffee = isBoss && !solved && playerHp < 3 && (inv.coffee || 0) > 0;
    const canFifty = !solved && item.kind === 'choice' && (item.options || []).length >= 4 && wrongPicks.size === 0 && (inv.fifty || 0) > 0;
    const canShield = !solved && !state.comboShieldActive && (inv.comboShield || 0) > 0;
    const hasAnyItem = (inv.coffee || 0) > 0 || (inv.fifty || 0) > 0 || (inv.comboShield || 0) > 0;
    const bagBar = !solved && hasAnyItem ? `
      <div class="consumables-bar">
        <span class="muted" style="font-size:0.78rem;font-weight:700">🎒 СУМКА:</span>
        ${isBoss ? `<button type="button" class="bag-btn" data-bag="coffee" ${canCoffee ? '' : 'disabled'}>☕ Кофе (${inv.coffee || 0})</button>` : ''}
        ${item.kind === 'choice' ? `<button type="button" class="bag-btn" data-bag="fifty" ${canFifty ? '' : 'disabled'}>✂️ 50/50 (${inv.fifty || 0})</button>` : ''}
        <button type="button" class="bag-btn ${state.comboShieldActive ? 'is-active' : ''}" data-bag="comboShield" ${canShield ? '' : 'disabled'}>🛡 ${state.comboShieldActive ? 'Щит активен' : `Щит комбо (${inv.comboShield || 0})`}</button>
      </div>
    ` : '';

    root.innerHTML = `
      <section class="practice-wrap ${isBoss ? 'is-boss' : ''}">
        ${bossBanner}
        <div class="panel practice-card">
          <div class="practice-head">
            <span class="badge">${isBoss ? `РАУНД ${idx + 1}/${items.length}` : `ЗАДАНИЕ ${idx + 1}/${items.length}`}</span>

          </div>
          ${bagBar}
          <h2 class="practice-prompt">${esc(item.prompt)}</h2>
          ${bodyHtml}
          ${!isBoss && !solved ? `
            <div class="hint-area">
              ${item.hint ? `<button type="button" class="btn-link" data-act="hint">${showHint ? 'Скрыть подсказку' : 'Показать подсказку'}</button>` : ''}
              ${showHint && item.hint ? `<p class="hint-text">${esc(maskSpoilers(item.hint, [item.answer, ...(item.accepted || [])]))}</p>` : ''}
              <details style="margin-top:8px;background:rgba(255,255,255,0.03);padding:8px 10px;border-radius:8px;font-size:0.84rem">
                <summary style="cursor:pointer;font-weight:600">📊 Грамматическая шпаргалка (падежи · глаголы · -ma/-da)</summary>
                <div style="margin-top:8px;display:grid;gap:6px">
                  <div><strong>Местные падежи:</strong> куда? <code>-sse</code> (внутрь) / <code>-le</code> (на) · где? <code>-s</code> / <code>-l</code> · откуда? <code>-st</code> / <code>-lt</code></div>
                  <div><strong>Прочие падежи:</strong> <code>-ks</code> (кем/чем стать), <code>-ni</code> (до), <code>-na</code> (в качестве), <code>-ta</code> (без), <code>-ga</code> (с/чем)</div>
                  <div><strong>Глагол:</strong> наст. <code>-n/-d/-b/-me/-te/-vad</code> (отр. <code>ei + основа</code>) · прош. <code>-sin/-sid/-s</code> (отр. <code>ei + -nud</code>)</div>
                  <div><strong>Инфинитивы:</strong> <code>-ma</code> (движение/начало/долг: <em>pidama, hakkama, minema</em>) · <code>-da</code> (желание/умение: <em>tahtma, saama, oskama, võima</em>)</div>
                </div>
              </details>
            </div>
          ` : ''}
          ${feedback ? `<div class="feedback ${feedback.ok ? 'is-ok' : feedback.reveal ? 'is-reveal' : 'is-bad'}">${esc(feedback.text)}</div>` : ''}
          ${!solved && wrongCount > 0 ? `
            <div class="row-actions">
              <button type="button" class="btn-ghost btn-reveal ${wrongCount >= 3 ? 'is-pulse' : ''}" data-act="reveal">🏳 Не знаю — показать ответ</button>
            </div>
          ` : ''}
          ${solved ? `
            <div class="row-actions">
              <button type="button" class="btn-primary" data-act="next">${idx === items.length - 1 ? 'Завершить →' : 'Дальше →'}</button>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    root.querySelectorAll('[data-bag]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.bag;
        if (id === 'coffee' && isBoss && playerHp < 3 && useConsumable(state, 'coffee')) {
          playerHp = Math.min(3, playerHp + 1);
          playSfx('ok');
          feedback = { ok: true, text: '☕ Кофе из R-Kiosk: +1 HP!' };
          onHeaderUpdate();
          draw();
        } else if (id === 'fifty' && item.kind === 'choice' && wrongPicks.size === 0 && useConsumable(state, 'fifty')) {
          const accepted = item.accepted && item.accepted.length ? item.accepted : [item.answer];
          const wrongs = shuffle(item.options.filter((o) => !isAnswerCorrect(o, accepted))).slice(0, 2);
          wrongs.forEach((w) => wrongPicks.add(w));
          playSfx('skill');
          feedback = { ok: true, text: '✂️ 50/50: убраны 2 неверных варианта!' };
          onHeaderUpdate();
          draw();
        } else if (id === 'comboShield' && !state.comboShieldActive && useConsumable(state, 'comboShield')) {
          playSfx('shield');
          feedback = { ok: true, text: '🛡 Страховка комбо активна на следующую ошибку!' };
          onHeaderUpdate();
          draw();
        }
      };
    });

    root.querySelectorAll('[data-choice]').forEach((btn) => {
      btn.onclick = () => checkAnswer(item.options[Number(btn.dataset.choice)]);
    });
    root.querySelectorAll('[data-place]').forEach((btn) => {
      btn.onclick = () => {
        const i = Number(btn.dataset.place);
        builtTokens.push(bankTokens.splice(i, 1)[0]);
        playSfx('click');
        draw();
      };
    });
    root.querySelectorAll('[data-unplace]').forEach((btn) => {
      btn.onclick = () => {
        const i = Number(btn.dataset.unplace);
        bankTokens.push(builtTokens.splice(i, 1)[0]);
        playSfx('click');
        draw();
      };
    });
    const checkBuild = root.querySelector('[data-act="check-build"]');
    if (checkBuild) checkBuild.onclick = () => checkAnswer(builtTokens.map((t) => t.text).join(' '));

    const doPlayClip = () => {
      playSegment(item.audioTrack || lesson.audio?.track, item.audioStart, item.audioEnd, { fallbackText: item.answer });
      if (item.kind === 'speak' && !samplePlayed) {
        samplePlayed = true;
        const ok = root.querySelector('[data-act="speak-ok"]');
        if (ok) ok.disabled = false;
      }
    };
    const playClip = root.querySelector('[data-act="play-clip"]');
    if (playClip) playClip.onclick = doPlayClip;
    const playClipRep = root.querySelector('[data-act="play-clip-repeat"]');
    if (playClipRep) playClipRep.onclick = doPlayClip;
    root.querySelectorAll('[data-rate]').forEach((b) => {
      b.onclick = () => {
        setPlaybackRate(Number(b.dataset.rate));
        root.querySelectorAll('[data-rate]').forEach((x) => x.classList.toggle('is-on', x === b));
      };
    });

    const micBtn = root.querySelector('[data-act="mic"]');
    if (micBtn) micBtn.onclick = async () => {
      if (!micRecording) {
        try {
          micError = '';
          micRecorder = await createMicRecorder();
          micRecorder.start();
          micRecording = true;
          draw();
        } catch (err) {
          micError = err.message;
          draw();
        }
      } else {
        micRecording = false;
        const rec = micRecorder;
        micRecorder = null;
        micAudioUrl = rec ? await rec.stop() : '';
        draw();
      }
    };

    const speakOk = root.querySelector('[data-act="speak-ok"]');
    if (speakOk) speakOk.onclick = () => checkAnswer(item.answer);

    const gapForm = root.querySelector('[data-act="gap-form"]');
    const gapInput = root.querySelector('#gapInput');
    if (gapForm && gapInput) {
      const checkBtn = root.querySelector('[data-act="check-gap"]');
      const syncBtn = () => {
        typed = gapInput.value;
        if (checkBtn) checkBtn.disabled = solved || !typed.trim();
      };
      gapInput.oninput = syncBtn;
      gapForm.onsubmit = (e) => {
        e.preventDefault();
        if (solved || !gapInput.value.trim()) return;
        checkAnswer(gapInput.value);
      };
      root.querySelectorAll('[data-char]').forEach((btn) => {
        // keep focus/caret in the input while clicking the diacritic key
        btn.onmousedown = (e) => e.preventDefault();
        btn.onclick = () => {
          if (gapInput.disabled) return;
          const ch = btn.dataset.char;
          const start = gapInput.selectionStart ?? gapInput.value.length;
          const end = gapInput.selectionEnd ?? gapInput.value.length;
          gapInput.setRangeText(ch, start, end, 'end');
          gapInput.focus();
          syncBtn();
        };
      });
      if (!solved && feedback && !feedback.ok) {
        gapInput.focus();
        gapInput.setSelectionRange(gapInput.value.length, gapInput.value.length);
      }
    }

    const revealBtn = root.querySelector('[data-act="reveal"]');
    if (revealBtn) revealBtn.onclick = revealAnswer;

    const hintBtn = root.querySelector('[data-act="hint"]');
    if (hintBtn) hintBtn.onclick = () => { showHint = !showHint; draw(); };

    const nextBtn = root.querySelector('[data-act="next"]');
    if (nextBtn) nextBtn.onclick = () => {
      stopSegment();
      idx += 1;
      initRound();
      draw();
      armGhostClickGuard(root);
    };
  }

  initRound();
  draw();
  return () => {
    stopSegment();
    releaseMic();
  };
}
