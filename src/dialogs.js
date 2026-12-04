import { playTrack, stopSegment, setPlaybackRate, getPlaybackRate, playSfx, createMicRecorder } from './audio.js';
import { awardXp, saveState, addStatPoints, recordBountyProgress } from './state.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

export function renderDialogs(root, { dialogs, state, onHeaderUpdate }) {
  let query = '';
  let selected = dialogs[0] || null;
  let showText = false;
  let loopOn = false;
  let micRecorder = null;
  let micRecording = false;
  let micAudioUrl = '';
  let micError = '';

  setPlaybackRate(state.playbackRate || 1.0);

  function draw() {
    const q = query.trim().toLocaleLowerCase('et');
    const filtered = dialogs.filter((d) =>
      !q || d.id.includes(q) || (d.title || '').toLocaleLowerCase('et').includes(q) || (d.transcript || '').toLocaleLowerCase('et').includes(q)
    );
    const doneCount = Object.keys(state.dialogsDone || {}).length;
    const rate = getPlaybackRate();

    root.innerHTML = `
      <section class="dialogs-shell">
        <div class="panel map-header">
          <div>
            <span class="badge">АУДИОЛАБОРАТОРИЯ · 99 ОТДЕЛЬНЫХ ДИАЛОГОВ · ПРОЙДЕНО ${doneCount}/${dialogs.length}</span>
            <h2>Аудиолаборатория — 99 живых диалогов</h2>
            <p class="muted">Все 99 диалогов кампании Eesti-Quest с регулировкой скорости, повтором, скрываемой расшифровкой и записью с микрофона.</p>
          </div>
          <input type="search" class="text-input" id="dlgSearch" value="${esc(query)}" placeholder="Поиск по номеру или тексту диалога..." />
        </div>

        <div class="dialogs-layout">
          <div class="panel dialogs-list" role="listbox">
            ${filtered.map((d) => {
              const active = selected && selected.id === d.id;
              const done = !!state.dialogsDone?.[d.id];
              return `
                <button type="button" class="dlg-row ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}" data-dlg="${esc(d.id)}">
                  <span><strong>${esc(d.id.toUpperCase())}</strong> · ${esc(d.title)}</span>
                  <span class="muted">${Math.round(d.duration || 0)}с ${done ? '✓' : ''}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="panel dlg-player">
            ${selected ? `
              <div class="practice-head">
                <span class="badge">${esc(selected.id.toUpperCase())} · ${Math.round(selected.duration || 0)} СЕК</span>
                ${state.dialogsDone?.[selected.id] ? '<span class="chapter-cleared">✓ ПРОСЛУШАНО</span>' : ''}
              </div>
              <h3>${esc(selected.title)}</h3>
              <div class="row-actions">
                <button type="button" class="btn-primary" data-act="play">▶ Слушать диалог</button>
                <button type="button" class="btn-ghost" data-act="stop">⏹ Стоп</button>
                <button type="button" class="btn-icon ${loopOn ? 'is-on' : ''}" data-act="loop">🔁 Повтор</button>
                <div class="speed-group">
                  ${[0.75, 1.0, 1.25].map((r) => `<button type="button" class="speed-btn ${rate === r ? 'is-on' : ''}" data-rate="${r}">${r}×</button>`).join('')}
                </div>
              </div>

              <div class="row-actions">
                <button type="button" class="btn-ghost" data-act="toggle-text">${showText ? 'Скрыть расшифровку' : 'Показать расшифровку (ET)'}</button>
                <button type="button" class="btn-ghost ${micRecording ? 'is-recording' : ''}" data-act="mic">
                  ${micRecording ? '⏹ Стоп запись' : '🎙 Повторить в микрофон'}
                </button>
                <button type="button" class="btn-success" data-act="mark-done">Отметить пройденным (+10 XP)</button>
              </div>

              ${micError ? `<p class="feedback is-bad">${esc(micError)}</p>` : ''}
              ${micAudioUrl ? `<audio controls src="${micAudioUrl}" class="mic-player"></audio>` : ''}

              ${showText ? `
                <div class="dlg-transcript">
                  ${(selected.segments || []).length
                    ? selected.segments.map((seg) => `<p><span class="muted">[${seg.start.toFixed(1)}s]</span> <span lang="et">${esc(seg.text)}</span></p>`).join('')
                    : `<p lang="et">${esc(selected.transcript || 'Расшифровка готовится.')}</p>`}
                </div>
              ` : '<p class="muted" style="margin-top:14px">Сначала прослушай диалог на слух, затем открой текст для самопроверки.</p>'}
            ` : '<p class="muted">Диалоги не найдены.</p>'}
          </div>
        </div>
      </section>
    `;

    const search = root.querySelector('#dlgSearch');
    if (search) {
      search.oninput = () => {
        query = search.value;
        draw();
        const again = root.querySelector('#dlgSearch');
        if (again) { again.focus(); again.setSelectionRange(query.length, query.length); }
      };
    }
    root.querySelectorAll('[data-dlg]').forEach((b) => {
      b.onclick = () => {
        stopSegment();
        const next = dialogs.find((d) => d.id === b.dataset.dlg) || selected;
        if (next !== selected) {
          // a recording belongs to one dialog: drop it (and any live recorder) when switching
          if (micRecorder && micRecording) micRecorder.cancel?.();
          micRecorder = null;
          micRecording = false;
          if (micAudioUrl) URL.revokeObjectURL(micAudioUrl);
          micAudioUrl = '';
          micError = '';
        }
        selected = next;
        showText = false;
        draw();
      };
    });
    root.querySelectorAll('[data-rate]').forEach((b) => {
      b.onclick = () => {
        const r = Number(b.dataset.rate);
        setPlaybackRate(r);
        state.playbackRate = r;
        saveState(state);
        draw();
      };
    });
    const playBtn = root.querySelector('[data-act="play"]');
    if (playBtn && selected) playBtn.onclick = () => playTrack(selected.path, { loop: loopOn });
    const stopBtn = root.querySelector('[data-act="stop"]');
    if (stopBtn) stopBtn.onclick = () => stopSegment();
    const loopBtn = root.querySelector('[data-act="loop"]');
    if (loopBtn) loopBtn.onclick = () => { loopOn = !loopOn; draw(); };
    const toggleBtn = root.querySelector('[data-act="toggle-text"]');
    if (toggleBtn) toggleBtn.onclick = () => { showText = !showText; draw(); };
    const markBtn = root.querySelector('[data-act="mark-done"]');
    if (markBtn && selected) markBtn.onclick = () => {
      if (!state.dialogsDone[selected.id]) {
        state.dialogsDone[selected.id] = true;
        awardXp(state, 10, true, { stat: 'listening' });
        addStatPoints(state, 'listening', 3);
        addStatPoints(state, 'culture', 3);
        recordBountyProgress(state, 'dialogs', 1);
        saveState(state);
        onHeaderUpdate();
        playSfx('ok');
      }
      draw();
    };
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
        if (micAudioUrl) URL.revokeObjectURL(micAudioUrl);
        micAudioUrl = rec ? await rec.stop() : '';
        draw();
      }
    };
  }

  draw();
  return () => {
    stopSegment();
    if (micRecording && micRecorder) micRecorder.cancel?.();
    micRecording = false;
  };
}
