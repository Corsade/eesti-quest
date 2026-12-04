import { awardXp, saveState } from './state.js';
import { playSfx } from './audio.js';
import { armGhostClickGuard } from './practice.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

const CHALLENGES = [
  {
    id: 'tm-01', lesson: 'Урок 12–13', vintage: 'Kohv maksab kakskümmend krooni.',
    prompt: 'В Эстонии 90-х цены указывались в эстонских кронах (EEK). Переведи фразу в реалии после 2011 года (евро):',
    options: ['Kohv maksab kolm eurot.', 'Kohv maksab kolm rubla.', 'Kohv maksab kolm marka.'],
    answer: 'Kohv maksab kolm eurot.',
    fact: 'С 1 января 2011 года Эстония перешла с кроны (kroon, EEK) на евро (euro, EUR). После числительных 2+ используется форма eurot.'
  },
  {
    id: 'tm-02', lesson: 'Урок 19', vintage: 'Kas teil on telefonikaart? Ma tahan taksofonist helistada.',
    prompt: 'Герой ищет телефонную карту и таксофон. Как попросить позвонить сегодня?',
    options: ['Kas ma saan mobiiliga helistada?', 'Kas teil on telegramm?', 'Kas siin on faksiaparaat?'],
    answer: 'Kas ma saan mobiiliga helistada?',
    fact: 'В 90-х таксофоны и карточки Eesti Telefon были на каждом углу; сейчас везде mobiil / nutitelefon.'
  },
  {
    id: 'tm-03', lesson: 'Урок 20', vintage: 'Saadan sulle kirja ja ostan postkontorist margi.',
    prompt: 'Как отправить срочное сообщение другу в современной цифровой Эстонии (e-Eesti)?',
    options: ['Saadan sulle e-kirja või sõnumi.', 'Saadan sulle kasseti.', 'Helistan kaugekõnega.'],
    answer: 'Saadan sulle e-kirja või sõnumi.',
    fact: 'Эстония — один из мировых лидеров цифрового государства (e-riik): бумажные письма (kiri, mark) уступили место e-kiri, sõnum и посылочным автоматам (pakiautomaat).'
  },
  {
    id: 'tm-04', lesson: 'Урок 17', vintage: 'Ostan kioskist ühe trammitalongi.',
    prompt: 'В 90-х пассажиры покупали бумажные талончики в киоске. Чем оплачивают проезд в Таллине сейчас?',
    options: ['Kasutan rohelist ühiskaarti või pangakaarti.', 'Ostan ühe krooni eest talongi.', 'Maksan sendiga konduktorile.'],
    answer: 'Kasutan rohelist ühiskaarti või pangakaarti.',
    fact: 'В Таллине давно работают бесконтактная зелёная карта (ühiskaart) и оплата банковской картой у валидатора (validaator).'
  },
  {
    id: 'tm-05', lesson: 'Урок 14', vintage: 'Palun üks tühi helikassett ja filmirull.',
    prompt: 'Покупатель в Kaubamaja просит аудиокассету и фотоплёнку. Что бы он спросил сегодня?',
    options: ['Palun üks mälupulk või akupank.', 'Palun üks videokassett.', 'Palun üks diskett.'],
    answer: 'Palun üks mälupulk või akupank.',
    fact: 'Слова kassett и filmirull — отличные исторические маркеры 90-х; сегодня в отделе электроники ищут mälupulk (флешка) и akupank (пауэрбанк).'
  },
  {
    id: 'tm-06', lesson: 'Урок 23', vintage: 'Korteri üür on 2500 krooni kuus.',
    prompt: 'Аренда квартиры в 90-х стоила 2500 крон. Как правильно назвать современную цену 600 евро в месяц?',
    options: ['Korteri üür on kuussada eurot kuus.', 'Korteri üür on kuussada eurod kuus.', 'Korteri üür on kuussada krooni kuus.'],
    answer: 'Korteri üür on kuussada eurot kuus.',
    fact: 'Запомни правило падежа osastav после числительных > 1: kuussada eurot (не eurod!).'
  }
];

export function renderTimeMachine(root, { state, onHeaderUpdate }) {
  let idx = 0;
  let feedback = null;
  let solvedNow = false;
  let wrongPicks = new Set();

  function draw() {
    const doneCount = Object.keys(state.timeMachineDone || {}).length;
    const item = CHALLENGES[idx];
    const solved = !!state.timeMachineDone?.[item.id];

    root.innerHTML = `
      <section class="tm-shell">
        <div class="panel tm-banner">
          <span class="badge">МАШИНА ВРЕМЕНИ 90-х · ${doneCount}/${CHALLENGES.length}</span>
          <h2>От эстонских крон к e-Eesti</h2>
          <p class="muted">Бонусная арка с атмосферой Эстонии 1990-х: кроны, таксофоны, талоны и кассеты. Обнови реплики до современной Эстонии за бонусный XP!</p>
        </div>

        <div class="panel practice-card">
          <div class="practice-head">
            <span class="badge">АРТЕФАКТ ${idx + 1}/${CHALLENGES.length} · ${esc(item.lesson)}</span>
            ${solved ? '<span class="chapter-cleared">✓ ПРОЙДЕНО</span>' : ''}
          </div>
          <div class="tm-vintage" lang="et">📼 1990s: «${esc(item.vintage)}»</div>
          <h3 class="practice-prompt">${esc(item.prompt)}</h3>
          <div class="choice-grid">
            ${item.options.map((o) => `<button type="button" class="choice-btn ${wrongPicks.has(o) ? 'is-bad' : ''} ${solvedNow && o === item.answer ? 'is-ok' : ''}" data-tm-opt="${esc(o)}" ${solvedNow || wrongPicks.has(o) ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
          </div>
          ${feedback ? `<div class="feedback ${feedback.ok ? 'is-ok' : 'is-bad'}">${esc(feedback.text)}</div>` : ''}
          <div class="row-actions">
            <button type="button" class="btn-ghost" data-act="prev" ${idx === 0 ? 'disabled' : ''}>← Назад</button>
            <button type="button" class="btn-primary" data-act="next" ${idx === CHALLENGES.length - 1 ? 'disabled' : ''}>Следующий артефакт →</button>
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll('[data-tm-opt]').forEach((b) => {
      b.onclick = () => {
        if (solvedNow) return;
        const ok = b.dataset.tmOpt === item.answer;
        if (ok) {
          solvedNow = true;
          playSfx('ok');
          if (!state.timeMachineDone[item.id]) {
            state.timeMachineDone[item.id] = true;
            const xp = awardXp(state, 20, true);
            onHeaderUpdate();
            feedback = { ok: true, text: `Точно! +${xp} XP. ${item.fact}` };
          } else {
            feedback = { ok: true, text: `Верно! ${item.fact}` };
          }
          saveState(state);
        } else {
          playSfx('bad');
          awardXp(state, 0, false);
          onHeaderUpdate();
          wrongPicks.add(b.dataset.tmOpt);
          feedback = { ok: false, text: 'Попробуй другой вариант — ищи современную норму и верный падеж!' };
        }
        draw();
      };
    });
    const prev = root.querySelector('[data-act="prev"]');
    const go = (d) => { idx = Math.max(0, Math.min(CHALLENGES.length - 1, idx + d)); feedback = null; solvedNow = false; wrongPicks = new Set(); draw(); armGhostClickGuard(root); };
    if (prev) prev.onclick = () => go(-1);
    const next = root.querySelector('[data-act="next"]');
    if (next) next.onclick = () => go(1);
  }

  draw();
  return () => {};
}
