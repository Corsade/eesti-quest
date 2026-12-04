import { claimXpOnce, saveState, ruTaskLine, addStatPoints } from './state.js';
import { playSfx, stopSegment } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function highlightGlossary(text, glossary) {
  const entries = Object.entries(glossary || {});
  if (!entries.length) return esc(text);
  // Sort longer keys first so multi-word expressions match before single words
  entries.sort((a, b) => b[0].length - a[0].length);
  const lookup = new Map(entries.map(([k, v]) => [k.toLowerCase(), { et: k, ru: v }]));
  const escapedKeys = entries.map(([k]) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const rx = new RegExp(`(?<![A-Za-zÕÄÖÜõäöüŠšŽž])(${escapedKeys.join('|')})(?![A-Za-zÕÄÖÜõäöüŠšŽž])`, 'gi');

  let out = '';
  let last = 0;
  for (const m of text.matchAll(rx)) {
    out += esc(text.slice(last, m.index));
    const hit = lookup.get(m[0].toLowerCase());
    if (hit) {
      out += `<button type="button" class="rd-word" data-gloss-et="${esc(hit.et)}" data-gloss-ru="${esc(hit.ru)}">${esc(m[0])}</button>`;
    } else {
      out += esc(m[0]);
    }
    last = m.index + m[0].length;
  }
  out += esc(text.slice(last));
  return out;
}

export function renderReading(root, { readingBank, state, onHeaderUpdate }) {
  stopSegment();
  state.readingDone ||= {};
  state.srs ||= {};

  const texts = readingBank || [];
  if (!texts.length) {
    root.innerHTML = `<div class="panel">Тексты для чтения пока не загружены.</div>`;
    return () => {};
  }

  const topics = ['Все', ...new Set(texts.map((t) => t.topic))];
  let activeTopic = 'Все';
  let activeId = texts[0].id;
  let showRu = false;
  let selectedWord = null;
  const answers = {};
  const submitted = {};

  function draw() {
    const filtered = activeTopic === 'Все' ? texts : texts.filter((t) => t.topic === activeTopic);
    const item = filtered.find((t) => t.id === activeId) || filtered[0];
    activeId = item.id;

    const curAns = answers[item.id] || {};
    const res = submitted[item.id] || null;
    const best = state.readingDone[item.id];
    const glossEntries = Object.entries(item.glossary || {});

    root.innerHTML = `
      <section class="panel">
        <div class="map-header">
          <div>
            <span class="badge">ЧТЕНИЕ B2 · ИНТЕРАКТИВНЫЙ ГЛОССАРИЙ</span>
            <h2>Библиотека текстов B1/B2 (${texts.length} текстов)</h2>
            <p class="muted">Нажимай на подсвеченные эстонские слова в тексте для мгновенного перевода и добавления в SRS, затем пройди тест на понимание.</p>
          </div>
          <div class="sub-tabs">
            ${topics.map((tp) => `
              <button type="button" class="vn-tab ${activeTopic === tp ? 'is-active' : ''}" data-topic="${esc(tp)}">${esc(tp)}</button>
            `).join('')}
          </div>
        </div>

        <div class="dialogs-layout">
          <aside class="panel dialogs-list" style="margin:0">
            ${filtered.map((t) => {
              const done = state.readingDone[t.id];
              return `
                <button type="button" class="dlg-row ${t.id === item.id ? 'is-active' : ''} ${done ? 'is-done' : ''}" data-text-id="${esc(t.id)}">
                  <span>
                    <strong lang="et">${esc(t.title)}</strong><br/>
                    <small class="muted">${esc(t.level)} · ${esc(t.topic)} · ${t.wordCount || 0} сл.</small>
                  </span>
                  <span>${done ? `★ ${done.pct}%` : '📖'}</span>
                </button>
              `;
            }).join('')}
          </aside>

          <div class="reading-main">
            <div class="panel" style="margin:0 0 14px">
              <div class="row-actions" style="justify-content:space-between;align-items:flex-start;gap:12px">
                <div>
                  <span class="badge">${esc(item.level)} · ${esc(item.topic)} · ${item.wordCount || 0} слов</span>
                  <h3 lang="et" style="margin:8px 0 4px">${esc(item.title)}</h3>
                  <p class="muted" style="margin:0">${esc(item.subtitle)}</p>
                </div>
                <div class="row-actions">
                  ${best ? `<span class="badge">★ ${best.pct}%</span>` : ''}
                  <button type="button" class="btn-ghost" data-act="toggle-ru">${showRu ? 'Скрыть перевод' : 'Показать перевод'}</button>
                </div>
              </div>

              ${selectedWord ? `
                <div class="rd-tooltip">
                  <div>
                    <strong lang="et">${esc(selectedWord.et)}</strong> — ${esc(selectedWord.ru)}
                  </div>
                  <button type="button" class="btn-primary" data-act="save-selected-srs">
                    ${state.srs[`rd-${item.id}-${selectedWord.et}`] ? '✓ В SRS' : '+ В SRS'}
                  </button>
                </div>
              ` : `<p class="muted" style="margin:10px 0 0;font-size:0.85rem">💡 Кликни на любое подсвеченное слово в тексте, чтобы увидеть перевод.</p>`}

              <div class="rd-article">
                ${(item.paragraphs || []).map((p) => `
                  <div class="rd-para">
                    <p lang="et" class="rd-et">${highlightGlossary(p.et, item.glossary)}</p>
                    ${showRu ? `<p class="rd-ru muted">${esc(p.ru)}</p>` : ''}
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="panel" style="margin:0 0 14px">
              <h3 style="margin:0 0 8px">Словарь текста (${glossEntries.length})</h3>
              <div class="glossary-chips">
                ${glossEntries.map(([et, ru]) => {
                  const srsId = `rd-${item.id}-${et}`;
                  const inSrs = !!state.srs[srsId];
                  return `
                    <button type="button" class="gloss-chip ${inSrs ? 'is-saved' : ''}" data-srs-id="${esc(srsId)}" data-et="${esc(et)}" data-ru="${esc(ru)}">
                      <strong lang="et">${esc(et)}</strong> — ${esc(ru)} <span>${inSrs ? '✓' : '+SRS'}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="panel" style="margin:0">
              <div class="row-actions" style="justify-content:space-between;align-items:center;margin-bottom:10px">
                <h3 style="margin:0">Тест на понимание (${(item.questions || []).length})</h3>
                ${res ? `<span class="badge">${res.correct}/${res.total} (${res.pct}%)${res.pct >= 67 ? (res.gained > 0 ? ` · +${res.gained} XP` : ' · XP уже получен') : ' · нужно ≥ 67%'}</span>` : ''}
              </div>

              ${(item.questions || []).map((q, qi) => {
                const picked = curAns[q.id];
                return `
                  <article class="panel" style="margin:0 0 10px;background:var(--surface-2)">
                    ${ruTaskLine(q, 'тексту') ? `<p class="task-ru muted">${esc(ruTaskLine(q, 'тексту'))}</p>` : ''}<p style="margin:0 0 8px;font-weight:600" lang="et">${qi + 1}. ${esc(q.prompt)}</p>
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
                    ${res && q.explanation ? `<p class="muted" style="margin:8px 0 0;font-size:0.9rem">💡 ${esc(q.explanation)}</p>` : ''}
                  </article>
                `;
              }).join('')}

              <div class="row-actions">
                ${!res
                  ? `<button type="button" class="btn-primary" data-act="submit-quiz" ${Object.keys(curAns).length < (item.questions || []).length ? 'disabled' : ''}>Проверить ответы (${Object.keys(curAns).length}/${(item.questions || []).length})</button>`
                  : `<button type="button" class="btn-ghost" data-act="reset-quiz">Пройти заново</button>`}
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll('[data-topic]').forEach((b) => {
      b.onclick = () => { activeTopic = b.dataset.topic; selectedWord = null; draw(); };
    });
    root.querySelectorAll('[data-text-id]').forEach((b) => {
      b.onclick = () => { activeId = b.dataset.textId; selectedWord = null; draw(); };
    });
    const ruBtn = root.querySelector('[data-act="toggle-ru"]');
    if (ruBtn) ruBtn.onclick = () => { showRu = !showRu; draw(); };

    root.querySelectorAll('[data-gloss-et]').forEach((b) => {
      b.onclick = () => {
        selectedWord = { et: b.dataset.glossEt, ru: b.dataset.glossRu };
        playSfx('click');
        draw();
      };
    });

    const saveSelBtn = root.querySelector('[data-act="save-selected-srs"]');
    if (saveSelBtn && selectedWord) {
      saveSelBtn.onclick = () => {
        const id = `rd-${item.id}-${selectedWord.et}`;
        if (!state.srs[id]) {
          state.srs[id] = { box: 0, due: Date.now(), et: selectedWord.et, ru: selectedWord.ru };
          saveState(state);
          playSfx('ok');
          draw();
        }
      };
    }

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
        if (submitted[item.id]) return;
        answers[item.id] ||= {};
        answers[item.id][b.dataset.q] = b.dataset.opt;
        playSfx('click');
        draw();
      };
    });

    const subBtn = root.querySelector('[data-act="submit-quiz"]');
    if (subBtn) {
      subBtn.onclick = () => {
        if (submitted[item.id]) return;
        const cur = answers[item.id] || {};
        if ((item.questions || []).some((q) => !cur[q.id])) return; // answer everything first
        let correct = 0;
        for (const q of item.questions || []) {
          if (cur[q.id] === q.answer) correct += 1;
        }
        const total = (item.questions || []).length || 1;
        const pct = Math.round((correct / total) * 100);
        submitted[item.id] = { correct, total, pct, gained: 0 };
        const prev = state.readingDone[item.id];
        if (!prev || pct > prev.pct) {
          state.readingDone[item.id] = { pct, ts: Date.now() };
          saveState(state);
        }
        if (pct >= 67) {
          submitted[item.id].gained = claimXpOnce(state, `reading:${item.id}`, 50);
          addStatPoints(state, 'culture', 8);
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
        delete answers[item.id];
        delete submitted[item.id];
        draw();
      };
    }
  }

  draw();
  return () => stopSegment();
}
