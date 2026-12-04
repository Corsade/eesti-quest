import { playSfx, stopSegment, setPlaybackRate, getPlaybackRate, preserveMedia } from './audio.js';
import { armGhostClickGuard } from './practice.js';
import {
  awardXp,
  saveState,
  gradeSrs,
  normalizeEstonian,
  recordMistake,
  recordDailyRaidWin,
  computeSocialLinks,
  localDateKey,
  getRaidBossUnlockStatus,
  maskSpoilers,
  addStatPoints,
  getStatRank,
  useConsumable,
  recordFlawlessBoss,
} from './state.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const RAID_BOSSES = [
  // Act Bosses
  {
    id: 'act1',
    group: 'acts',
    level: 'A1',
    name: 'Страж Ратуши',
    title: 'Босс Акта I · Основы и первые падежи',
    hp: 120,
    atk: 18,
    xp: 90,
    act: 'act1',
    weaknesses: ['лексика', 'падежи'],
    sprites: {
      calm: '/assets/sprites/boss_act1_raekoda.png',
      pressured: '/assets/sprites/boss_act1_raekoda.png',
      desperate: '/assets/sprites/boss_act1_raekoda.png',
    },
    quotes: {
      calm: '«Проверим, помнишь ли ты базовые формы Старого Таллина!»',
      pressured: '«Неплохо... Но в падежах легко оступиться!»',
      desperate: '«Аргх! Ты действительно держишь темп!»',
    },
  },
  {
    id: 'act2',
    group: 'acts',
    level: 'A1',
    name: 'Контролёр Старого Города',
    title: 'Босс Акта II · Город, время и маршруты',
    hp: 135,
    atk: 20,
    xp: 100,
    act: 'act2',
    weaknesses: ['падежи', 'глаголы'],
    sprites: {
      calm: '/assets/sprites/boss_act2_conductor.png?v=3',
      pressured: '/assets/sprites/boss_act2_conductor.png?v=3',
      desperate: '/assets/sprites/boss_act2_conductor.png?v=3',
    },
    quotes: {
      calm: '«Билет на трамвай и правильный падеж Kuhu/Kus/Kust!»',
      pressured: '«Хм, с маршрутами ты справляешься уверенно...»',
      desperate: '«Остановка близко, но я ещё не сдаюсь!»',
    },
  },
  {
    id: 'act3',
    group: 'acts',
    level: 'A1–A2',
    name: 'Архивариус Падежей',
    title: 'Босс Акта III · Повседневность и -ma/-da',
    hp: 145,
    atk: 21,
    xp: 110,
    act: 'act3',
    weaknesses: ['глаголы', 'грамматика'],
    sprites: {
      calm: '/assets/sprites/boss_act3_archivist.png?v=3',
      pressured: '/assets/sprites/boss_act3_archivist.png?v=3',
      desperate: '/assets/sprites/boss_act3_archivist.png?v=3',
    },
    quotes: {
      calm: '«Инфинитивы и прошедшее время рассудят нас.»',
      pressured: '«Точный удар по грамматике!»',
      desperate: '«Мои архивы трещат по швам!»',
    },
  },
  {
    id: 'act4',
    group: 'acts',
    level: 'A2',
    name: 'Хранитель Сезонов',
    title: 'Босс Акта IV · Природа, погода и праздники',
    hp: 150,
    atk: 22,
    xp: 115,
    act: 'act4',
    weaknesses: ['лексика', 'грамматика'],
    sprites: {
      calm: '/assets/sprites/boss_act4_seasons.png?v=3',
      pressured: '/assets/sprites/boss_act4_seasons.png?v=3',
      desperate: '/assets/sprites/boss_act4_seasons.png?v=3',
    },
    quotes: {
      calm: '«От Яанова дня до зимних морозов — выдержишь ли ты все сезоны?»',
      pressured: '«Ветер меняется не в мою пользу!»',
      desperate: '«Ледяной щит вот-вот рухнет!»',
    },
  },
  {
    id: 'act5',
    group: 'acts',
    level: 'A2–B1',
    name: 'Инспектор Речи',
    title: 'Босс Акта V · Живые диалоги и наклонения',
    hp: 165,
    atk: 23,
    xp: 130,
    act: 'act5',
    weaknesses: ['грамматика', 'аудирование'],
    sprites: {
      calm: '/assets/sprites/boss_inspector_raid.png?v=3',
      pressured: '/assets/sprites/boss_inspector_raid.png?v=3',
      desperate: '/assets/sprites/boss_inspector_raid.png?v=3',
    },
    quotes: {
      calm: '«На уровне B1 случайные догадки уже не спасают.»',
      pressured: '«Защита пробита... Прибавим скорость!»',
      desperate: '«Невозможно! Твой эстонский слишком точен!»',
    },
  },
  {
    id: 'act6',
    group: 'acts',
    level: 'B1–B2',
    name: 'Канцлер Таллина',
    title: 'Босс Акта VI · Сложные конструкции B1/B2',
    hp: 180,
    atk: 24,
    xp: 145,
    act: 'act6',
    weaknesses: ['грамматика', 'падежи'],
    sprites: {
      calm: '/assets/sprites/boss_chancellor_raid.png?v=3',
      pressured: '/assets/sprites/boss_chancellor_raid.png?v=3',
      desperate: '/assets/sprites/boss_chancellor_raid.png?v=3',
    },
    quotes: {
      calm: '«Kaudne kõneviis, -mata и -des — посмотрим, готов ли ты.»',
      pressured: '«Достойный соперник!»',
      desperate: '«Печать Канцлера дала трещину!»',
    },
  },
  {
    id: 'act7',
    group: 'acts',
    level: 'B1–B2',
    name: 'Мастер Хроник',
    title: 'Босс Акта VII · Бонусные главы и идиомы',
    hp: 190,
    atk: 25,
    xp: 160,
    act: 'act7',
    weaknesses: ['лексика', 'грамматика'],
    sprites: {
      calm: '/assets/sprites/boss_act7_chronicler.png?v=3',
      pressured: '/assets/sprites/boss_act7_chronicler.png?v=3',
      desperate: '/assets/sprites/boss_act7_chronicler.png?v=3',
    },
    quotes: {
      calm: '«Финальные хроники города проверят каждый оттенок смысла.»',
      pressured: '«Ты читаешь между строк лучше, чем я ожидал.»',
      desperate: '«Последний том вот-вот будет закрыт!»',
    },
  },

  // Topic Bosses
  {
    id: 'topic-cases',
    group: 'topics',
    level: 'A1–B2',
    name: 'Лабиринт 14 Падежей',
    title: 'Тематический босс · Падежи и послелоги',
    hp: 155,
    atk: 22,
    xp: 125,
    topicFilter: 'падежи',
    weaknesses: ['падежи'],
    sprites: {
      calm: '/assets/sprites/boss_topic_cases.png?v=3',
      pressured: '/assets/sprites/boss_topic_cases.png?v=3',
      desperate: '/assets/sprites/boss_topic_cases.png?v=3',
    },
    quotes: {
      calm: '«Sisseütlev, alalütlev, saav — выберись из лабиринта без царапин!»',
      pressured: '«Ты нашёл верный падеж!»',
      desperate: '«Стены лабиринта рассыпаются!»',
    },
  },
  {
    id: 'topic-verbs',
    group: 'topics',
    level: 'A1–B2',
    name: 'Повелитель Глаголов',
    title: 'Тематический босс · -ma/-da, времена и наклонения',
    hp: 155,
    atk: 22,
    xp: 125,
    topicFilter: 'глаголы',
    weaknesses: ['глаголы'],
    sprites: {
      calm: '/assets/sprites/boss_topic_verbs.png?v=3',
      pressured: '/assets/sprites/boss_topic_verbs.png?v=3',
      desperate: '/assets/sprites/boss_topic_verbs.png?v=3',
    },
    quotes: {
      calm: '«Lihtminevik, tingiv, umbisikuline — докажи, что управляешь глаголом!»',
      pressured: '«Сильная связка!»',
      desperate: '«Мои спряжения сломлены!»',
    },
  },
  {
    id: 'topic-listening',
    group: 'topics',
    level: 'B1–B2',
    name: 'Эхо Радиовышки',
    title: 'Тематический босс · Живое аудирование',
    hp: 140,
    atk: 21,
    xp: 135,
    topicFilter: 'аудирование',
    weaknesses: ['аудирование'],
    sprites: {
      calm: '/assets/sprites/boss_topic_radio.png?v=3',
      pressured: '/assets/sprites/boss_topic_radio.png?v=3',
      desperate: '/assets/sprites/boss_topic_radio.png?v=3',
    },
    quotes: {
      calm: '«Слушай внимательно — ответ скрыт в живой речи!»',
      pressured: '«Сигнал чистый — ты слышишь каждое слово!»',
      desperate: '«Передатчик перегружен!»',
    },
  },

  // Final Level Bosses (A1, A2, B1, B2)
  {
    id: 'final-a1',
    group: 'finals',
    level: 'A1',
    name: 'Тень Вируских ворот',
    title: 'Финальный босс уровня A1',
    hp: 160,
    atk: 20,
    xp: 150,
    acts: ['act1', 'act2', 'act3'],
    weaknesses: ['лексика', 'падежи'],
    sprites: {
      calm: '/assets/sprites/boss_final_a1_viru.png?v=3',
      pressured: '/assets/sprites/boss_final_a1_viru.png?v=3',
      desperate: '/assets/sprites/boss_final_a1_viru.png?v=3',
    },
    quotes: {
      calm: '«Только покоривший A1 пройдёт через Вируские ворота!»',
      pressured: '«Твой фундамент крепок!»',
      desperate: '«Ворота открываются перед тобой!»',
    },
  },
  {
    id: 'final-a2',
    group: 'finals',
    level: 'A2',
    name: 'Страж Вышгорода',
    title: 'Финальный босс уровня A2',
    hp: 185,
    atk: 23,
    xp: 175,
    examId: 'exam-a2',
    acts: ['act4', 'act5'],
    weaknesses: ['падежи', 'глаголы'],
    sprites: {
      calm: '/assets/sprites/boss_final_a2_toompea.png?v=3',
      pressured: '/assets/sprites/boss_final_a2_toompea.png?v=3',
      desperate: '/assets/sprites/boss_final_a2_toompea.png?v=3',
    },
    quotes: {
      calm: '«Испытание уровня A2: покажи уверенный эстонский!»',
      pressured: '«Ты почти на вершине Тоомпеа!»',
      desperate: '«Мой щит расколот!»',
    },
  },
  {
    id: 'final-b1',
    group: 'finals',
    level: 'B1',
    name: 'Экзаменатор Департамента',
    title: 'Финальный босс уровня B1',
    hp: 210,
    atk: 25,
    xp: 210,
    examId: 'exam-b1',
    acts: ['act5', 'act6'],
    weaknesses: ['грамматика', 'аудирование'],
    sprites: {
      calm: '/assets/sprites/boss_final_b1_examiner.png',
      pressured: '/assets/sprites/boss_final_b1_examiner.png',
      desperate: '/assets/sprites/boss_final_b1_examiner.png',
    },
    quotes: {
      calm: '«Экзамен B1 — реальный рубеж гражданства и работы. Начнём!»',
      pressured: '«Отличное понимание контекста!»',
      desperate: '«Блестящий результат — экзамен почти сдан!»',
    },
  },
  {
    id: 'final-b2',
    group: 'finals',
    level: 'B2',
    name: 'Верховный Канцлер Эстонии',
    title: 'Финальный босс уровня B2',
    hp: 240,
    atk: 27,
    xp: 260,
    examId: 'exam-b2',
    acts: ['act6', 'act7'],
    weaknesses: ['грамматика', 'лексика', 'аудирование'],
    sprites: {
      calm: '/assets/sprites/boss_final_b2_supreme.png?v=3',
      pressured: '/assets/sprites/boss_final_b2_supreme.png?v=3',
      desperate: '/assets/sprites/boss_final_b2_supreme.png?v=3',
    },
    quotes: {
      calm: '«Высший экзамен B2. Покажи свободное владение языком!»',
      pressured: '«Ты держишься на равных с носителем!»',
      desperate: '«Невероятно... Корона B2 почти твоя!»',
    },
  },
];

const DAILY_BOSS = {
  id: 'daily-mementos',
  group: 'daily',
  level: 'SRS',
  name: 'Тень Мементоса',
  title: 'Ежедневный мини-рейд · Слабые слова и ошибки',
  hp: 130,
  atk: 19,
  xp: 80,
  isDaily: true,
  weaknesses: ['лексика', 'грамматика'],
  sprites: {
    calm: '/assets/sprites/boss_mementos.png?v=3',
    pressured: '/assets/sprites/boss_mementos.png?v=3',
    desperate: '/assets/sprites/boss_mementos.png?v=3',
  },
  quotes: {
    calm: '«Я собрал все твои забытые слова и ошибки. Одолей их за 3 минуты!»',
    pressured: '«Память проясняется!»',
    desperate: '«Слабые места закрыты — ещё один удар!»',
  },
};

/** Options must be unique after normalization and contain the answer exactly once. */
export function hasCleanOptions(options, answer) {
  if (!Array.isArray(options) || options.length < 2) return false;
  const norm = options.map(normalizeEstonian);
  if (norm.some((o) => !o)) return false;
  if (new Set(norm).size !== norm.length) return false;
  return norm.filter((o) => o === normalizeEstonian(answer)).length === 1;
}

/** Pre-answer hint: never reveal the answer (falls back to a generic tip instead of the explanation). */
export function safeHint(hint, answer, fallback = 'Вспомни правило и проверь форму слова.') {
  const h = String(hint || '').trim();
  if (!h) return fallback;
  const masked = maskSpoilers(h, [answer]);
  return masked.replace(/[_…\s.,:;!?()«»"'-]/g, '') ? masked : fallback;
}

function inferTopic(prompt = '', hint = '') {
  const text = `${prompt} ${hint}`.toLowerCase();
  if (/аудир|слуш|запис|реплик|радио|audio/.test(text)) return 'аудирование';
  if (/падеж|kuhu|kus|kust|nimetav|omastav|osastav|partitiiv|sisseütlev|alalütlev|seestütlev|saav|-sse|-st|-le|-lt|-ga|-ta|-ks/.test(text)) return 'падежи';
  if (/глагол|-ma|-da|инфинит|наклонен|minevik|tingiv|kaudne|käsk|-mata|-des|спряж/.test(text)) return 'глаголы';
  if (/перевод|слово|значит|означает|синоним/.test(text)) return 'лексика';
  return 'грамматика';
}

function makeVocabQuestion(word, vocabBank, prefix = 'Как переводится эстонское слово') {
  const ansNorm = normalizeEstonian(word.ru);
  const seenRu = new Set([ansNorm]);
  const distractors = [];
  for (const v of shuffle(vocabBank)) {
    if (distractors.length >= 3) break;
    const n = normalizeEstonian(v.ru);
    if (!n || seenRu.has(n) || v.et === word.et) continue;
    seenRu.add(n);
    distractors.push(v.ru);
  }
  if (distractors.length < 3 || !ansNorm) return null;
  return {
    id: `voc-${word.id || word.et}`,
    kind: 'choice',
    topic: 'лексика',
    srsId: word.id || null,
    prompt: `${prefix} «${word.et}»?`,
    options: shuffle([word.ru, ...distractors]),
    answer: word.ru,
    hint: word.forms ? `Формы: ${word.forms}${word.en ? ` (${word.en})` : ''}` : (word.en ? `EN: ${word.en}` : 'Вспомни контекст слова из урока.'),
    explanation: `${word.et} — ${word.ru}${word.forms ? ` (${word.forms})` : ''}`,
  };
}

export function buildDailyQuestions(state, vocabBank = [], grammarBank = [], count = 8) {
  const out = [];
  const seen = new Set();

  // 1. Recent mistakes first
  for (const m of (state.raidMistakes || []).slice(0, 4)) {
    if (!m.prompt || !m.answer || seen.has(m.prompt)) continue;
    if (hasCleanOptions(m.options, m.answer)) {
      seen.add(m.prompt);
      out.push({
        id: `err-${out.length}`,
        kind: 'choice',
        topic: m.topic || inferTopic(m.prompt, m.hint),
        mistakeKey: m.key,
        prompt: `Работа над ошибкой: ${m.prompt}`,
        options: shuffle(m.options),
        answer: m.answer,
        hint: safeHint(m.hint, m.answer, 'Вспомни правило, где раньше была ошибка.'),
        explanation: m.hint || '',
      });
    }
  }

  // 2. Weak / due SRS words
  const srsEntries = Object.entries(state.srs || {});
  const weakIds = srsEntries
    .filter(([, v]) => v && (v.box === 0 || v.lastQuality === 'again' || (v.due && v.due <= Date.now())))
    .sort((a, b) => (a[1].box || 0) - (b[1].box || 0))
    .map(([id, v]) => ({ id, ...v }));

  const vocabById = new Map(vocabBank.map((v) => [v.id, v]));
  for (const w of weakIds) {
    if (out.length >= count) break;
    const item = vocabById.get(w.id) || (w.et && w.ru ? { id: w.id, et: w.et, ru: w.ru } : null);
    if (!item || seen.has(item.et)) continue;
    const q = makeVocabQuestion(item, vocabBank, 'Слабое слово (SRS) — выбери перевод');
    if (q) {
      seen.add(item.et);
      out.push(q);
    }
  }

  // 3. Fill remaining with shuffled vocab from bank
  if (out.length < count && vocabBank.length >= 4) {
    for (const v of shuffle(vocabBank)) {
      if (out.length >= count) break;
      if (!v.et || !v.ru || seen.has(v.et)) continue;
      const q = makeVocabQuestion(v, vocabBank, 'Повторение словаря — как переводится');
      if (q) {
        seen.add(v.et);
        out.push(q);
      }
    }
  }

  // 4. Grammar fallback if vocabBank was empty
  if (out.length < count && grammarBank.length >= 4) {
    for (const g of shuffle(grammarBank)) {
      if (out.length >= count) break;
      if (!g.title || !g.summary) continue;
      const distractors = shuffle(grammarBank.filter((x) => x.title !== g.title)).slice(0, 3).map((x) => x.title);
      if (distractors.length < 3) continue;
      out.push({
        id: `gr-${out.length}`,
        kind: 'choice',
        topic: 'грамматика',
        prompt: `Какое правило описывает: «${g.summary.slice(0, 120)}»?`,
        options: shuffle([g.title, ...distractors]),
        answer: g.title,
        hint: g.lessonTitle ? `Тема из главы: ${g.lessonTitle}` : 'Вспомни названия правил.',
        explanation: `${g.title}: ${g.summary.slice(0, 140)}`,
      });
    }
  }

  return out.slice(0, count);
}

const lessonCache = new Map();
async function loadLessonsFor(entries) {
  const loaded = [];
  for (const entry of entries) {
    if (lessonCache.has(entry.id)) {
      loaded.push(lessonCache.get(entry.id));
      continue;
    }
    try {
      const res = await fetch(entry.dataPath);
      if (res.ok) {
        const data = await res.json();
        lessonCache.set(entry.id, data);
        loaded.push(data);
      }
    } catch {
      // ignore failed lesson fetch
    }
  }
  return loaded;
}

async function buildBossQuestions(boss, { catalog, vocabBank, grammarBank, examsBank, listeningBank, state }) {
  if (boss.isDaily) {
    return buildDailyQuestions(state, vocabBank, grammarBank, 8);
  }

  const pool = [];

  // Listening boss pulls directly from listeningBank + listening exam questions
  if (boss.topicFilter === 'аудирование') {
    for (const tr of shuffle(listeningBank || [])) {
      for (const q of tr.questions || []) {
        if (!hasCleanOptions(q.options, q.answer)) continue;
        pool.push({
          id: `lst-${tr.id}-${q.id}`,
          kind: 'choice',
          topic: 'аудирование',
          audioUrl: tr.audio,
          audioTitle: tr.title,
          prompt: `🎧 [${tr.title}] ${q.prompt}`,
          options: shuffle(q.options || []),
          answer: q.answer,
          hint: safeHint(q.hint, q.answer, 'Прослушай аудиоотрывок ещё раз на скорости 0.75×.'),
          explanation: q.explanation || `Правильный ответ: ${q.answer}`,
        });
      }
    }
    return shuffle(pool).slice(0, 12);
  }

  // Exam questions for final level bosses
  if (boss.examId && examsBank?.length) {
    const exam = examsBank.find((e) => e.id === boss.examId);
    if (exam) {
      const trackById = new Map((exam.listeningTracks || []).map((t) => [t.id, t]));
      for (const q of exam.questions || []) {
        if (!hasCleanOptions(q.options, q.answer)) continue;
        const isListening = /аудир|kuul/i.test(q.section || '');
        const track = q.trackId ? trackById.get(q.trackId) : null;
        if (isListening && !track) continue; // a listening question without its recording is unanswerable
        const topic = isListening ? 'аудирование' : inferTopic(q.prompt, q.explain);
        pool.push({
          id: `exm-${exam.id}-${q.id}`,
          kind: 'choice',
          topic,
          audioUrl: track?.path,
          audioTitle: track?.title,
          prompt: `[${exam.level} · ${q.section}] ${q.prompt}`,
          options: shuffle(q.options),
          answer: q.answer,
          hint: safeHint('', q.answer, 'Внимательно проверь форму слова и контекст экзамена.'),
          explanation: q.explain || `Правильный ответ: ${q.answer}`,
        });
      }
    }
  }

  // Lesson exercises & boss rounds
  let targetEntries = [];
  if (boss.act) {
    targetEntries = catalog.filter((c) => c.act === boss.act);
  } else if (boss.acts) {
    targetEntries = catalog.filter((c) => boss.acts.includes(c.act));
  } else {
    targetEntries = shuffle(catalog).slice(0, 12);
  }
  const sampleEntries = shuffle(targetEntries).slice(0, 8);
  const lessons = await loadLessonsFor(sampleEntries);

  for (const lesson of lessons) {
    const items = [...(lesson.exercises || []), ...(lesson.boss?.rounds || [])];
    for (const q of items) {
      if (q.kind !== 'choice' || !hasCleanOptions(q.options, q.answer)) continue;
      const topic = inferTopic(q.prompt, q.hint || q.explanation || '');
      if (boss.topicFilter && topic !== boss.topicFilter) continue;
      pool.push({
        id: `ls-${lesson.id}-${q.id}`,
        kind: 'choice',
        topic,
        prompt: q.prompt,
        options: shuffle(q.options),
        answer: q.answer,
        hint: safeHint(q.hint, q.answer, `Глава «${lesson.title}»: проверь грамматическую форму.`),
        explanation: q.explanation || q.hint || `Правильный ответ: ${q.answer}`,
      });
    }
  }

  // Pad with vocab questions so boss always has plenty of rounds (12-16)
  const actVocab = boss.act
    ? vocabBank.filter((v) => v.act === boss.act)
    : boss.acts
      ? vocabBank.filter((v) => boss.acts.includes(v.act))
      : vocabBank;
  const vSource = actVocab.length >= 6 ? actVocab : vocabBank;
  for (const v of shuffle(vSource)) {
    if (pool.length >= 16) break;
    const q = makeVocabQuestion(v, vocabBank);
    if (q) pool.push(q);
  }

  return shuffle(pool).slice(0, 16);
}

export function renderRaids(root, { catalog, vocabBank, grammarBank, examsBank, listeningBank, state, onHeaderUpdate }) {
  stopSegment();
  state.raidsDone ||= {};
  state.raidMistakes ||= [];

  let activeTab = 'raids'; // 'raids' | 'links'
  let activeGroup = 'all'; // 'all' | 'acts' | 'topics' | 'finals'
  let battle = null;
  let audioEl = null;
  let disposed = false;
  let battleSeq = 0;
  /** setTimeout that only fires if the same battle is still on screen (no leaks after retreat/rematch/view switch). */
  const later = (b, fn, ms) => setTimeout(() => { if (!disposed && battle === b) fn(); }, ms);

  function getLinkBonuses() {
    const links = computeSocialLinks(state, catalog);
    const byId = Object.fromEntries(links.map((l) => [l.id, l]));
    return {
      links,
      maxHpBonus: (byId.mare?.rank || 0) * 10,
      grammarMult: 1 + (byId.martin?.rank || 0) * 0.08,
      freeHints: (byId.kati?.rank || 0) >= 1 ? 1 : 0,
      startSpBonus: (byId.kati?.rank || 0) >= 3 ? (byId.kati.rank * 4) : 0,
      vocabMult: 1 + (byId.juri?.rank || 0) * 0.08,
      xpMult: 1 + (byId.lepp?.rank || 0) * 0.06,
      aoaHeal: (byId.lepp?.rank || 0) * 4,
    };
  }

  async function startRaid(boss) {
    if (!boss.isDaily && !getRaidBossUnlockStatus(state, boss, catalog).unlocked) return;
    const seq = ++battleSeq;
    battle = null;
    root.innerHTML = `<section class="panel"><span class="badge">ПОДГОТОВКА РЕЙДА</span><h2>Призываем босса: ${esc(boss.name)}...</h2></section>`;
    const questions = await buildBossQuestions(boss, { catalog, vocabBank, grammarBank, examsBank, listeningBank, state });
    if (disposed || seq !== battleSeq) return; // user left or started another raid while loading
    if (!questions.length) {
      root.innerHTML = `<section class="panel"><h2>Не удалось собрать вопросы для рейда.</h2><button class="btn-primary" data-act="back-hub">Назад</button></section>`;
      root.querySelector('[data-act="back-hub"]').onclick = () => { battle = null; draw(); };
      return;
    }
    const bonuses = getLinkBonuses();
    const cultureHpBonus = (getStatRank(state.stats?.culture || 0).rank - 1) * 10;
    const maxPlayerHp = 100 + bonuses.maxHpBonus + cultureHpBonus;
    battle = {
      boss,
      bonuses,
      questions,
      qIdx: 0,
      bossHp: boss.hp,
      bossMaxHp: boss.hp,
      playerHp: maxPlayerHp,
      playerMaxHp: maxPlayerHp,
      sp: Math.min(100, 30 + bonuses.startSpBonus),
      maxSp: 100,
      streak: 0,
      aoaCharge: 0, // 0..5 -> at 5 triggers All-Out Attack!
      shieldActive: false,
      freeHintsLeft: bonuses.freeHints,
      eliminatedOpts: new Set(),
      hintRevealed: false,
      answered: false,
      lastFeedback: null,
      floatingText: null, // { text, kind }
      shake: false,
      redVignette: false,
      aoaOverlay: false,
      correctCount: 0,
      wrongCount: 0,
      weakHits: 0,
      status: 'fighting', // 'fighting' | 'victory' | 'defeat'
      rewardSummary: null,
    };
    draw();
  }

  function bossPhase(b) {
    const pct = b.bossHp / b.bossMaxHp;
    if (pct > 0.6) return { key: 'calm', label: 'УВЕРЕН', cls: 'is-calm' };
    if (pct > 0.3) return { key: 'pressured', label: 'ПОТРЯСЁН', cls: 'is-pressured' };
    return { key: 'desperate', label: 'В ЯРОСТИ', cls: 'is-desperate' };
  }

  function triggerFx({ floatingText = null, shake = false, redVignette = false, aoaOverlay = false }) {
    if (!battle) return;
    battle.floatingText = floatingText;
    battle.shake = shake;
    battle.redVignette = redVignette;
    battle.aoaOverlay = aoaOverlay;
    draw();
    later(battle, () => {
      battle.shake = false;
      battle.redVignette = false;
      if (aoaOverlay) battle.aoaOverlay = false;
      const arena = root.querySelector('.raid-arena');
      if (arena) arena.classList.remove('raid-shake', 'raid-vignette-hit');
      const ov = root.querySelector('.aoa-overlay');
      if (ov) ov.remove();
    }, aoaOverlay ? 1450 : 650);
  }

  function finishVictory() {
    if (!battle || battle.status !== 'finishing') return; // exactly one reward per battle
    battle.status = 'victory';
    const b = battle.boss;
    const repeatToday = b.isDaily && state.dailyRaid?.lastDate === localDateKey();
    const repeatBoss = !b.isDaily && Boolean(state.raidsDone[b.id]);
    const baseXp = b.isDaily
      ? b.xp + ((state.dailyRaid?.streak || 0) * 10)
      : b.xp;
    // Rematches stay rewarding but cannot out-earn new content: 30% for a beaten boss, 25% for a repeat daily.
    const mult = repeatToday ? 0.25 : repeatBoss ? 0.3 : 1;
    const finalXp = Math.round(baseXp * battle.bonuses.xpMult * mult);
    const gained = awardXp(state, finalXp, true, { stat: 'grammar' });
    if (battle.playerHp >= battle.playerMaxHp) recordFlawlessBoss(state);
    addStatPoints(state, 'grammar', 6);
    addStatPoints(state, 'culture', 4);

    let dailyRes = null;
    if (b.isDaily) {
      dailyRes = recordDailyRaidWin(state);
    } else {
      state.raidsDone[b.id] = {
        ts: Date.now(),
        correct: battle.correctCount,
        wrong: battle.wrongCount,
        weakHits: battle.weakHits,
      };
      saveState(state);
    }
    battle.rewardSummary = { gained, dailyRes, repeat: repeatToday || repeatBoss };
    playSfx('allout');
    onHeaderUpdate();
    draw();
  }

  function handleAnswer(chosenOpt) {
    if (!battle || battle.answered || battle.status !== 'fighting') return;
    const q = battle.questions[battle.qIdx];
    const ok = normalizeEstonian(chosenOpt) === normalizeEstonian(q.answer);
    battle.answered = true;

    if (ok) {
      battle.correctCount += 1;
      battle.streak += 1;
      battle.aoaCharge = Math.min(5, battle.aoaCharge + 1);

      const isWeak = battle.boss.weaknesses.includes(q.topic);
      const isCrit = battle.streak >= 3;
      let dmg = 24;
      if (isWeak) {
        dmg = Math.round(dmg * 1.6);
        battle.weakHits += 1;
      }
      if (isCrit) dmg = Math.round(dmg * 1.2);
      if (q.topic === 'падежи' || q.topic === 'глаголы' || q.topic === 'грамматика') {
        dmg = Math.round(dmg * battle.bonuses.grammarMult);
      } else if (q.topic === 'лексика') {
        dmg = Math.round(dmg * battle.bonuses.vocabMult);
      }

      const spGain = isWeak ? 25 : isCrit ? 20 : 15;
      battle.sp = Math.min(battle.maxSp, battle.sp + spGain);

      // SRS / Mistake mastery in Daily Mementos
      if (q.srsId) gradeSrs(state, q.srsId, 'good');
      if (q.mistakeKey && state.raidMistakes?.length) {
        state.raidMistakes = state.raidMistakes.filter((m) => m.key !== q.mistakeKey);
        saveState(state);
      }

      // Check All-Out Attack at 5 consecutive hits!
      let aoaTriggered = false;
      let aoaDmg = 0;
      if (battle.aoaCharge >= 5) {
        aoaTriggered = true;
        battle.aoaCharge = 0;
        aoaDmg = Math.round(48 * battle.bonuses.vocabMult);
        dmg += aoaDmg;
        if (battle.bonuses.aoaHeal > 0) {
          battle.playerHp = Math.min(battle.playerMaxHp, battle.playerHp + battle.bonuses.aoaHeal);
        }
      }

      battle.bossHp = Math.max(0, battle.bossHp - dmg);
      playSfx(aoaTriggered ? 'allout' : isWeak ? 'weak' : 'ok');

      const tag = aoaTriggered
        ? `⚡ ALL-OUT ATTACK! −${dmg} HP`
        : isWeak
          ? `💥 WEAK! −${dmg} HP (+${spGain} SP)`
          : isCrit
            ? `✨ CRIT! −${dmg} HP (+${spGain} SP)`
            : `−${dmg} HP (+${spGain} SP)`;

      battle.lastFeedback = {
        ok: true,
        headline: tag,
        text: q.explanation || `Точно! Ответ: ${q.answer}`,
      };

      if (battle.bossHp <= 0) {
        battle.status = 'finishing'; // locks answers, skills and the next-turn button
        const b = battle;
        triggerFx({
          floatingText: { text: tag, kind: aoaTriggered ? 'aoa' : isWeak ? 'weak' : 'hit' },
          shake: true,
          aoaOverlay: aoaTriggered,
        });
        later(b, finishVictory, aoaTriggered ? 1300 : 650);
        return;
      }

      triggerFx({
        floatingText: { text: tag, kind: aoaTriggered ? 'aoa' : isWeak ? 'weak' : 'hit' },
        shake: true,
        aoaOverlay: aoaTriggered,
      });
    } else {
      battle.wrongCount += 1;
      battle.streak = 0;
      battle.aoaCharge = 0;
      recordMistake(state, q);
      if (q.srsId) gradeSrs(state, q.srsId, 'again');

      const rawExtra = (q.explanation || q.hint || '').trim();
      const isRedundant = !rawExtra
        || rawExtra.toLowerCase() === `правильный ответ: ${String(q.answer || '').toLowerCase()}`
        || rawExtra.toLowerCase() === String(q.answer || '').toLowerCase();
      const wrongText = isRedundant ? `Верный ответ: ${q.answer}` : `Верный ответ: ${q.answer}. ${rawExtra}`;

      if (battle.shieldActive) {
        battle.shieldActive = false;
        playSfx('shield');
        battle.lastFeedback = {
          ok: false,
          headline: '🛡 ЩИТ ПОГЛОТИЛ КОНТРАТАКУ!',
          text: wrongText,
        };
        triggerFx({ floatingText: { text: 'BLOCKED!', kind: 'shield' }, shake: false });
      } else {
        const dmg = battle.boss.atk;
        battle.playerHp = Math.max(0, battle.playerHp - dmg);
        playSfx('bad');
        battle.lastFeedback = {
          ok: false,
          headline: `💢 КОНТРАТАКА БОССА: −${dmg} HP`,
          text: wrongText,
        };
        if (battle.playerHp <= 0) {
          battle.status = 'defeat';
          triggerFx({ floatingText: { text: `−${dmg} HP`, kind: 'dmg' }, shake: true, redVignette: true });
          return;
        }
        triggerFx({ floatingText: { text: `−${dmg} HP`, kind: 'dmg' }, shake: true, redVignette: true });
      }
    }
  }

  function useSkill(skillId) {
    if (!battle || battle.answered || battle.status !== 'fighting') return;
    const q = battle.questions[battle.qIdx];

    if (skillId === 'fifty') {
      if (battle.sp < 20 || battle.eliminatedOpts.size > 0 || (q.options || []).length < 4) return;
      battle.sp -= 20;
      const wrongs = shuffle(q.options.filter((o) => normalizeEstonian(o) !== normalizeEstonian(q.answer))).slice(0, 2);
      wrongs.forEach((w) => battle.eliminatedOpts.add(w));
      playSfx('skill');
      triggerFx({ floatingText: { text: '50/50!', kind: 'skill' } });
    } else if (skillId === 'hint') {
      if (battle.hintRevealed) return;
      const isFree = battle.freeHintsLeft > 0;
      if (!isFree && battle.sp < 15) return;
      if (isFree) battle.freeHintsLeft -= 1;
      else battle.sp -= 15;
      battle.hintRevealed = true;
      playSfx('skill');
      triggerFx({ floatingText: { text: isFree ? 'ПОДСКАЗКА КАТИ!' : 'АНАЛИЗ!', kind: 'skill' } });
    } else if (skillId === 'shield') {
      if (battle.shieldActive || battle.sp < 25) return;
      battle.sp -= 25;
      battle.shieldActive = true;
      playSfx('shield');
      triggerFx({ floatingText: { text: '🛡 ЩИТ АКТИВЕН', kind: 'shield' } });
    } else if (skillId === 'heal') {
      if (battle.sp < 30 || battle.playerHp >= battle.playerMaxHp) return;
      battle.sp -= 30;
      const healed = Math.min(35, battle.playerMaxHp - battle.playerHp);
      battle.playerHp += healed;
      playSfx('skill');
      triggerFx({ floatingText: { text: `+${healed} HP`, kind: 'heal' } });
    }
  }

  function useBagItem(itemId) {
    if (!battle || battle.answered || battle.status !== 'fighting') return;
    const q = battle.questions[battle.qIdx];
    if (itemId === 'coffee') {
      if (battle.playerHp >= battle.playerMaxHp || !useConsumable(state, 'coffee')) return;
      const healed = Math.min(35, battle.playerMaxHp - battle.playerHp);
      battle.playerHp += healed;
      playSfx('skill');
      onHeaderUpdate();
      triggerFx({ floatingText: { text: `☕ +${healed} HP`, kind: 'heal' } });
    } else if (itemId === 'fifty') {
      if (battle.eliminatedOpts.size > 0 || (q.options || []).length < 4 || !useConsumable(state, 'fifty')) return;
      const wrongs = shuffle(q.options.filter((o) => normalizeEstonian(o) !== normalizeEstonian(q.answer))).slice(0, 2);
      wrongs.forEach((w) => battle.eliminatedOpts.add(w));
      playSfx('skill');
      onHeaderUpdate();
      triggerFx({ floatingText: { text: '✂️ 50/50!', kind: 'skill' } });
    } else if (itemId === 'comboShield') {
      if (battle.shieldActive || !useConsumable(state, 'comboShield')) return;
      battle.shieldActive = true;
      playSfx('shield');
      onHeaderUpdate();
      triggerFx({ floatingText: { text: '🛡 ЩИТ ИЗ СУМКИ', kind: 'shield' } });
    }
  }

  function nextTurn() {
    if (!battle || battle.status !== 'fighting' || !battle.answered) return;
    stopSegment();
    if (audioEl) { audioEl.pause(); audioEl = null; }
    battle.qIdx += 1;
    if (battle.qIdx >= battle.questions.length) {
      // Recycle questions shuffled if boss still stands
      battle.questions = shuffle(battle.questions);
      battle.qIdx = 0;
    }
    battle.answered = false;
    battle.eliminatedOpts = new Set();
    battle.hintRevealed = false;
    battle.lastFeedback = null;
    battle.floatingText = null;
    draw();
    armGhostClickGuard(root);
  }

  function drawBattle() {
    const b = battle;
    if (b.status === 'victory') {
      const r = b.rewardSummary || {};
      root.innerHTML = `
        <section class="panel victory-panel raid-victory">
          <img class="victory-sprite" src="/assets/sprites/mare_happy.png" alt="Victory" />
          <div class="victory-copy">
            <span class="badge">★ РЕЙД ЗАВЕРШЁН · VICTORY</span>
            <h2>${esc(b.boss.name)} повержен!</h2>
            <p>Точных ударов: <strong>${b.correctCount}</strong> · Промахов: <strong>${b.wrongCount}</strong> · Попаданий по слабостям (WEAK!): <strong>${b.weakHits}</strong></p>
            <p>Награда: <strong>+${r.gained || 0} XP</strong>${r.repeat ? ' <span class="muted">(повторная победа — сниженная награда)</span>' : ''}${r.dailyRes ? ` · 🔥 Серия дней (стрик): <strong>${r.dailyRes.streak}</strong> (рекорд: ${r.dailyRes.bestStreak})` : ''}</p>
            <div class="row-actions">
              <button type="button" class="btn-primary" data-act="back-hub">← К списку рейдов</button>
              <button type="button" class="btn-ghost" data-act="rematch">Сразиться снова</button>
            </div>
          </div>
        </section>
      `;
      root.querySelector('[data-act="back-hub"]').onclick = () => { battle = null; draw(); };
      root.querySelector('[data-act="rematch"]').onclick = () => startRaid(b.boss);
      return;
    }

    if (b.status === 'defeat') {
      root.innerHTML = `
        <section class="panel victory-panel is-defeat">
          <img class="victory-sprite" src="/assets/sprites/mascot_strict.png" alt="Defeat" />
          <div class="victory-copy">
            <span class="badge badge-danger">HP = 0 · ПОРАЖЕНИЕ</span>
            <h2>${esc(b.boss.name)} выстоял!</h2>
            <p>Ошибки сохранены в Мементос — их можно отработать в ежедневном рейде. Прокачай Social Links за главы и вернись сильнее!</p>
            <div class="row-actions">
              <button type="button" class="btn-primary" data-act="rematch">Реванш!</button>
              <button type="button" class="btn-ghost" data-act="back-hub">← К списку рейдов</button>
            </div>
          </div>
        </section>
      `;
      root.querySelector('[data-act="rematch"]').onclick = () => startRaid(b.boss);
      root.querySelector('[data-act="back-hub"]').onclick = () => { battle = null; draw(); };
      return;
    }

    const q = b.questions[b.qIdx];
    const locked = b.answered || b.status !== 'fighting';
    const phase = bossPhase(b);
    const bossPct = Math.max(0, Math.round((b.bossHp / b.bossMaxHp) * 100));
    const playerPct = Math.max(0, Math.round((b.playerHp / b.playerMaxHp) * 100));
    const spPct = Math.max(0, Math.round((b.sp / b.maxSp) * 100));
    const isWeakTopic = b.boss.weaknesses.includes(q.topic);
    const curRate = getPlaybackRate();

    root.innerHTML = `
      <section class="raid-arena ${b.shake ? 'raid-shake' : ''} ${b.redVignette ? 'raid-vignette-hit' : ''}">
        ${b.aoaOverlay ? `
          <div class="aoa-overlay">
            <div class="aoa-banner">⚡ ALL-OUT ATTACK! ⚡</div>
          </div>
        ` : ''}

        <div class="raid-top-bar">
          <button type="button" class="btn-ghost" data-act="back-hub">← Отступить</button>
          <div class="raid-aoa-gauge" title="5 правильных ответов подряд активируют All-Out Attack!">
            <span>ALL-OUT</span>
            <div class="aoa-pips">
              ${[0, 1, 2, 3, 4].map((i) => `<span class="aoa-pip ${i < b.aoaCharge ? 'is-lit' : ''}"></span>`).join('')}
            </div>
            <strong>${b.aoaCharge}/5</strong>
          </div>
          ${b.streak >= 2 ? `<span class="combo-badge">🔥 ${b.streak}× СЕРИЯ</span>` : `<span class="badge">${esc(b.boss.level)}</span>`}
        </div>

        <div class="raid-boss-stage ${phase.cls}">
          <div class="raid-boss-sprite-wrap">
            <img class="raid-boss-sprite" src="${esc(b.boss.sprites[phase.key])}" alt="${esc(b.boss.name)}" />
            ${b.floatingText ? `<div class="raid-float is-${esc(b.floatingText.kind)}">${esc(b.floatingText.text)}</div>` : ''}
          </div>
          <div class="raid-boss-info">
            <div class="raid-boss-head">
              <div>
                <span class="badge badge-danger">${esc(phase.label)}</span>
                <h2>${esc(b.boss.name)}</h2>
              </div>
              <div class="raid-weak-tags">
                ${b.boss.weaknesses.map((w) => `<span class="weak-pill">WEAK: ${esc(w)}</span>`).join('')}
              </div>
            </div>
            <p class="raid-quote">${esc(b.boss.quotes[phase.key])}</p>

            <div class="hp-bars">
              <div class="hp-row">
                <span>БОСС HP</span>
                <div class="hp-track"><div class="hp-fill is-boss" style="width:${bossPct}%"></div></div>
                <b>${b.bossHp}/${b.bossMaxHp}</b>
              </div>
              <div class="hp-row">
                <span>ТВОЁ HP</span>
                <div class="hp-track"><div class="hp-fill is-player" style="width:${playerPct}%"></div></div>
                <b>${b.playerHp}/${b.playerMaxHp}</b>
              </div>
              <div class="hp-row">
                <span>ЭНЕРГИЯ SP</span>
                <div class="hp-track"><div class="hp-fill is-sp" style="width:${spPct}%"></div></div>
                <b>${b.sp}/${b.maxSp}</b>
              </div>
            </div>
          </div>
        </div>

        <div class="raid-skills-bar">
          <button type="button" class="skill-btn" data-skill="fifty" ${locked || b.sp < 20 || b.eliminatedOpts.size > 0 || (q.options || []).length < 4 ? 'disabled' : ''}>
            ✂️ 50/50 <small>20 SP</small>
          </button>
          <button type="button" class="skill-btn" data-skill="hint" ${locked || b.hintRevealed || (b.freeHintsLeft <= 0 && b.sp < 15) ? 'disabled' : ''}>
            💡 Подсказка <small>${b.freeHintsLeft > 0 ? 'БЕСПЛАТНО (Кати)' : '15 SP'}</small>
          </button>
          <button type="button" class="skill-btn ${b.shieldActive ? 'is-active' : ''}" data-skill="shield" ${locked || b.shieldActive || b.sp < 25 ? 'disabled' : ''}>
            🛡 ${b.shieldActive ? 'Щит активен' : 'Щит (1 ошибка)'} <small>25 SP</small>
          </button>
          <button type="button" class="skill-btn" data-skill="heal" ${locked || b.sp < 30 || b.playerHp >= b.playerMaxHp ? 'disabled' : ''}>
            💚 Лечение +35 HP <small>30 SP</small>
          </button>
        </div>

        ${(() => {
          const inv = state.inventory || {};
          const hasBag = (inv.coffee || 0) > 0 || (inv.fifty || 0) > 0 || (inv.comboShield || 0) > 0;
          if (!hasBag) return '';
          return `
            <div class="consumables-bar">
              <span class="muted" style="font-size:0.78rem;font-weight:700">🎒 РАСХОДНИКИ:</span>
              <button type="button" class="bag-btn" data-raid-bag="coffee" ${locked || (inv.coffee || 0) <= 0 || b.playerHp >= b.playerMaxHp ? 'disabled' : ''}>☕ Кофе +35 HP (${inv.coffee || 0})</button>
              <button type="button" class="bag-btn" data-raid-bag="fifty" ${locked || (inv.fifty || 0) <= 0 || b.eliminatedOpts.size > 0 || (q.options || []).length < 4 ? 'disabled' : ''}>✂️ 50/50 (${inv.fifty || 0})</button>
              <button type="button" class="bag-btn" data-raid-bag="comboShield" ${locked || (inv.comboShield || 0) <= 0 || b.shieldActive ? 'disabled' : ''}>🛡 Щит (${inv.comboShield || 0})</button>
            </div>
          `;
        })()}

        <div class="panel raid-question-card">
          <div class="practice-head">
            <span class="badge">ХОД ${b.qIdx + 1} · ТЕМА: ${esc(q.topic.toUpperCase())}</span>
            ${isWeakTopic ? '<span class="weak-pill is-live">⚡ УДАР ПО СЛАБОСТИ (WEAK!)</span>' : ''}
          </div>
          <h3 class="practice-prompt">${esc(q.prompt)}</h3>

          ${q.audioUrl ? `
            <div class="row-actions" style="align-items:center;margin-bottom:12px">
              <audio id="raidAudio" controls preload="metadata" data-media-key="raid-${esc(q.id)}" src="${esc(q.audioUrl)}" style="flex:1;min-width:220px"></audio>
              <button type="button" class="btn-ghost" data-act="raid-replay">🔁 −5с</button>
              <div class="speed-group">
                ${[0.75, 1].map((r) => `<button type="button" class="speed-btn ${Math.abs(curRate - r) < 0.05 ? 'is-on' : ''}" data-rate="${r}">${r}×</button>`).join('')}
              </div>
            </div>
          ` : ''}

          ${b.hintRevealed ? `<div class="vn-grammar-note" style="margin:0 0 12px">💡 <strong>Подсказка:</strong> ${esc(q.hint || 'Проверь форму и контекст.')}</div>` : ''}

          <div class="choice-grid">
            ${(q.options || []).map((opt, i) => {
              const hidden = b.eliminatedOpts.has(opt);
              let cls = 'choice-btn';
              if (b.answered) {
                if (normalizeEstonian(opt) === normalizeEstonian(q.answer)) cls += ' is-ok';
              }
              return `<button type="button" class="${cls}" data-opt="${i}" ${locked || hidden ? 'disabled' : ''} style="${hidden ? 'opacity:0.22;text-decoration:line-through' : ''}">${esc(opt)}</button>`;
            }).join('')}
          </div>

          ${b.lastFeedback ? `
            <div class="feedback ${b.lastFeedback.ok ? 'is-ok' : 'is-bad'}">
              <strong>${esc(b.lastFeedback.headline)}</strong><br/>
              <span>${esc(b.lastFeedback.text)}</span>
            </div>
            ${b.status === 'fighting' ? `<div class="row-actions" style="margin-top:12px">
              <button type="button" class="btn-primary" data-act="next-turn">Следующий ход →</button>
            </div>` : ''}
          ` : ''}
        </div>
      </section>
    `;

    root.querySelector('[data-act="back-hub"]').onclick = () => {
      stopSegment();
      if (audioEl) { audioEl.pause(); audioEl = null; }
      battle = null;
      battleSeq += 1;
      draw();
    };
    root.querySelectorAll('[data-skill]').forEach((btn) => {
      btn.onclick = () => useSkill(btn.dataset.skill);
    });
    root.querySelectorAll('[data-raid-bag]').forEach((btn) => {
      btn.onclick = () => useBagItem(btn.dataset.raidBag);
    });
    root.querySelectorAll('[data-opt]').forEach((btn) => {
      btn.onclick = () => handleAnswer(q.options[Number(btn.dataset.opt)]);
    });
    const nextBtn = root.querySelector('[data-act="next-turn"]');
    if (nextBtn) nextBtn.onclick = nextTurn;

    audioEl = root.querySelector('#raidAudio');
    if (audioEl) {
      audioEl.playbackRate = curRate;
      const rep = root.querySelector('[data-act="raid-replay"]');
      if (rep) rep.onclick = () => { audioEl.currentTime = Math.max(0, audioEl.currentTime - 5); audioEl.play().catch(() => {}); };
      root.querySelectorAll('[data-rate]').forEach((btn) => {
        btn.onclick = () => {
          const r = setPlaybackRate(Number(btn.dataset.rate));
          audioEl.playbackRate = r;
          root.querySelectorAll('[data-rate]').forEach((x) => x.classList.toggle('is-on', x === btn));
        };
      });
    }
  }

  function drawHub() {
    const { links, maxHpBonus, grammarMult, freeHints, startSpBonus, vocabMult, xpMult } = getLinkBonuses();
    const daily = state.dailyRaid || { streak: 0, bestStreak: 0, lastDate: null, totalCleared: 0 };
    const today = localDateKey();
    const clearedToday = daily.lastDate === today;
    const weakCount = Object.values(state.srs || {}).filter((v) => v && (v.box === 0 || v.lastQuality === 'again')).length;
    const mistakeCount = (state.raidMistakes || []).length;
    const clearedBosses = Object.keys(state.raidsDone || {}).length;

    const visibleBosses = activeGroup === 'all'
      ? RAID_BOSSES
      : RAID_BOSSES.filter((b) => b.group === activeGroup);

    root.innerHTML = `
      <section class="raid-hub">
        <div class="panel raid-mementos-hero">
          <div class="raid-mementos-copy">
            <span class="badge badge-danger">⚡ MEMENTOS · ЕЖЕДНЕВНЫЙ МИНИ-РЕЙД (3–5 МИН)</span>
            <h2>Тень Мементоса ${clearedToday ? '· ✓ ПРОЙДЕН СЕГОДНЯ' : ''}</h2>
            <p class="muted">Автоматически собирает твои слабые слова из SRS (${weakCount}) и недавние ошибки (${mistakeCount}) в быстрый 8-раундовый рейд. Закрывай каждый день, чтобы растить стрик и награду XP!</p>
            <div class="row-actions" style="align-items:center">
              <button type="button" class="btn-primary" data-act="start-daily">${clearedToday ? 'Повторить Дейлик →' : '⚔️ В бой: Дейлик дня →'}</button>
              <span class="combo-badge">🔥 Стрик: ${daily.streak || 0} дн.</span>
              <span class="badge">Рекорд: ${daily.bestStreak || 0} · Всего: ${daily.totalCleared || 0}</span>
            </div>
          </div>
          <img class="raid-hero-sprite" src="/assets/sprites/boss_mementos.png?v=3" alt="Тень Мементоса" />
        </div>

        <div class="sub-tabs" role="tablist">
          <button type="button" class="vn-tab ${activeTab === 'raids' ? 'is-active' : ''}" data-tab="raids">⚔️ Рейды на боссов (${clearedBosses}/${RAID_BOSSES.length})</button>
          <button type="button" class="vn-tab ${activeTab === 'links' ? 'is-active' : ''}" data-tab="links">🤝 Social Links (Связи · 5 персонажей)</button>
        </div>

        ${activeTab === 'links' ? `
          <div class="panel" style="margin-bottom:14px">
            <span class="badge">АКТИВНЫЕ БОНУСЫ В РЕЙДАХ</span>
            <p style="margin:8px 0 0">
              Max HP: <strong>${100 + maxHpBonus}</strong> (+${maxHpBonus}) ·
              Стартовый SP: <strong>${30 + startSpBonus}</strong> ·
              Бесплатных подсказок: <strong>${freeHints}</strong> ·
              Урон грамматики: <strong>${Math.round(grammarMult * 100)}%</strong> ·
              Урон лексики / All-Out: <strong>${Math.round(vocabMult * 100)}%</strong> ·
              Бонус XP: <strong>${Math.round(xpMult * 100)}%</strong>
            </p>
          </div>
          <div class="sl-grid">
            ${links.map((l) => `
              <article class="panel sl-card">
                <img class="sl-sprite" src="${esc(l.sprite)}" alt="${esc(l.name)}" />
                <div class="sl-body">
                  <div class="sl-head">
                    <strong>${esc(l.name)}</strong>
                    <span class="badge">RANK ${l.rank}/5</span>
                  </div>
                  <div class="muted" style="font-size:0.84rem">${esc(l.arcana)}</div>
                  <div class="hp-track" style="margin:8px 0"><div class="hp-fill is-sp" style="width:${l.pct}%"></div></div>
                  <div class="sl-bonus">✨ ${esc(l.bonusText)}</div>
                </div>
              </article>
            `).join('')}
          </div>
        ` : `
          <div class="row-actions" style="margin-bottom:14px">
            ${[
              ['all', 'Все боссы'],
              ['acts', 'По актам (I–VII)'],
              ['topics', 'Грамматика и Слух'],
              ['finals', 'Финальные (A1–B2)'],
            ].map(([id, label]) => `
              <button type="button" class="btn-ghost ${activeGroup === id ? 'is-selected' : ''}" data-group="${id}">${label}</button>
            `).join('')}
          </div>

          <div class="raid-grid">
            ${visibleBosses.map((boss) => {
              const done = state.raidsDone[boss.id];
              const lock = getRaidBossUnlockStatus(state, boss, catalog);
              return `
                <article class="panel raid-card ${boss.group === 'finals' ? 'is-exam-card' : ''} ${lock.unlocked ? '' : 'is-locked'}">
                  <div class="raid-card-top">
                    <img class="raid-card-sprite" src="${esc(boss.sprites.calm)}" alt="${esc(boss.name)}" />
                    <div>
                      <span class="badge">${lock.unlocked ? '' : '🔒 '}${esc(boss.level)} · ${boss.hp} HP</span>
                      ${done ? '<span class="chapter-cleared" style="position:static;margin-left:6px">★ ПОВЕРЖЕН</span>' : ''}
                      <h3 style="margin:6px 0 4px">${esc(boss.name)}</h3>
                      <p class="muted" style="margin:0;font-size:0.88rem">${esc(boss.title)}</p>
                    </div>
                  </div>
                  <div class="raid-weak-tags" style="margin:10px 0">
                    ${boss.weaknesses.map((w) => `<span class="weak-pill">WEAK: ${esc(w)}</span>`).join('')}
                    <span class="badge">+${boss.xp} XP</span>
                  </div>
                  ${lock.unlocked ? `
                    <button type="button" class="btn-primary" data-raid="${esc(boss.id)}" style="width:100%">⚔️ Начать рейд</button>
                  ` : `
                    <div class="lock-box">
                      <div class="lock-reason">🔒 ${esc(lock.reason)}</div>
                      ${lock.neededXp > 0 ? `
                        <div class="hp-track" style="margin:6px 0"><div class="hp-fill is-sp" style="width:${lock.xpPct}%"></div></div>
                        <div class="muted" style="font-size:0.78rem">Опыт: ${state.xp}/${lock.neededXp} XP · Добери XP в Дейлике Мементоса выше</div>
                      ` : ''}
                    </div>
                  `}
                </article>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;

    root.querySelector('[data-act="start-daily"]').onclick = () => startRaid(DAILY_BOSS);
    root.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => { activeTab = b.dataset.tab; draw(); };
    });
    root.querySelectorAll('[data-group]').forEach((b) => {
      b.onclick = () => { activeGroup = b.dataset.group; draw(); };
    });
    root.querySelectorAll('[data-raid]').forEach((b) => {
      b.onclick = () => {
        const boss = RAID_BOSSES.find((x) => x.id === b.dataset.raid);
        if (boss) startRaid(boss);
      };
    });
  }

  function draw() {
    if (disposed) return;
    if (battle) preserveMedia(root, drawBattle);
    else drawHub();
  }

  draw();
  return () => {
    disposed = true;
    battle = null;
    stopSegment();
    if (audioEl) audioEl.pause();
  };
}
