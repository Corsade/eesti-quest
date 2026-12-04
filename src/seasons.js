import { awardXp, currentCalendarSeason, saveState, addStatPoints } from './state.js';
import { playSfx, speakFallback } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

const SEASONS = {
  spring: {
    id: 'spring', name: 'Kevad · Весна', months: 'märts, aprill, mai',
    bg: '/assets/bg/season_spring_kadriorg.png',
    lessons: ['l26-ilm', 'l27-kevad'],
    weather: 'Päike paistab, lumi sulab ja linnud laulavad.',
    weatherRu: 'Светит солнце, тает снег и поют птицы.',
    quiz: { q: 'Как по-эстонски «весной» (Millal?)?', answer: 'kevadel', options: ['kevadel', 'kevades', 'kevadest'] }
  },
  summer: {
    id: 'summer', name: 'Suvi · Лето и Jaanipäev', months: 'juuni, juuli, august',
    bg: '/assets/bg/season_summer_jaanipaev.png',
    lessons: ['l28-suvi'],
    weather: 'Valged ööd! Jaanilaupäeval (23. juunil) tehakse jaanituld.',
    weatherRu: 'Белые ночи! В канун Иванова дня (23 июня) разжигают Иванов костёр (jaanituli).',
    quiz: { q: 'Когда в Эстонии отмечают Jaanipäev?', answer: '24. juunil', options: ['24. juunil', '24. detsembril', '1. mail'] }
  },
  autumn: {
    id: 'autumn', name: 'Sügis · Осень', months: 'september, oktoober, november',
    bg: '/assets/bg/season_autumn_lahemaa.png',
    lessons: ['l29-sugis'],
    weather: 'Sajab vihma, puhub tuul ja puulehed on kuldsed.',
    weatherRu: 'Идёт дождь, дует ветер, а листья на деревьях золотые.',
    quiz: { q: 'Как по-эстонски «осенью» (Millal?)?', answer: 'sügisel', options: ['sügisel', 'sügises', 'sügisele'] }
  },
  winter: {
    id: 'winter', name: 'Talv · Зима и Рождество', months: 'detsember, jaanuar, veebruar',
    bg: '/assets/bg/season_winter_oldtown.png',
    lessons: ['l30-talv'],
    weather: 'Sajab lund, väljas on viis kraadi külma. Häid jõule!',
    weatherRu: 'Идёт снег, на улице пять градусов мороза. С Рождеством!',
    quiz: { q: 'Как сказать «зимой» (Millal?)?', answer: 'talvel', options: ['talvel', 'talves', 'talvele'] }
  }
};

export function renderSeasons(root, { catalog, state, onOpenLesson, onHeaderUpdate }) {
  const realSeason = currentCalendarSeason();
  let feedback = null;
  let solvedNow = false;
  let wrongPicks = new Set();

  function activeId() {
    return state.seasonOverride || realSeason;
  }

  function draw() {
    const s = SEASONS[activeId()] || SEASONS.winter;
    const linkedLessons = catalog.filter((c) => s.lessons.includes(c.id));

    root.innerHTML = `
      <section class="seasons-shell">
        <div class="season-hero" style="background-image:url('${esc(s.bg)}')">
          <div class="season-hero-overlay">
            <span class="badge">СЕЗОННАЯ АРКА (УРОКИ 26–30) · ${state.seasonOverride ? 'ВЫБРАНО ВРУЧНУЮ' : 'ПО КАЛЕНДАРЮ СЕГОДНЯ'}</span>
            <h1>${esc(s.name)}</h1>
            <p class="season-months" lang="et">Kuud: <strong>${esc(s.months)}</strong></p>
            <p class="season-weather" lang="et">${esc(s.weather)} <button type="button" class="btn-icon" data-speak="${esc(s.weather)}">🔊</button></p>
            <p class="muted">${esc(s.weatherRu)}</p>
            <div class="sub-tabs" style="margin-top:14px">
              ${Object.values(SEASONS).map((item) => `
                <button type="button" class="vn-tab ${item.id === s.id ? 'is-active' : ''}" data-set-season="${item.id}">${esc(item.name)}</button>
              `).join('')}
              ${state.seasonOverride ? `<button type="button" class="btn-ghost" data-set-season="auto">Синхр. с календарём (${realSeason})</button>` : ''}
            </div>
          </div>
        </div>

        <div class="seasons-grid">
          <div class="panel">
            <h3>Главы этого сезона</h3>
            <div class="chapter-grid">
              ${linkedLessons.map((item) => `
                <article class="chapter-card">
                  <div class="chapter-body">
                    <div class="chapter-loc">Урок ${item.lessonNumber} · ${esc(item.location)}</div>
                    <h2 lang="et">${esc(item.title)}</h2>
                    <p>${esc(item.subtitle)}</p>
                    <div class="row-actions">
                      <button type="button" class="btn-primary" data-open="${esc(item.id)}">Открыть главу →</button>
                    </div>
                  </div>
                </article>
              `).join('')}
            </div>
          </div>

          <div class="panel">
            <div class="practice-head">
              <span class="badge">СЕЗОННЫЙ БЛИЦ</span>
              ${state.seasonsDone?.[s.id] ? '<span class="chapter-cleared">✓ ПРОЙДЕНО</span>' : ''}
            </div>
            <h3>${esc(s.quiz.q)}</h3>
            <div class="choice-grid" style="margin-top:12px">
              ${s.quiz.options.map((o) => `<button type="button" class="choice-btn ${wrongPicks.has(o) ? 'is-bad' : ''} ${solvedNow && o === s.quiz.answer ? 'is-ok' : ''}" data-sq="${esc(o)}" ${solvedNow || wrongPicks.has(o) ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
            </div>
            ${feedback ? `<div class="feedback ${feedback.ok ? 'is-ok' : 'is-bad'}">${esc(feedback.text)}</div>` : ''}
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll('[data-set-season]').forEach((b) => {
      b.onclick = () => {
        state.seasonOverride = b.dataset.setSeason === 'auto' ? null : b.dataset.setSeason;
        saveState(state);
        feedback = null;
        solvedNow = false;
        wrongPicks = new Set();
        playSfx('click');
        draw();
      };
    });
    root.querySelectorAll('[data-open]').forEach((b) => {
      b.onclick = () => {
        const entry = catalog.find((c) => c.id === b.dataset.open);
        if (entry) onOpenLesson(entry, 'vn');
      };
    });
    root.querySelectorAll('[data-speak]').forEach((b) => {
      b.onclick = () => speakFallback(b.dataset.speak);
    });
    root.querySelectorAll('[data-sq]').forEach((b) => {
      b.onclick = () => {
        if (solvedNow) return;
        const ok = b.dataset.sq === s.quiz.answer;
        if (ok) {
          solvedNow = true;
          playSfx('ok');
          if (!state.seasonsDone) state.seasonsDone = {};
          if (!state.seasonsDone[s.id]) {
            state.seasonsDone[s.id] = true;
            const xp = awardXp(state, 15, true);
            addStatPoints(state, 'culture', 5);
            saveState(state);
            onHeaderUpdate();
            feedback = { ok: true, text: `Верно! +${xp} XP. Отличная сезонная лексика!` };
          } else {
            feedback = { ok: true, text: 'Верно! Сезонный блиц уже пройден (повторно XP не начисляется).' };
          }
        } else {
          playSfx('bad');
          awardXp(state, 0, false);
          onHeaderUpdate();
          wrongPicks.add(b.dataset.sq);
          feedback = { ok: false, text: 'Неа! Подумай ещё — вопрос Millal? (когда?) требует формы на -l.' };
        }
        draw();
      };
    });
  }

  draw();
  return () => {};
}
