import { awardXp, gradeSrs, isDue } from './state.js';
import { playSfx, speakFallback } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function downloadAnkiTsv(vocab, lessonTitle) {
  const lines = vocab.map((v) => {
    const front = `${v.et}${v.forms && v.forms !== v.et ? ` (${v.forms})` : ''}`;
    const back = `${v.ru} / ${v.en}`;
    const tags = `eesti-quest lesson-${v.lesson}`;
    return `${front}\t${back}\t${tags}`;
  });
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/tab-separated-values;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `eesti-quest-${lessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-anki.tsv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderVocab(root, { lesson, state, onHeaderUpdate }) {
  let tab = 'list'; // 'list' | 'srs' | 'grammar'
  let query = '';
  let revealed = false;
  let reviewQueue = [];

  function rebuildQueue() {
    reviewQueue = lesson.vocab.filter((v) => isDue(state, v.id));
    revealed = false;
  }

  function draw() {
    const dueCount = lesson.vocab.filter((v) => isDue(state, v.id)).length;
    const learnedCount = lesson.vocab.filter((v) => (state.srs[v.id]?.box || 0) >= 2).length;

    let contentHtml = '';
    if (tab === 'list') {
      const q = query.trim().toLocaleLowerCase('et');
      const rows = lesson.vocab.filter((v) =>
        !q || v.et.toLocaleLowerCase('et').includes(q) || v.ru.toLowerCase().includes(q) || v.en.toLowerCase().includes(q)
      );
      contentHtml = `
        <div class="vocab-toolbar">
          <input type="search" class="text-input" id="vocabSearch" value="${esc(query)}" placeholder="Поиск по эстонскому, русскому или EN..." />
          <button type="button" class="btn-ghost" data-act="export-anki">⬇ Экспорт в Anki (.tsv)</button>
        </div>
        <div class="vocab-grid">
          ${rows.map((v) => {
            const box = state.srs[v.id]?.box || 0;
            return `
              <article class="vocab-card">
                <div class="vocab-card-top">
                  <strong lang="et">${esc(v.et)}</strong>
                  <button type="button" class="btn-icon" data-speak="${esc(v.et)}" title="Озвучить">🔊</button>
                </div>
                <div class="vocab-forms" lang="et">${esc(v.forms || v.et)}</div>
                <div class="vocab-ru">${esc(v.ru)}</div>
                <div class="vocab-en">${esc(v.en)} · <span class="srs-pill">SRS ${box}/5</span></div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    } else if (tab === 'srs') {
      const card = reviewQueue[0];
      if (!card) {
        contentHtml = `
          <div class="panel srs-empty">
            <h3>Все карточки на сегодня повторены!</h3>
            <p>Выучено слов (уровень SRS ≥ 2): ${learnedCount} / ${lesson.vocab.length}.</p>
            <button type="button" class="btn-primary" data-act="drill-all">Повторить все ${lesson.vocab.length} слов</button>
          </div>
        `;
      } else {
        contentHtml = `
          <div class="panel srs-card">
            <span class="badge">ОСТАЛОСЬ: ${reviewQueue.length}</span>
            <div class="srs-front" lang="et">${esc(card.et)}</div>
            <div class="srs-forms" lang="et">${esc(card.forms || '')}</div>
            <button type="button" class="btn-icon" data-speak="${esc(card.et)}">🔊 Произнести</button>
            ${revealed ? `
              <div class="srs-back">
                <div class="srs-ru">${esc(card.ru)}</div>
                <div class="srs-en">${esc(card.en)}</div>
              </div>
              <div class="srs-grade-row">
                <button type="button" class="btn-danger" data-grade="again">Снова (сегодня)</button>
                <button type="button" class="btn-primary" data-grade="good">Хорошо (+1 шаг)</button>
                <button type="button" class="btn-success" data-grade="easy">Легко (+2 шага)</button>
              </div>
            ` : `
              <button type="button" class="btn-primary" data-act="reveal">Показать перевод</button>
            `}
          </div>
        `;
      }
    } else {
      contentHtml = `
        <div class="grammar-grid">
          ${lesson.grammar.map((g) => `
            <article class="panel grammar-card">
              <h3>${esc(g.title)}</h3>
              <p>${esc(g.summary)}</p>
              <ul class="grammar-examples">
                ${g.examples.map((ex) => `<li><strong lang="et">${esc(ex.et)}</strong> — <span>${esc(ex.ru)}</span></li>`).join('')}
              </ul>
            </article>
          `).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <section class="vocab-shell">
        <div class="sub-tabs">
          <button type="button" class="vn-tab ${tab === 'list' ? 'is-active' : ''}" data-tab="list">Словарь (${lesson.vocab.length})</button>
          <button type="button" class="vn-tab ${tab === 'srs' ? 'is-active' : ''}" data-tab="srs">SRS-тренировка (${dueCount})</button>
          <button type="button" class="vn-tab ${tab === 'grammar' ? 'is-active' : ''}" data-tab="grammar">Грамматика (${lesson.grammar.length})</button>
        </div>
        ${contentHtml}
      </section>
    `;

    root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.onclick = () => {
        tab = btn.dataset.tab;
        if (tab === 'srs') rebuildQueue();
        draw();
      };
    });
    const search = root.querySelector('#vocabSearch');
    if (search) {
      search.oninput = () => {
        query = search.value;
        draw();
        const again = root.querySelector('#vocabSearch');
        if (again) { again.focus(); again.setSelectionRange(query.length, query.length); }
      };
    }
    const exp = root.querySelector('[data-act="export-anki"]');
    if (exp) exp.onclick = () => downloadAnkiTsv(lesson.vocab, lesson.id);

    root.querySelectorAll('[data-speak]').forEach((btn) => {
      btn.onclick = () => speakFallback(btn.dataset.speak);
    });
    const rev = root.querySelector('[data-act="reveal"]');
    if (rev) rev.onclick = () => { revealed = true; playSfx('click'); draw(); };

    const drill = root.querySelector('[data-act="drill-all"]');
    if (drill) drill.onclick = () => { reviewQueue = [...lesson.vocab]; revealed = false; draw(); };

    root.querySelectorAll('[data-grade]').forEach((btn) => {
      btn.onclick = () => {
        const q = btn.dataset.grade;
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
