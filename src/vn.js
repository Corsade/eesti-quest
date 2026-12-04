import { playSegment, stopSegment, playSfx, setPlaybackRate, getPlaybackRate } from './audio.js';
import { awardXp, saveState, addStatPoints, recordBountyProgress } from './state.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function lookupWord(rawToken, glossary, vocabIndex) {
  const clean = rawToken.toLocaleLowerCase('et').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!clean) return null;
  for (const [k, v] of Object.entries(glossary || {})) {
    if (k.toLocaleLowerCase('et') === clean || k.toLocaleLowerCase('et').split(/\s+/).includes(clean)) {
      return { head: k, meaning: v };
    }
  }
  const direct = vocabIndex.get(clean);
  if (direct) return { head: direct.forms || direct.et, meaning: `${direct.ru} (${direct.en})` };
  for (const [et, entry] of vocabIndex.entries()) {
    if (et.length >= 4 && clean.startsWith(et.slice(0, Math.min(et.length, 4)))) {
      return { head: entry.forms || entry.et, meaning: `${entry.ru} (${entry.en})` };
    }
  }
  return null;
}

function renderInteractiveLine(text, glossary, vocabIndex) {
  return text.split(/(\s+)/).map((tok) => {
    if (/^\s+$/.test(tok)) return tok;
    const hit = lookupWord(tok, glossary, vocabIndex);
    if (!hit) return `<span>${esc(tok)}</span>`;
    return `<button type="button" class="vn-word" data-head="${esc(hit.head)}" data-meaning="${esc(hit.meaning)}">${esc(tok)}</button>`;
  }).join('');
}

export function renderVisualNovel(root, { lesson, state, onHeaderUpdate, onGoPractice }) {
  const vocabIndex = new Map((lesson.vocab || []).map((v) => [v.et.toLocaleLowerCase('et'), v]));
  let sceneIdx = 0;
  let lineIdx = 0;
  let showRu = false;
  let showGrammar = false;
  let autoAudio = true;
  let loopLine = false;
  let activeTooltip = null;

  setPlaybackRate(state.playbackRate || 1.0);

  function playCurrent() {
    const line = lesson.scenes[sceneIdx]?.lines[lineIdx];
    if (!line) return;
    playSegment(line.track || lesson.audio?.track, line.start, line.end, {
      loop: loopLine,
      fallbackText: line.et,
    });
  }

  function markSceneDone(sceneId) {
    const key = `${lesson.id}:${sceneId}`;
    if (!state.scenesDone[key]) {
      state.scenesDone[key] = true;
      awardXp(state, 25, true);
      addStatPoints(state, 'culture', 5);
      recordBountyProgress(state, 'dialog', 1);
      saveState(state);
      onHeaderUpdate();
    }
  }

  function draw() {
    const scene = lesson.scenes[sceneIdx];
    const line = scene.lines[lineIdx];
    const speaker = lesson.assets.characters[line.speaker] || {
      name: line.speaker,
      role: '',
      accent: '#0072CE',
      sprites: {},
    };
    // Player is first-person: show the conversation partner (nearest other speaker) instead of a player sprite.
    const isPlayer = line.speaker === 'player';
    const partnerLine = isPlayer
      ? [...scene.lines.slice(0, lineIdx).reverse(), ...scene.lines.slice(lineIdx + 1)]
          .find((l) => l.speaker !== 'player' && lesson.assets.characters[l.speaker])
      : null;
    const shown = partnerLine ? lesson.assets.characters[partnerLine.speaker] : speaker;
    const shownEmotion = partnerLine ? partnerLine.emotion : line.emotion;
    const spriteUrl = isPlayer && !partnerLine ? '' : (shown.sprites[shownEmotion] || Object.values(shown.sprites)[0] || '');
    const bgUrl = scene.background || lesson.assets.background;
    const isLastLine = lineIdx === scene.lines.length - 1;
    const isLastScene = sceneIdx === lesson.scenes.length - 1;
    const rate = getPlaybackRate();

    root.innerHTML = `
      <section class="vn-shell">
        ${lesson.audio?.track && lesson.audio?.title ? `
          <div class="panel" style="padding:10px 14px;margin-bottom:10px;display:flex;flex-wrap:wrap;align-items:center;gap:10px;justify-content:space-between">
            <div style="font-size:0.88rem"><strong>🎧 Аудиозапись главы:</strong> ${esc(lesson.audio.title)}</div>
            <audio controls preload="none" src="${esc(lesson.audio.track)}" style="height:32px;max-width:340px;width:100%"></audio>
          </div>
        ` : ''}
        <div class="vn-scene-tabs" role="tablist">
          ${lesson.scenes.map((sc, i) => {
            const done = !!state.scenesDone[`${lesson.id}:${sc.id}`];
            return `<button class="vn-tab ${i === sceneIdx ? 'is-active' : ''} ${done ? 'is-done' : ''}" data-scene="${i}">
              <span>${done ? '✓ ' : ''}${esc(sc.title)}</span>
            </button>`;
          }).join('')}
        </div>

        <div class="vn-stage" style="background-image: url('${esc(bgUrl)}')">
          <div class="vn-stage-vignette"></div>
          <div class="vn-setting-banner">${esc(scene.setting)}</div>

          <div class="vn-sprite-wrap ${line.speaker === 'mascot' ? 'is-mascot' : ''} ${isPlayer ? 'is-listening' : ''}">
            ${spriteUrl ? `<img class="vn-sprite" src="${esc(spriteUrl)}" alt="${esc(shown.name)}" />` : ''}
          </div>

          ${activeTooltip ? `
            <div class="vn-tooltip" role="status">
              <strong>${esc(activeTooltip.head)}</strong>
              <span>${esc(activeTooltip.meaning)}</span>
            </div>
          ` : ''}

          <div class="vn-dialog" style="--speaker-accent: ${esc(speaker.accent || '#0072CE')}">
            <div class="vn-dialog-top">
              <div class="vn-speaker-plate">
                <span class="vn-speaker-name">${esc(speaker.name)}</span>
                <span class="vn-speaker-role">${esc(speaker.role)}</span>
              </div>
              <div class="vn-line-meta">
                <span>${lineIdx + 1} / ${scene.lines.length}</span>
                <button type="button" class="btn-icon" data-act="replay" title="Прослушать реплику">🔊 Аудио</button>
                <button type="button" class="btn-icon ${loopLine ? 'is-on' : ''}" data-act="loop" title="Повтор реплики">🔁</button>
                <div class="speed-group" role="group" aria-label="Скорость речи">
                  ${[0.75, 1.0, 1.25].map((r) => `<button type="button" class="speed-btn ${rate === r ? 'is-on' : ''}" data-rate="${r}">${r}×</button>`).join('')}
                </div>
                <button type="button" class="btn-icon ${showRu ? 'is-on' : ''}" data-act="toggle-ru">RU</button>
                ${line.grammarNote ? `<button type="button" class="btn-icon ${showGrammar ? 'is-on' : ''}" data-act="toggle-gram">Грамматика</button>` : ''}
              </div>
            </div>

            <p class="vn-et" lang="et">${renderInteractiveLine(line.et, line.glossary, vocabIndex)}</p>
            ${showRu ? `<p class="vn-ru">${esc(line.ru)}</p>` : '<p class="vn-hint-micro">Нажми на подсвеченное слово для перевода или кнопку RU</p>'}
            ${showGrammar && line.grammarNote ? `<div class="vn-grammar-note">${esc(line.grammarNote)}</div>` : ''}

            <div class="vn-controls">
              <button type="button" class="btn-ghost" data-act="prev" ${lineIdx === 0 && sceneIdx === 0 ? 'disabled' : ''}>← Назад</button>
              <label class="vn-auto">
                <input type="checkbox" data-act="auto-audio" ${autoAudio ? 'checked' : ''} />
                Авто-озвучка
              </label>
              ${isLastLine && isLastScene
                ? `<button type="button" class="btn-primary" data-act="finish">К упражнениям →</button>`
                : `<button type="button" class="btn-primary" data-act="next">${isLastLine ? 'Следующий диалог →' : 'Дальше →'}</button>`
              }
            </div>
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll('[data-scene]').forEach((btn) => {
      btn.onclick = () => {
        stopSegment();
        sceneIdx = Number(btn.dataset.scene);
        lineIdx = 0;
        activeTooltip = null;
        showGrammar = false;
        draw();
        if (autoAudio) playCurrent();
      };
    });

    root.querySelectorAll('.vn-word').forEach((btn) => {
      btn.onclick = () => {
        activeTooltip = { head: btn.dataset.head, meaning: btn.dataset.meaning };
        playSfx('click');
        draw();
      };
    });

    root.querySelectorAll('[data-rate]').forEach((btn) => {
      btn.onclick = () => {
        const r = Number(btn.dataset.rate);
        setPlaybackRate(r);
        state.playbackRate = r;
        saveState(state);
        draw();
      };
    });

    const replay = root.querySelector('[data-act="replay"]');
    if (replay) replay.onclick = () => playCurrent();

    const loopBtn = root.querySelector('[data-act="loop"]');
    if (loopBtn) loopBtn.onclick = () => {
      loopLine = !loopLine;
      if (loopLine) playCurrent();
      else stopSegment();
      draw();
    };

    const toggleRu = root.querySelector('[data-act="toggle-ru"]');
    if (toggleRu) toggleRu.onclick = () => { showRu = !showRu; draw(); };

    const toggleGram = root.querySelector('[data-act="toggle-gram"]');
    if (toggleGram) toggleGram.onclick = () => { showGrammar = !showGrammar; draw(); };

    const autoBox = root.querySelector('[data-act="auto-audio"]');
    if (autoBox) autoBox.onchange = () => { autoAudio = autoBox.checked; };

    const prev = root.querySelector('[data-act="prev"]');
    if (prev) prev.onclick = () => {
      stopSegment();
      activeTooltip = null;
      if (lineIdx > 0) lineIdx -= 1;
      else if (sceneIdx > 0) {
        sceneIdx -= 1;
        lineIdx = lesson.scenes[sceneIdx].lines.length - 1;
      }
      draw();
      if (autoAudio) playCurrent();
    };

    const next = root.querySelector('[data-act="next"]');
    if (next) next.onclick = () => {
      stopSegment();
      activeTooltip = null;
      showGrammar = false;
      if (isLastLine) {
        markSceneDone(scene.id);
        sceneIdx += 1;
        lineIdx = 0;
      } else {
        lineIdx += 1;
      }
      draw();
      if (autoAudio) playCurrent();
    };

    const finish = root.querySelector('[data-act="finish"]');
    if (finish) finish.onclick = () => {
      stopSegment();
      markSceneDone(scene.id);
      playSfx('ok');
      onGoPractice();
    };
  }

  draw();
  if (autoAudio) playCurrent();
  return () => stopSegment();
}
