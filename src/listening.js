import { claimXpOnce, saveState, maskSpoilers, ruTaskLine, addStatPoints } from './state.js';
import { playSfx, stopSegment, preserveMedia } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function renderListening(root, { listeningBank, state, onHeaderUpdate }) {
  stopSegment();
  state.listeningDone ||= {};
  state.srs ||= {};

  const tracks = listeningBank || [];
  if (!tracks.length) {
    root.innerHTML = `<div class="panel">Аудиоархив пока пуст.</div>`;
    return () => {};
  }

  const categories = ['Все', ...new Set(tracks.map((t) => t.category))];
  let activeCat = 'Все';
  let activeId = tracks[0].id;
  // Subtitles/translation are hidden by default: the comprehension quiz must be answered by ear first.
  let showEt = false;
  let showRu = false;
  let activeSegIdx = -1;
  let activeRate = 1;
  const answers = {};
  const submitted = {};
  const revealedHints = {};

  function draw() {
    preserveMedia(root, drawInner);
  }

  function drawInner() {
    const filtered = activeCat === 'Все' ? tracks : tracks.filter((t) => t.category === activeCat);
    let track = filtered.find((t) => t.id === activeId) || filtered[0];
    activeId = track.id;

    const curAns = answers[track.id] || {};
    const res = submitted[track.id] || null;
    const best = state.listeningDone[track.id];
    const glossEntries = Object.entries(track.glossary || {});

    root.innerHTML = `
      <section class="panel">
        <div class="map-header">
          <div>
            <span class="badge">АУДИРОВАНИЕ B1/B2 · РАДИО И ЛЕГЕНДЫ</span>
            <h2>Живая эстонская речь (${tracks.length} записей)</h2>
            <p class="muted">Реальные аудиозаписи с синхронными субтитрами: кликай по любой реплике, чтобы перемотать и переслушать фрагмент, сохраняй слова в SRS и проверяй понимание.</p>
          </div>
          <div class="sub-tabs">
            ${categories.map((c) => `
              <button type="button" class="vn-tab ${activeCat === c ? 'is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>
            `).join('')}
          </div>
        </div>

        <div class="dialogs-layout">
          <aside class="panel dialogs-list" style="margin:0">
            ${filtered.map((t) => {
              const done = state.listeningDone[t.id];
              return `
                <button type="button" class="dlg-row ${t.id === track.id ? 'is-active' : ''} ${done ? 'is-done' : ''}" data-track-id="${esc(t.id)}">
                  <span>
                    <strong lang="et">${esc(t.title)}</strong><br/>
                    <small class="muted">${esc(t.level)} · ${esc(t.category)} · ${fmtTime(t.duration)}</small>
                  </span>
                  <span>${done ? `★ ${done.pct}%` : '▶'}</span>
                </button>
              `;
            }).join('')}
          </aside>

          <div class="listening-main">
            <div class="panel" style="margin:0 0 14px">
              <div class="row-actions" style="justify-content:space-between;align-items:flex-start;gap:12px">
                <div>
                  <span class="badge">${esc(track.level)} · ${esc(track.category)} · ${fmtTime(track.duration)}</span>
                  <h3 lang="et" style="margin:8px 0 4px">${esc(track.title)}</h3>
                  <p class="muted" style="margin:0">${esc(track.subtitle)}</p>
                </div>
                ${best ? `<span class="badge">★ Лучший: ${best.pct}%</span>` : ''}
              </div>

              <audio id="listeningAudio" controls preload="metadata" src="${esc(track.audio)}" style="width:100%;margin-top:12px"></audio>

              <div class="row-actions" style="margin-top:10px;justify-content:space-between">
                <div class="row-actions" style="gap:8px;align-items:center">
                  <button type="button" class="btn-ghost" data-act="replay-5s" title="Повторить последние 5 секунд">🔁 −5с</button>
                  <div class="speed-group">
                    ${[0.75, 0.9, 1, 1.15].map((r) => `<button type="button" class="speed-btn ${activeRate === r ? 'is-on' : ''}" data-rate="${r}">${r}×</button>`).join('')}
                  </div>
                </div>
                <div class="row-actions" style="gap:8px">
                  <button type="button" class="btn-ghost" data-act="toggle-et">${showEt ? 'Скрыть субтитры' : '📝 Субтитры ET'}</button>
                  ${showEt ? `<button type="button" class="btn-ghost" data-act="toggle-ru">${showRu ? 'Скрыть перевод' : 'Перевод RU'}</button>` : ''}
                </div>
              </div>

              ${showEt ? `<div class="listening-transcript" id="listeningTranscript">
                ${(track.segments || []).map((seg, idx) => `
                  <div class="listening-seg ${idx === activeSegIdx ? 'is-active' : ''}" data-seg-idx="${idx}" data-start="${seg.start}">
                    <span class="listening-ts">${fmtTime(seg.start)}</span>
                    <div>
                      <div lang="et" class="listening-et">${esc(seg.et)}</div>
                      ${showRu ? `<div class="listening-ru muted">${esc(seg.ru)}</div>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>` : '<p class="muted" style="margin:12px 0 0;font-size:0.86rem">🎧 Сначала послушай и ответь на вопросы на слух. Субтитры можно открыть кнопкой «Субтитры ET».</p>'}
            </div>

            <div class="panel" style="margin:0 0 14px">
              <h3 style="margin:0 0 8px">Ключевая лексика (${glossEntries.length})</h3>
              <div class="glossary-chips">
                ${glossEntries.map(([et, ru]) => {
                  const srsId = `lst-${track.id}-${et}`;
                  const inSrs = !!state.srs[srsId];
                  return `
                    <button type="button" class="gloss-chip ${inSrs ? 'is-saved' : ''}" data-srs-id="${esc(srsId)}" data-et="${esc(et)}" data-ru="${esc(ru)}" title="Добавить в SRS">
                      <strong lang="et">${esc(et)}</strong> — ${esc(ru)} <span>${inSrs ? '✓' : '+SRS'}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="panel" style="margin:0">
              <div class="row-actions" style="justify-content:space-between;align-items:center;margin-bottom:10px">
                <h3 style="margin:0">Проверка понимания (${(track.questions || []).length})</h3>
                ${res ? `<span class="badge">${res.correct}/${res.total} (${res.pct}%)${res.pct >= 67 ? (res.gained > 0 ? ` · +${res.gained} XP` : ' · XP уже получен') : ' · нужно ≥ 67%'}</span>` : ''}
              </div>

              <div class="listening-quiz">
                ${(track.questions || []).map((q, qi) => {
                  const picked = curAns[q.id];
                  return `
                    <article class="panel" style="margin:0 0 10px;background:var(--surface-2)">
                      ${ruTaskLine(q, 'аудиозаписи') ? `<p class="task-ru muted">${esc(ruTaskLine(q, 'аудиозаписи'))}</p>` : ''}<p style="margin:0 0 8px;font-weight:600" lang="et">${qi + 1}. ${esc(q.prompt)}</p>
                      <div class="choice-grid">
                        ${(q.options || []).map((opt) => {
                          let cls = 'choice-btn';
                          if (res) {
                            if (opt === q.answer) cls += ' is-ok';
                            else if (opt === picked) cls += ' is-bad';
                          } else if (opt === picked) {
                            cls += ' is-selected';
                          }
                          return `<button type="button" class="${cls}" data-q="${esc(q.id)}" data-opt="${esc(opt)}" ${res ? 'disabled' : ''}>${esc(opt)}</button>`;
                        }).join('')}
                      </div>
                      ${!res ? `
                        <div style="margin-top:8px">
                          <button type="button" class="btn-link" data-hint-q="${esc(q.id)}">${revealedHints[`${track.id}:${q.id}`] ? 'Скрыть подсказку' : '💡 Подсказка'}</button>
                          ${revealedHints[`${track.id}:${q.id}`] ? `<p class="hint-text">${esc(maskSpoilers(q.hint || 'Переслушай запись (кнопка −5с, скорость 0.75×) или открой субтитры ET и нажми на нужную строку, чтобы перемотать к ней.', [q.answer]))}</p>` : ''}
                        </div>
                      ` : ''}
                      ${res && q.explanation ? `<p class="muted" style="margin:8px 0 0;font-size:0.9rem">💡 ${esc(q.explanation)}</p>` : ''}
                    </article>
                  `;
                }).join('')}
              </div>

              <div class="row-actions">
                ${!res
                  ? `<button type="button" class="btn-primary" data-act="submit-quiz" ${Object.keys(curAns).length < (track.questions || []).length ? 'disabled' : ''}>Проверить ответы (${Object.keys(curAns).length}/${(track.questions || []).length})</button>`
                  : `<button type="button" class="btn-ghost" data-act="reset-quiz">Пройти заново</button>`}
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    const audio = root.querySelector('#listeningAudio');
    if (audio) {
      audio.ontimeupdate = () => {
        const t = audio.currentTime;
        const idx = (track.segments || []).findIndex((s) => t >= s.start && t < s.end);
        if (idx !== activeSegIdx) {
          activeSegIdx = idx;
          root.querySelectorAll('.listening-seg').forEach((el) => {
            el.classList.toggle('is-active', Number(el.dataset.segIdx) === activeSegIdx);
          });
        }
      };
    }

    root.querySelectorAll('[data-cat]').forEach((b) => {
      b.onclick = () => { if (audio) audio.pause(); activeCat = b.dataset.cat; activeSegIdx = -1; draw(); };
    });
    root.querySelectorAll('[data-track-id]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.trackId === activeId) return;
        if (audio) audio.pause();
        activeId = b.dataset.trackId;
        activeSegIdx = -1;
        draw();
      };
    });
    if (audio) audio.playbackRate = activeRate;
    const rep5 = root.querySelector('[data-act="replay-5s"]');
    if (rep5) {
      rep5.onclick = () => {
        if (!audio) return;
        audio.currentTime = Math.max(0, audio.currentTime - 5);
        audio.play().catch(() => {});
      };
    }
    root.querySelectorAll('[data-rate]').forEach((b) => {
      b.onclick = () => {
        activeRate = Number(b.dataset.rate);
        if (audio) audio.playbackRate = activeRate;
        root.querySelectorAll('[data-rate]').forEach((x) => x.classList.toggle('is-on', x === b));
      };
    });
    root.querySelectorAll('[data-hint-q]').forEach((b) => {
      b.onclick = () => {
        const k = `${track.id}:${b.dataset.hintQ}`;
        revealedHints[k] = !revealedHints[k];
        draw();
      };
    });
    const etBtn = root.querySelector('[data-act="toggle-et"]');
    if (etBtn) etBtn.onclick = () => { showEt = !showEt; if (!showEt) showRu = false; draw(); };
    const ruBtn = root.querySelector('[data-act="toggle-ru"]');
    if (ruBtn) ruBtn.onclick = () => { showRu = !showRu; draw(); };

    root.querySelectorAll('.listening-seg').forEach((el) => {
      el.onclick = () => {
        if (!audio) return;
        audio.currentTime = Number(el.dataset.start) || 0;
        audio.play().catch(() => {});
      };
    });

    root.querySelectorAll('[data-srs-id]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.srsId;
        if (!state.srs[id]) {
          state.srs[id] = { box: 0, due: Date.now(), et: b.dataset.et, ru: b.dataset.ru };
          saveState(state);
          playSfx('ok');
          draw();
        }
      };
    });

    root.querySelectorAll('[data-q]').forEach((b) => {
      b.onclick = () => {
        if (submitted[track.id]) return;
        answers[track.id] ||= {};
        answers[track.id][b.dataset.q] = b.dataset.opt;
        playSfx('click');
        draw();
      };
    });

    const subBtn = root.querySelector('[data-act="submit-quiz"]');
    if (subBtn) {
      subBtn.onclick = () => {
        if (submitted[track.id]) return;
        const cur = answers[track.id] || {};
        if ((track.questions || []).some((q) => !cur[q.id])) return; // answer everything first
        let correct = 0;
        for (const q of track.questions || []) {
          if (cur[q.id] === q.answer) correct += 1;
        }
        const total = (track.questions || []).length || 1;
        const pct = Math.round((correct / total) * 100);
        submitted[track.id] = { correct, total, pct, gained: 0 };
        const prev = state.listeningDone[track.id];
        if (!prev || pct > prev.pct) {
          state.listeningDone[track.id] = { pct, ts: Date.now() };
          saveState(state);
        }
        if (pct >= 67) {
          submitted[track.id].gained = claimXpOnce(state, `listening:${track.id}`, 50);
          addStatPoints(state, 'listening', 8);
          playSfx('ok');
          onHeaderUpdate();
        } else {
          playSfx('bad');
        }
        draw();
      };
    }

    const resetBtn = root.querySelector('[data-act="reset-quiz"]');
    if (resetBtn) {
      resetBtn.onclick = () => {
        delete answers[track.id];
        delete submitted[track.id];
        draw();
      };
    }
  }

  draw();
  return () => {
    const audio = root.querySelector('#listeningAudio');
    if (audio) audio.pause();
    stopSegment();
  };
}
