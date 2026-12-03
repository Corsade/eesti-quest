import { awardXp, isAnswerCorrect, maskSpoilers, saveState } from './state.js';
import { playSfx, speakFallback } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

const ESTONIA_PLACES = [
  {
    id: 'tallinn', name: 'Tallinn', ru: 'Таллин', x: 245, y: 82, group: 'internal',
    kuhu: 'Tallinnasse / Tallinna', kus: 'Tallinnas', kust: 'Tallinnast',
    note: 'Внутренние местные падежи (-sse / -s / -st). Краткий sisseütlev: Tallinna.',
    drill: { q: 'Я еду в Таллин (Kuhu?). Выбери форму:', answer: 'Tallinnasse', accepted: ['Tallinnasse', 'Tallinna'], options: ['Tallinnasse', 'Tallinnale', 'Tallinnas', 'Tallinnast'] }
  },
  {
    id: 'tartu', name: 'Tartu', ru: 'Тарту', x: 425, y: 215, group: 'internal',
    kuhu: 'Tartusse', kus: 'Tartus', kust: 'Tartust',
    note: 'Университетская столица. Внутренние падежи: Tartusse (в), Tartus (в/где), Tartust (из).',
    drill: { q: 'Она учится в Тарту (Kus?).', answer: 'Tartus', options: ['Tartus', 'Tartul', 'Tartusse', 'Tartust'] }
  },
  {
    id: 'parnu', name: 'Pärnu', ru: 'Пярну', x: 225, y: 225, group: 'internal',
    kuhu: 'Pärnusse', kus: 'Pärnus', kust: 'Pärnust',
    note: 'Летняя столица Эстонии: Pärnusse / Pärnus / Pärnust.',
    drill: { q: 'Поезд приходит из Пярну (Kust?).', answer: 'Pärnust', options: ['Pärnust', 'Pärnult', 'Pärnus', 'Pärnusse'] }
  },
  {
    id: 'narva', name: 'Narva', ru: 'Нарва', x: 545, y: 92, group: 'internal',
    kuhu: 'Narva / Narvasse', kus: 'Narvas', kust: 'Narvast',
    note: 'Восточная граница на реке Нарова: Narvas / Narvast / Narva.',
    drill: { q: 'Мы живём в Нарве (Kus?).', answer: 'Narvas', options: ['Narvas', 'Narval', 'Narvast', 'Narvale'] }
  },
  {
    id: 'saaremaa', name: 'Saaremaa', ru: 'Сааремаа (остров)', x: 112, y: 205, group: 'external',
    kuhu: 'Saaremaale', kus: 'Saaremaal', kust: 'Saaremaalt',
    note: 'ВАЖНО! Острова и названия на -maa используют ВНЕШНИЕ падежи (-le / -l / -lt)!',
    drill: { q: 'Летом мы едем на Сааремаа (Kuhu?).', answer: 'Saaremaale', options: ['Saaremaale', 'Saaremaasse', 'Saaremaal', 'Saaremaalt'] }
  },
  {
    id: 'hiiumaa', name: 'Hiiumaa', ru: 'Хийумаа (остров)', x: 115, y: 138, group: 'external',
    kuhu: 'Hiiumaale', kus: 'Hiiumaal', kust: 'Hiiumaalt',
    note: 'Остров Хийумаа: всегда внешнеместные падежи (-le / -l / -lt).',
    drill: { q: 'На Хийумаа тихо и красиво (Kus?).', answer: 'Hiiumaal', options: ['Hiiumaal', 'Hiiumaas', 'Hiiumaale', 'Hiiumaalt'] }
  },
  {
    id: 'lahemaa', name: 'Lahemaa', ru: 'Лахемаа (нацпарк)', x: 355, y: 74, group: 'external',
    kuhu: 'Lahemaale', kus: 'Lahemaal', kust: 'Lahemaalt',
    note: 'Названия на -maa (Lahemaa, Virumaa, Saaremaa) требуют -le / -l / -lt.',
    drill: { q: 'Мы возвращаемся из Лахемаа (Kust?).', answer: 'Lahemaalt', options: ['Lahemaalt', 'Lahemaast', 'Lahemaal', 'Lahemaale'] }
  },
  {
    id: 'haapsalu', name: 'Haapsalu', ru: 'Хаапсалу', x: 175, y: 135, group: 'internal',
    kuhu: 'Haapsalusse / Haapsallu', kus: 'Haapsalus', kust: 'Haapsalust',
    note: 'Приморский курорт: Haapsalus (где), Haapsalust (откуда).',
    drill: { q: 'Он отдыхает в Хаапсалу (Kus?).', answer: 'Haapsalus', options: ['Haapsalus', 'Haapsalul', 'Haapsalust', 'Haapsalule'] }
  },
  {
    id: 'viljandi', name: 'Viljandi', ru: 'Вильянди', x: 325, y: 235, group: 'internal',
    kuhu: 'Viljandisse', kus: 'Viljandis', kust: 'Viljandist',
    note: 'Город фолк-фестиваля: Viljandisse / Viljandis / Viljandist.',
    drill: { q: 'Мы едем на фестиваль в Вильянди (Kuhu?).', answer: 'Viljandisse', options: ['Viljandisse', 'Viljandile', 'Viljandis', 'Viljandist'] }
  }
];

const TRAM_STOPS = [
  { id: 'kopli', name: 'Kopli', lines: ['1', '2'], x: 75, y: 72, kus: 'Koplis', kuhu: 'Koplisse', kust: 'Koplist', ru: 'Копли (конечная трамваев 1 и 2)', task: 'Куда идёт трамвай №1? Sõidan ___ .', answer: 'Koplisse', options: ['Koplisse', 'Koplil', 'Koplist'] },
  { id: 'balti', name: 'Balti jaam', lines: ['1', '2'], x: 185, y: 120, kus: 'Balti jaamas', kuhu: 'Balti jaama', kust: 'Balti jaamast', ru: 'Балтийский вокзал и рынок', task: 'Где вышла свидетельница? Ta läks maha ___ .', answer: 'Balti jaamas', options: ['Balti jaamas', 'Balti jaamal', 'Balti jaamale'] },
  { id: 'viru', name: 'Viru', lines: ['1', '2', '3', '4'], x: 305, y: 155, kus: 'Viru peatuses', kuhu: 'Viru väljakule', kust: 'Viru peatusest', ru: 'Площадь Виру — главный узел всех трамваев', task: 'Куда выходим гулять? Lähme ___ .', answer: 'Viru väljakule', options: ['Viru väljakule', 'Viru väljakusse', 'Viru väljakust'] },
  { id: 'hobujaama', name: 'Hobujaama', lines: ['1', '2', '3', '4'], x: 385, y: 145, kus: 'Hobujaamas', kuhu: 'Hobujaama', kust: 'Hobujaamast', ru: 'Пересадочный узел у центра и порта', task: 'Откуда отправляется трамвай №3? Tramm väljub ___ .', answer: 'Hobujaamast', options: ['Hobujaamast', 'Hobujaamalt', 'Hobujaamas'] },
  { id: 'kadriorg', name: 'Kadriorg', lines: ['1', '3'], x: 525, y: 112, kus: 'Kadriorus', kuhu: 'Kadriorgu', kust: 'Kadriorust', ru: 'Парк и дворец Кадриорг (конечная 1 и 3)', task: 'Весной мы гуляем в Кадриорге (Kus?).', answer: 'Kadriorus', options: ['Kadriorus', 'Kadriorul', 'Kadriorgu'] },
  { id: 'tondi', name: 'Tondi', lines: ['3', '4'], x: 210, y: 245, kus: 'Tondil', kuhu: 'Tondile', kust: 'Tondilt', ru: 'Тонди (конечная 3 и 4 — ВНЕШНИЙ падеж -l!)', task: 'Внимание, исключение! Трамвай идёт на Тонди (Kuhu?).', answer: 'Tondile', options: ['Tondile', 'Tondisse', 'Tondist'] },
  { id: 'lennujaam', name: 'Lennujaam', lines: ['4'], x: 520, y: 235, kus: 'lennujaamas', kuhu: 'lennujaama', kust: 'lennujaamast', ru: 'Таллинский аэропорт (трамвай 4)', task: 'Как сказать «из аэропорта» (Kust?)?', answer: 'lennujaamast', options: ['lennujaamast', 'lennujaamalt', 'lennujaamas'] }
];

export function renderMap(root, { state, onHeaderUpdate }) {
  let subTab = 'estonia'; // 'estonia' | 'tallinn'
  let selectedPlace = ESTONIA_PLACES[0];
  let selectedStop = TRAM_STOPS[2];
  let feedback = null;
  const solvedNow = new Set();
  const wrongNow = new Map();
  // The Kuhu/Kus/Kust table contains the drill answer, so it is revealed only after the point is solved.
  const triad = (key, item, labels) => (state.mapDone[key] ? `
    <div class="case-triad">
      <div><span>${labels[0]}</span><strong lang="et">${esc(item.kuhu)}</strong></div>
      <div><span>${labels[1]}</span><strong lang="et">${esc(item.kus)}</strong></div>
      <div><span>${labels[2]}</span><strong lang="et">${esc(item.kust)}</strong></div>
    </div>` : '<p class="muted" style="font-size:0.86rem">🔒 Таблица форм Kuhu / Kus / Kust откроется после верного ответа в мини-тесте.</p>');
  const optBtn = (attr, key, o, answer, accepted) => {
    const solved = solvedNow.has(key);
    const wrong = wrongNow.get(key)?.has(o);
    const right = solved && isAnswerCorrect(o, accepted || [answer]);
    return `<button type="button" class="choice-btn ${wrong ? 'is-bad' : ''} ${right ? 'is-ok' : ''}" ${attr}="${esc(o)}" ${solved || wrong ? 'disabled' : ''}>${esc(o)}</button>`;
  };

  function answerDrill(key, chosen, expected, accepted) {
    if (state.mapDone[key] && solvedNow.has(key)) return; // already solved in this visit: no repeat grading
    const ok = isAnswerCorrect(chosen, accepted || [expected]);
    if (ok) {
      solvedNow.add(key);
      wrongNow.delete(key);
      playSfx('ok');
      if (!state.mapDone[key]) {
        state.mapDone[key] = true;
        const xp = awardXp(state, 20, true);
        feedback = { ok: true, text: `Точно! +${xp} XP. Отличное чувство местных падежей!` };
      } else {
        feedback = { ok: true, text: 'Верно! Падеж выбран безошибочно.' };
      }
      saveState(state);
      onHeaderUpdate();
    } else {
      playSfx('bad');
      awardXp(state, 0, false);
      onHeaderUpdate();
      wrongNow.set(key, new Set([...(wrongNow.get(key) || []), chosen]));
      feedback = { ok: false, text: 'Не совсем! Подумай: вопрос Kuhu? / Kus? / Kust? и тип места — внутренние (-sse/-s/-st) или внешние (-le/-l/-lt) окончания.' };
    }
    draw();
  }

  function draw() {
    const clearedCount = Object.keys(state.mapDone || {}).length;
    const totalPoints = ESTONIA_PLACES.length + TRAM_STOPS.length;

    root.innerHTML = `
      <section class="map-shell">
        <div class="panel map-header">
          <div>
            <span class="badge">ИНТЕРАКТИВНАЯ КАРТА · ${clearedCount}/${totalPoints} ТОЧЕК</span>
            <h2>Местные падежи Эстонии и трамваи Таллина</h2>
            <p class="muted">Кликай по городам, островам и остановкам трамвая, чтобы тренировать <code>-sse/-s/-st</code> (внутренние) и <code>-le/-l/-lt</code> (внешние).</p>
          </div>
          <div class="sub-tabs">
            <button type="button" class="vn-tab ${subTab === 'estonia' ? 'is-active' : ''}" data-sub="estonia">🗺 Карта Эстонии</button>
            <button type="button" class="vn-tab ${subTab === 'tallinn' ? 'is-active' : ''}" data-sub="tallinn">🚋 Трамваи Таллина</button>
          </div>
        </div>

        ${subTab === 'estonia' ? `
          <div class="map-grid">
            <div class="panel map-canvas-card">
              <svg viewBox="0 0 640 320" class="estonia-svg" role="img" aria-label="Интерактивная карта Эстонии">
                <rect width="640" height="320" rx="12" fill="#0b1528" />
                <path d="M165,98 L245,70 L360,64 L545,82 L568,122 L515,172 L475,260 L375,286 L255,270 L185,222 L160,152 Z" fill="#17294b" stroke="#38a3ff" stroke-width="2" />
                <path d="M75,180 L138,168 L152,222 L95,244 L66,214 Z" fill="#1b3159" stroke="#f59e0b" stroke-width="2" />
                <path d="M88,118 L138,118 L145,152 L96,156 Z" fill="#1b3159" stroke="#f59e0b" stroke-width="2" />
                <text x="24" y="30" fill="#9aa9c4" font-size="12">Синие точки: -sse / -s / -st · Янтарные (острова / -maa): -le / -l / -lt</text>
                ${ESTONIA_PLACES.map((p) => {
                  const done = !!state.mapDone['ee:' + p.id];
                  const active = selectedPlace.id === p.id;
                  const color = done ? '#10b981' : (p.group === 'external' ? '#f59e0b' : '#38a3ff');
                  return `
                    <g class="map-node" data-place="${p.id}" style="cursor:pointer">
                      <circle cx="${p.x}" cy="${p.y}" r="${active ? 11 : 8}" fill="${color}" stroke="#fff" stroke-width="${active ? 3 : 1.5}" />
                      <text x="${p.x + 13}" y="${p.y + 4}" fill="#f4f7fb" font-size="12" font-weight="700">${esc(p.name)}${done ? ' ✓' : ''}</text>
                    </g>
                  `;
                }).join('')}
              </svg>
            </div>

            <div class="panel map-detail">
              <div class="practice-head">
                <span class="badge">${selectedPlace.group === 'external' ? 'ВНЕШНИЕ (-le / -l / -lt)' : 'ВНУТРЕННИЕ (-sse / -s / -st)'}</span>
                ${state.mapDone['ee:' + selectedPlace.id] ? `<button type="button" class="btn-icon" data-speak="${esc(selectedPlace.kuhu)}, ${esc(selectedPlace.kus)}, ${esc(selectedPlace.kust)}">🔊</button>` : ''}
              </div>
              <h3>${esc(selectedPlace.name)} <span class="muted">(${esc(selectedPlace.ru)})</span></h3>
              ${triad('ee:' + selectedPlace.id, selectedPlace, ['Kuhu? (Куда?)', 'Kus? (Где?)', 'Kust? (Откуда?)'])}
              <p class="muted">${esc(state.mapDone['ee:' + selectedPlace.id] ? selectedPlace.note : maskSpoilers(selectedPlace.note, [selectedPlace.drill.answer, ...(selectedPlace.drill.accepted || [])]))}</p>
              <div class="map-drill">
                <strong>Мини-тест:</strong> ${esc(selectedPlace.drill.q)}
                <div class="choice-grid" style="margin-top:10px">
                  ${selectedPlace.drill.options.map((o) => optBtn('data-ee-opt', 'ee:' + selectedPlace.id, o, selectedPlace.drill.answer, selectedPlace.drill.accepted)).join('')}
                </div>
              </div>
              ${feedback ? `<div class="feedback ${feedback.ok ? 'is-ok' : 'is-bad'}">${esc(feedback.text)}</div>` : ''}
            </div>
          </div>
        ` : `
          <div class="map-grid">
            <div class="panel map-canvas-card">
              <svg viewBox="0 0 640 300" class="estonia-svg" role="img" aria-label="Схема трамваев Таллина">
                <rect width="640" height="300" rx="12" fill="#0b1528" />
                <polyline points="75,72 185,120 305,155 385,145 525,112" fill="none" stroke="#38a3ff" stroke-width="5" stroke-linecap="round" />
                <polyline points="210,245 305,155 385,145 520,235" fill="none" stroke="#f59e0b" stroke-width="5" stroke-linecap="round" />
                <text x="24" y="28" fill="#9aa9c4" font-size="12">Синяя ветка: Tramm 1 &amp; 2 (Kopli–Kadriorg) · Янтарная: Tramm 3 &amp; 4 (Tondi–Lennujaam)</text>
                ${TRAM_STOPS.map((s) => {
                  const done = !!state.mapDone['tram:' + s.id];
                  const active = selectedStop.id === s.id;
                  return `
                    <g class="map-node" data-stop="${s.id}" style="cursor:pointer">
                      <circle cx="${s.x}" cy="${s.y}" r="${active ? 11 : 8}" fill="${done ? '#10b981' : '#e11d48'}" stroke="#fff" stroke-width="${active ? 3 : 1.5}" />
                      <text x="${s.x - 16}" y="${s.y - 14}" fill="#f4f7fb" font-size="12" font-weight="700">${esc(s.name)}${done ? ' ✓' : ''}</text>
                    </g>
                  `;
                }).join('')}
              </svg>
            </div>

            <div class="panel map-detail">
              <div class="practice-head">
                <span class="badge">TRAMM ${esc(selectedStop.lines.join(' · '))}</span>
                ${state.mapDone['tram:' + selectedStop.id] ? `<button type="button" class="btn-icon" data-speak="${esc(selectedStop.kuhu)}, ${esc(selectedStop.kus)}, ${esc(selectedStop.kust)}">🔊</button>` : ''}
              </div>
              <h3>${esc(selectedStop.name)}</h3>
              <p class="muted">${esc(selectedStop.ru)}</p>
              ${triad('tram:' + selectedStop.id, selectedStop, ['Kuhu?', 'Kus?', 'Kust?'])}
              <div class="map-drill">
                <strong>Маршрутное задание:</strong> ${esc(selectedStop.task)}
                <div class="choice-grid" style="margin-top:10px">
                  ${selectedStop.options.map((o) => optBtn('data-tram-opt', 'tram:' + selectedStop.id, o, selectedStop.answer)).join('')}
                </div>
              </div>
              ${feedback ? `<div class="feedback ${feedback.ok ? 'is-ok' : 'is-bad'}">${esc(feedback.text)}</div>` : ''}
            </div>
          </div>
        `}
      </section>
    `;

    root.querySelectorAll('[data-sub]').forEach((b) => {
      b.onclick = () => { subTab = b.dataset.sub; feedback = null; draw(); };
    });
    root.querySelectorAll('[data-place]').forEach((g) => {
      g.onclick = () => {
        selectedPlace = ESTONIA_PLACES.find((p) => p.id === g.dataset.place) || selectedPlace;
        feedback = null;
        playSfx('click');
        draw();
      };
    });
    root.querySelectorAll('[data-stop]').forEach((g) => {
      g.onclick = () => {
        selectedStop = TRAM_STOPS.find((s) => s.id === g.dataset.stop) || selectedStop;
        feedback = null;
        playSfx('click');
        draw();
      };
    });
    root.querySelectorAll('[data-ee-opt]').forEach((b) => {
      b.onclick = () => answerDrill('ee:' + selectedPlace.id, b.dataset.eeOpt, selectedPlace.drill.answer, selectedPlace.drill.accepted);
    });
    root.querySelectorAll('[data-tram-opt]').forEach((b) => {
      b.onclick = () => answerDrill('tram:' + selectedStop.id, b.dataset.tramOpt, selectedStop.answer);
    });
    root.querySelectorAll('[data-speak]').forEach((b) => {
      b.onclick = () => speakFallback(b.dataset.speak);
    });
  }

  draw();
  return () => {};
}
