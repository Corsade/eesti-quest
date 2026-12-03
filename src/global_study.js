import { awardXp, gradeSrs, isDue } from './state.js';
import { playSfx, speakFallback } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function downloadAnkiTsv(items, filename) {
  const lines = items.map((v) => {
    const front = `${v.et}${v.forms && v.forms !== v.et ? ` (${v.forms})` : ''}`;
    const back = v.en ? `${v.ru} / ${v.en}` : `${v.ru}`;
    const tags = `eesti-quest ${v.sourceBook || v.topic || 'course'} ${v.lessonId || (v.lesson ? 'lesson-' + v.lesson : 'phrasebook')}`;
    return `${front}\t${back}\t${tags.replace(/\s+/g, '_')}`;
  });
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/tab-separated-values;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderGlobalStudy(root, { vocabBank, grammarBank, grammarCodex = [], phrasebook = [], phraseTopics = [], state, onHeaderUpdate }) {
  let tab = 'vocab'; // 'vocab' | 'srs' | 'grammar' | 'codex' | 'phrasebook'
  let query = '';
  let bookFilter = 'all';
  let topicFilter = 'all';
  let revealed = false;
  let reviewQueue = [];

  function filteredVocab() {
    const q = query.trim().toLocaleLowerCase('et');
    return vocabBank.filter((v) => {
      if (bookFilter !== 'all' && v.sourceBook !== bookFilter) return false;
      if (!q) return true;
      return (
        v.et.toLocaleLowerCase('et').includes(q) ||
        (v.forms || '').toLocaleLowerCase('et').includes(q) ||
        v.ru.toLowerCase().includes(q) ||
        (v.en || '').toLowerCase().includes(q) ||
        String(v.lesson).includes(q)
      );
    });
  }

  function filteredPhrases() {
    const q = query.trim().toLocaleLowerCase('et');
    return phrasebook.filter((p) => {
      if (topicFilter !== 'all' && p.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        p.et.toLocaleLowerCase('et').includes(q) ||
        p.ru.toLowerCase().includes(q) ||
        p.topic.toLowerCase().includes(q)
      );
    });
  }

  function rebuildQueue() {
    reviewQueue = filteredVocab().filter((v) => isDue(state, v.id));
    revealed = false;
  }

  function draw() {
    const dueCount = vocabBank.filter((v) => isDue(state, v.id)).length;
    const learnedCount = vocabBank.filter((v) => (state.srs[v.id]?.box || 0) >= 2).length;
    const vRows = filteredVocab();
    const pRows = filteredPhrases();

    let bodyHtml = '';
    if (tab === 'vocab') {
      const shown = vRows.slice(0, 120);
      bodyHtml = `
        <div class="vocab-toolbar">
          <input type="search" class="text-input" id="globalSearch" value="${esc(query)}" placeholder="Поиск по ${vocabBank.length} словам (ET / RU / EN / номер урока)..." />
          <select class="text-input" id="bookFilter" style="max-width:230px">
            <option value="all" ${bookFilter === 'all' ? 'selected' : ''}>Все уровни (${vocabBank.length})</option>
            <option value="course-a1" ${bookFilter === 'course-a1' ? 'selected' : ''}>Базовый курс (A1)</option>
            <option value="course-b1" ${bookFilter === 'course-b1' ? 'selected' : ''}>Продвинутый курс (A2/B1)</option>
            <option value="course-b2" ${bookFilter === 'course-b2' ? 'selected' : ''}>Мастерство (B1/B2 · Акт VI)</option>
            <option value="course-b2-bonus" ${bookFilter === 'course-b2-bonus' ? 'selected' : ''}>Бонус (B1/B2 · Акт VII)</option>
            <option value="dict-extra" ${bookFilter === 'dict-extra' ? 'selected' : ''}>Словари и база (A1–B2)</option>
          </select>
          <button type="button" class="btn-primary" data-act="export-all">⬇ Anki (.tsv, ${vRows.length} слов)</button>
        </div>
        <p class="muted" style="margin:0 0 10px">Найдено: ${vRows.length}${vRows.length > shown.length ? ` (показаны первые ${shown.length}; уточни поиск)` : ''}</p>
        <div class="vocab-grid">
          ${shown.map((v) => {
            const box = state.srs[v.id]?.box || 0;
            return `
              <article class="vocab-card">
                <div class="vocab-card-top">
                  <strong lang="et">${esc(v.et)}</strong>
                  <button type="button" class="btn-icon" data-speak="${esc(v.et)}" title="Озвучить">🔊</button>
                </div>
                <div class="vocab-forms" lang="et">${esc(v.forms || v.et)}</div>
                <div class="vocab-ru">${esc(v.ru)}</div>
                <div class="vocab-en">${esc(v.en)} · ${esc(v.lessonLabel || 'Урок ' + v.lesson)} · <span class="srs-pill">SRS ${box}/5</span></div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    } else if (tab === 'srs') {
      const card = reviewQueue[0];
      if (!card) {
        bodyHtml = `
          <div class="panel srs-empty">
            <h3>Все глобальные карточки на сегодня повторены!</h3>
            <p>Выучено слов (SRS ≥ 2): ${learnedCount} / ${vocabBank.length}.</p>
            <button type="button" class="btn-primary" data-act="drill-30">Тренировать 30 случайных слов</button>
          </div>
        `;
      } else {
        bodyHtml = `
          <div class="panel srs-card">
            <span class="badge">ОСТАЛОСЬ В ОЧЕРЕДИ: ${reviewQueue.length} · ${esc(card.lessonLabel || 'Урок ' + card.lesson)}</span>
            <div class="srs-front" lang="et">${esc(card.et)}</div>
            <div class="srs-forms" lang="et">${esc(card.forms || '')}</div>
            <button type="button" class="btn-icon" data-speak="${esc(card.et)}">🔊 Произнести</button>
            ${revealed ? `
              <div class="srs-back">
                <div class="srs-ru">${esc(card.ru)}</div>
                <div class="srs-en">${esc(card.en)}</div>
              </div>
              <div class="srs-grade-row">
                <button type="button" class="btn-danger" data-grade="again">Снова</button>
                <button type="button" class="btn-primary" data-grade="good">Хорошо (+1)</button>
                <button type="button" class="btn-success" data-grade="easy">Легко (+2)</button>
              </div>
            ` : `<button type="button" class="btn-primary" data-act="reveal">Показать перевод</button>`}
          </div>
        `;
      }
    } else if (tab === 'grammar') {
      const q = query.trim().toLowerCase();
      const gRows = grammarBank.filter((g) =>
        !q || g.title.toLowerCase().includes(q) || g.summary.toLowerCase().includes(q) || (g.lessonLabel || '').toLowerCase().includes(q)
      );
      bodyHtml = `
        <div class="vocab-toolbar">
          <input type="search" class="text-input" id="globalSearch" value="${esc(query)}" placeholder="Поиск по ${grammarBank.length} правилам уроков (osastav, ma/da, minevik...)..." />
        </div>
        <div class="grammar-grid">
          ${gRows.slice(0, 100).map((g) => `
            <article class="panel grammar-card">
              <span class="badge">${esc(g.lessonLabel || '')}</span>
              <h3 style="margin-top:8px">${esc(g.title)}</h3>
              <p>${esc(g.summary)}</p>
              <ul class="grammar-examples">
                ${(g.examples || []).map((ex) => `<li><strong lang="et">${esc(ex.et)}</strong> — <span>${esc(ex.ru)}</span></li>`).join('')}
              </ul>
            </article>
          `).join('')}
        </div>
      `;
    } else if (tab === 'codex') {
      const q = query.trim().toLowerCase();
      const cRows = grammarCodex.filter((t) =>
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.summary || '').toLowerCase().includes(q) ||
        (t.examples || []).some((ex) => ex.et.toLowerCase().includes(q) || ex.ru.toLowerCase().includes(q))
      );
      bodyHtml = `
        <div class="vocab-toolbar">
          <input type="search" class="text-input" id="globalSearch" value="${esc(query)}" placeholder="Поиск по ${grammarCodex.length} темам полного кодекса грамматики..." />
        </div>
        <p class="muted" style="margin:0 0 10px">Показано тем: ${cRows.length} из ${grammarCodex.length}</p>
        <div class="grammar-grid">
          ${cRows.map((t) => `
            <article class="panel grammar-card">
              <span class="badge">ТЕМА ${t.num ?? t.number ?? ''} · ${esc(t.level || 'A1–B2')}</span>
              <h3 style="margin-top:8px">${esc(t.title)}</h3>
              ${t.summary ? `<p>${esc(t.summary)}</p>` : ''}
              ${t.audio ? `<div style="margin:8px 0"><div class="muted" style="font-size:0.82rem;margin-bottom:4px">🎧 Аудиоразбор темы${t.audioDuration ? ` (${Math.floor(t.audioDuration / 60)}:${String(t.audioDuration % 60).padStart(2, '0')})` : ''}</div><audio controls preload="none" src="${esc(t.audio)}" style="width:100%;height:34px"></audio></div>` : ''}
              ${(t.tables || []).map((tb) => `
                <details style="margin:8px 0;background:rgba(255,255,255,0.03);padding:8px 10px;border-radius:8px">
                  <summary style="cursor:pointer;font-weight:600">📊 ${esc(tb.title)}</summary>
                  <div style="overflow-x:auto;margin-top:6px">
                    <table style="width:100%;border-collapse:collapse;font-size:0.86rem">
                      ${tb.headers ? `<thead><tr>${tb.headers.map((h) => `<th style="text-align:left;padding:4px 6px;border-bottom:1px solid rgba(255,255,255,0.15)">${esc(h)}</th>`).join('')}</tr></thead>` : ''}
                      <tbody>
                        ${(tb.rows || []).map((r) => `<tr>${r.map((c) => `<td style="padding:4px 6px;border-bottom:1px solid rgba(255,255,255,0.07)">${esc(c)}</td>`).join('')}</tr>`).join('')}
                      </tbody>
                    </table>
                  </div>
                </details>
              `).join('')}
              <ul class="grammar-examples">
                ${(t.examples || []).slice(0, 10).map((ex) => `
                  <li>
                    <button type="button" class="btn-icon" style="padding:2px 6px;margin-right:6px" data-speak="${esc(ex.et)}" title="Озвучить">🔊</button>
                    <strong lang="et">${esc(ex.et)}</strong> — <span>${esc(ex.ru)}</span>
                  </li>
                `).join('')}
              </ul>
            </article>
          `).join('')}
        </div>
      `;
    } else {
      const shown = pRows.slice(0, 120);
      bodyHtml = `
        <div class="vocab-toolbar">
          <input type="search" class="text-input" id="globalSearch" value="${esc(query)}" placeholder="Поиск по ${phrasebook.length} живым фразам (ET / RU)..." />
          <select class="text-input" id="topicFilter" style="max-width:250px">
            <option value="all" ${topicFilter === 'all' ? 'selected' : ''}>Все темы (${phrasebook.length})</option>
            ${phraseTopics.map((tp) => `<option value="${esc(tp)}" ${topicFilter === tp ? 'selected' : ''}>${esc(tp)}</option>`).join('')}
          </select>
          <button type="button" class="btn-primary" data-act="export-phrases">⬇ Anki (.tsv, ${pRows.length} фраз)</button>
        </div>
        <p class="muted" style="margin:0 0 10px">Найдено фраз: ${pRows.length}${pRows.length > shown.length ? ` (показаны первые ${shown.length}; выбери тему или уточни поиск)` : ''}</p>
        <div class="vocab-grid">
          ${shown.map((p) => `
            <article class="vocab-card">
              <div class="vocab-card-top">
                <strong lang="et">${esc(p.et)}</strong>
                <button type="button" class="btn-icon" data-speak="${esc(p.et)}" title="Озвучить">🔊</button>
              </div>
              <div class="vocab-ru">${esc(p.ru)}</div>
              <div class="vocab-en"><span class="srs-pill">${esc(p.topic)}</span></div>
            </article>
          `).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <section class="vocab-shell">
        <div class="sub-tabs">
          <button type="button" class="vn-tab ${tab === 'vocab' ? 'is-active' : ''}" data-tab="vocab">Словарь (${vocabBank.length})</button>
          <button type="button" class="vn-tab ${tab === 'srs' ? 'is-active' : ''}" data-tab="srs">SRS (${dueCount})</button>
          <button type="button" class="vn-tab ${tab === 'grammar' ? 'is-active' : ''}" data-tab="grammar">Правила глав (${grammarBank.length})</button>
          <button type="button" class="vn-tab ${tab === 'codex' ? 'is-active' : ''}" data-tab="codex">Кодекс грамматики (${grammarCodex.length})</button>
          <button type="button" class="vn-tab ${tab === 'phrasebook' ? 'is-active' : ''}" data-tab="phrasebook">Разговорник (${phrasebook.length})</button>
        </div>
        ${bodyHtml}
      </section>
    `;

    root.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => {
        tab = b.dataset.tab;
        query = '';
        if (tab === 'srs') rebuildQueue();
        draw();
      };
    });
    const search = root.querySelector('#globalSearch');
    if (search) {
      search.oninput = () => {
        query = search.value;
        draw();
        const again = root.querySelector('#globalSearch');
        if (again) { again.focus(); again.setSelectionRange(query.length, query.length); }
      };
    }
    const bf = root.querySelector('#bookFilter');
    if (bf) bf.onchange = () => { bookFilter = bf.value; draw(); };
    const tf = root.querySelector('#topicFilter');
    if (tf) tf.onchange = () => { topicFilter = tf.value; draw(); };
    const exp = root.querySelector('[data-act="export-all"]');
    if (exp) exp.onclick = () => downloadAnkiTsv(vRows, `eesti-quest-${bookFilter}-anki.tsv`);
    const expP = root.querySelector('[data-act="export-phrases"]');
    if (expP) expP.onclick = () => downloadAnkiTsv(pRows, 'eesti-quest-phrasebook-anki.tsv');
    root.querySelectorAll('[data-speak]').forEach((b) => { b.onclick = () => speakFallback(b.dataset.speak); });
    const rev = root.querySelector('[data-act="reveal"]');
    if (rev) rev.onclick = () => { revealed = true; playSfx('click'); draw(); };
    const drill = root.querySelector('[data-act="drill-30"]');
    if (drill) drill.onclick = () => {
      reviewQueue = [...vocabBank].sort(() => Math.random() - 0.5).slice(0, 30);
      revealed = false;
      draw();
    };
    root.querySelectorAll('[data-grade]').forEach((b) => {
      b.onclick = () => {
        const q = b.dataset.grade;
        const card = reviewQueue.shift();
        if (!card) return;
        const wasDue = isDue(state, card.id);
        gradeSrs(state, card.id, q);
        if (q === 'again') {
          reviewQueue.push(card);
          playSfx('bad');
        } else {
          // Extra drill rounds on not-yet-due cards are free practice: no XP farming.
          if (wasDue) awardXp(state, q === 'easy' ? 10 : 5, true);
          playSfx('ok');
          onHeaderUpdate();
        }
        revealed = false;
        draw();
      };
    });
  }

  draw();
  return () => {};
}
