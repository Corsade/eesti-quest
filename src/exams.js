import { claimXpOnce, saveState, ruTaskLine } from './state.js';
import { playSfx, stopSegment, preserveMedia } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function fmtDur(sec) {
  const s = Math.round(Number(sec) || 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function renderExams(root, { examsBank, state, onHeaderUpdate }) {
  state.examsDone ||= {};
  let activeId = examsBank[0]?.id || 'exam-a2';
  let answers = {}; // { [examId]: { [qid]: chosenOption } }
  let submitted = {}; // { [examId]: { correct, total, pct, passed } }

  function draw() {
    preserveMedia(root, drawInner);
  }

  function drawInner() {
    const exam = examsBank.find((e) => e.id === activeId) || examsBank[0];
    if (!exam) {
      root.innerHTML = '<section class="panel"><h2>Экзамены не загружены</h2></section>';
      return;
    }
    const curAns = answers[exam.id] || {};
    const res = submitted[exam.id] || null;
    const best = state.examsDone[exam.id];
    const answeredCount = Object.keys(curAns).length;

    root.innerHTML = `
      <section class="vocab-shell">
        <div class="panel" style="margin-bottom:14px">
          <span class="badge">ЭКЗАМЕНАЦИОННАЯ АРЕНА · CEFR A2 / B1 / B2</span>
          <h2 style="margin:8px 0 6px">${esc(exam.title)}</h2>
          <p class="muted" style="margin:0 0 12px">${esc(exam.subtitle)}${best ? ` · Лучший результат: <strong>${best.pct}%</strong>` : ''}</p>
          <div class="sub-tabs" style="margin-bottom:0">
            ${examsBank.map((e) => {
              const done = state.examsDone[e.id]?.passed;
              return `<button type="button" class="vn-tab ${e.id === exam.id ? 'is-active' : ''}" data-exam-tab="${esc(e.id)}">${esc(e.level)} ${done ? '★' : ''}</button>`;
            }).join('')}
          </div>
        </div>

        <div class="panel" style="margin-bottom:14px">
          <span class="badge">ЧАСТЬ I · АУДИРОВАНИЕ (${exam.listeningTracks.length} ДОРОЖЕК)</span>
          <p class="muted" style="margin:6px 0 12px">Прослушай реальные экзаменационные записи уровня ${esc(exam.level)}. Можно замедлять или ускорять воспроизведение в плеере.</p>
          <div class="vocab-grid">
            ${exam.listeningTracks.map((tr) => `
              <article class="vocab-card" id="track-${esc(tr.id)}">
                <div class="vocab-card-top">
                  <strong>${esc(tr.title)}</strong>
                  <span class="srs-pill">${fmtDur(tr.duration)}</span>
                </div>
                <audio controls preload="none" data-track-audio="${esc(tr.id)}" data-media-key="exam-${esc(tr.id)}" src="${esc(tr.path)}" style="width:100%;margin-top:8px"></audio>
              </article>
            `).join('')}
          </div>
        </div>

        <div class="panel">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div>
              <span class="badge">ЧАСТЬ II · ТЕСТ (${exam.questions.length} ЗАДАНИЙ · ПОРОГ ${exam.passPct}%)</span>
              <p class="muted" style="margin:6px 0 0">Отвечено: ${answeredCount} / ${exam.questions.length}</p>
            </div>
            <div class="row-actions">
              ${!res ? `<button type="button" class="btn-primary" data-act="submit-exam" ${answeredCount < exam.questions.length ? 'disabled' : ''} title="Ответь на все вопросы">Проверить экзамен${answeredCount < exam.questions.length ? ` (${answeredCount}/${exam.questions.length})` : ''}</button>` : ''}
              ${res ? '<button type="button" class="btn-ghost" data-act="reset-exam">Пройти заново</button>' : ''}
            </div>
          </div>

          ${res ? `
            <div class="panel" style="margin-bottom:14px;border-color:${res.passed ? '#10B981' : '#EF4444'}">
              <strong>${res.passed ? '★ ЭКЗАМЕН СДАН!' : 'Попробуй ещё раз'}</strong> — ${res.correct} из ${res.total} (${res.pct}%).
              ${res.passed ? (res.gained > 0 ? `Начислено +${res.gained} XP за успешную сдачу!` : 'XP за этот экзамен уже был получен ранее.') : `Для сдачи нужно минимум ${exam.passPct}%.`}
            </div>
          ` : ''}

          <div style="display:grid;gap:12px">
            ${exam.questions.map((q, idx) => {
              const chosen = curAns[q.id];
              const isRight = res && chosen === q.answer;
              const isWrong = res && chosen && chosen !== q.answer;
              return `
                <article class="vocab-card" style="${isRight ? 'border-color:#10B981' : isWrong ? 'border-color:#EF4444' : ''}">
                  <div class="vocab-card-top" style="margin-bottom:6px">
                    ${ruTaskLine(q, q.trackId ? 'аудиозаписи' : 'тексту') ? `<span class="task-ru muted">${esc(ruTaskLine(q, q.trackId ? 'аудиозаписи' : 'тексту'))}</span>` : ''}<strong>${idx + 1}. ${esc(q.prompt)}</strong>
                    <span class="srs-pill">${esc(q.section)}</span>
                  </div>
                  <div class="row-actions" style="flex-wrap:wrap">
                    ${q.options.map((opt) => {
                      let cls = 'btn-ghost';
                      if (res) {
                        if (opt === q.answer) cls = 'btn-success';
                        else if (opt === chosen) cls = 'btn-danger';
                      } else if (opt === chosen) {
                        cls = 'btn-primary';
                      }
                      return `<button type="button" class="${cls}" data-q="${esc(q.id)}" data-opt="${esc(opt)}" ${res ? 'disabled' : ''}>${esc(opt)}</button>`;
                    }).join('')}
                  </div>
                  ${res && q.explain ? `<p class="muted" style="margin:8px 0 0;font-size:0.9rem">💡 ${esc(q.explain)}</p>` : ''}
                </article>
              `;
            }).join('')}
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll('[data-exam-tab]').forEach((b) => {
      b.onclick = () => {
        activeId = b.dataset.examTab;
        draw();
      };
    });
    root.querySelectorAll('[data-q]').forEach((b) => {
      b.onclick = () => {
        if (submitted[exam.id]) return;
        answers[exam.id] ||= {};
        answers[exam.id][b.dataset.q] = b.dataset.opt;
        playSfx('click');
        draw();
      };
    });
    const subBtn = root.querySelector('[data-act="submit-exam"]');
    if (subBtn) {
      subBtn.onclick = () => {
        if (submitted[exam.id]) return;
        const cur = answers[exam.id] || {};
        if (exam.questions.some((q) => !cur[q.id])) return; // every question must be answered first
        let correct = 0;
        for (const q of exam.questions) {
          if (cur[q.id] === q.answer) correct += 1;
        }
        const total = exam.questions.length;
        const pct = Math.round((correct / total) * 100);
        const passed = pct >= (exam.passPct || 60);
        submitted[exam.id] = { correct, total, pct, passed, gained: 0 };
        const prev = state.examsDone[exam.id];
        if (!prev || pct > prev.pct) {
          state.examsDone[exam.id] = { pct, passed, ts: Date.now() };
          saveState(state);
        }
        if (passed) {
          submitted[exam.id].gained = claimXpOnce(state, `exam:${exam.id}`, 120);
          playSfx('ok');
          onHeaderUpdate();
        } else {
          playSfx('bad');
        }
        draw();
      };
    }
    const resetBtn = root.querySelector('[data-act="reset-exam"]');
    if (resetBtn) {
      resetBtn.onclick = () => {
        delete answers[exam.id];
        delete submitted[exam.id];
        draw();
      };
    }
  }

  draw();
  return () => stopSegment();
}
