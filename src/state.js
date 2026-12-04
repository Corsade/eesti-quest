const STORAGE_KEY = 'eesti-quest-anime-v1';
const DAY_MS = 86400000;
const SRS_DAYS = [0, 1, 3, 7, 14, 30];

function defaultState() {
  return {
    version: 2,
    xp: 0,
    combo: 0,
    maxCombo: 0,
    scenesDone: {},
    exercisesDone: {},
    bossesDone: {},
    examsDone: {},
    dialogsDone: {},
    listeningDone: {},
    readingDone: {},
    raidsDone: {},
    raidMistakes: [],
    dailyRaid: { streak: 0, bestStreak: 0, lastDate: null, totalCleared: 0 },
    mapDone: {},
    seasonsDone: {},
    timeMachineDone: {},
    seasonOverride: null,
    playbackRate: 1.0,
    freeMode: false,
    xpClaims: {},
    srs: {},
  };
}

const MAP_KEYS = ['scenesDone', 'exercisesDone', 'bossesDone', 'examsDone', 'dialogsDone', 'listeningDone', 'readingDone',
  'raidsDone', 'mapDone', 'seasonsDone', 'timeMachineDone', 'xpClaims', 'srs'];

/** Coerce a loaded/imported save into a structurally valid state (corrupt fields fall back to defaults). */
export function sanitizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = { ...base, ...raw };
  const num = (v, d = 0) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : d);
  out.xp = num(raw.xp);
  out.combo = num(raw.combo);
  out.maxCombo = num(raw.maxCombo);
  for (const k of MAP_KEYS) {
    if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {};
  }
  if (!Array.isArray(out.raidMistakes)) out.raidMistakes = [];
  out.raidMistakes = out.raidMistakes.filter((m) => m && typeof m === 'object' && m.prompt && m.answer).slice(0, 40);
  const dr = out.dailyRaid && typeof out.dailyRaid === 'object' ? out.dailyRaid : {};
  out.dailyRaid = {
    streak: num(dr.streak),
    bestStreak: num(dr.bestStreak),
    lastDate: typeof dr.lastDate === 'string' ? dr.lastDate : null,
    totalCleared: num(dr.totalCleared),
  };
  out.freeMode = raw.freeMode === true;
  const rate = Number(raw.playbackRate);
  out.playbackRate = Number.isFinite(rate) && rate >= 0.5 && rate <= 1.5 ? rate : 1.0;
  if (!['spring', 'summer', 'autumn', 'winter'].includes(out.seasonOverride)) out.seasonOverride = null;
  out.version = 2;
  return out;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return sanitizeState(parsed);
    }
  } catch {
    // ignore corrupt storage
  }
  return defaultState();
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage quota ignored in private mode
  }
}

export function resetState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  const fresh = defaultState();
  saveState(fresh);
  return fresh;
}

export const ACT_REQUIREMENTS = {
  act1: { minLevel: 1, prevAct: null, label: 'Акт I · A1' },
  act2: { minLevel: 3, prevAct: 'act1', label: 'Акт II · A1' },
  act3: { minLevel: 6, prevAct: 'act2', label: 'Акт III · A1–A2' },
  act4: { minLevel: 9, prevAct: 'act3', label: 'Акт IV · A2' },
  act5: { minLevel: 12, prevAct: 'act4', label: 'Акт V · A2/B1' },
  act6: { minLevel: 16, prevAct: 'act5', label: 'Акт VI · B1/B2' },
  act7: { minLevel: 20, prevAct: 'act6', label: 'Акт VII · Бонус B1/B2' },
};

export function xpForLevel(level) {
  return Math.max(0, (Math.max(1, level) - 1) * 120);
}

export function getActUnlockStatus(state, actId, catalog = []) {
  if (state?.freeMode || !actId || actId === 'all' || actId === 'act1') {
    return { unlocked: true, minLevel: 1, neededXp: 0, xpPct: 100, needPrevBoss: false, reason: '' };
  }
  const req = ACT_REQUIREMENTS[actId];
  if (!req) return { unlocked: true, minLevel: 1, neededXp: 0, xpPct: 100, needPrevBoss: false, reason: '' };
  const lvl = levelForXp(state.xp || 0);
  const neededXp = xpForLevel(req.minLevel);
  const xpPct = neededXp > 0 ? Math.min(100, Math.round(((state.xp || 0) / neededXp) * 100)) : 100;
  const needLevel = lvl.level < req.minLevel;

  const prevChapters = catalog.filter((c) => c.act === req.prevAct);
  const prevFinal = prevChapters[prevChapters.length - 1] || null;
  const prevBossCleared = !prevFinal
    || Boolean(state.bossesDone?.[prevFinal.id])
    || Boolean(state.raidsDone?.[req.prevAct]);
  const needPrevBoss = !prevBossCleared;

  const parts = [];
  if (needPrevBoss && prevFinal) parts.push(`Победи финального босса предыдущего акта («${prevFinal.title}»)`);
  if (needLevel) parts.push(`Нужен LVL ${req.minLevel} (${neededXp} XP)`);
  return {
    unlocked: !needLevel && !needPrevBoss,
    minLevel: req.minLevel,
    neededXp,
    xpPct,
    needLevel,
    needPrevBoss,
    prevBossTitle: prevFinal?.title || '',
    reason: parts.join(' · '),
  };
}

export function getChapterUnlockStatus(state, chapter, catalog = []) {
  if (!chapter) return { unlocked: false, minLevel: 1, neededXp: 0, xpPct: 0, reason: 'Глава не найдена' };
  if (state?.freeMode) return { unlocked: true, minLevel: 1, neededXp: 0, xpPct: 100, reason: '' };
  const idx = catalog.findIndex((c) => c.id === chapter.id);
  if (idx <= 0) return { unlocked: true, minLevel: 1, neededXp: 0, xpPct: 100, reason: '' };

  const actStatus = getActUnlockStatus(state, chapter.act, catalog);
  if (!actStatus.unlocked) return actStatus;

  const prev = catalog[idx - 1];
  const prevDone = Boolean(state.bossesDone?.[prev.id]);
  const minLevel = Math.max(ACT_REQUIREMENTS[chapter.act]?.minLevel || 1, Math.floor(idx / 3) + 1);
  const neededXp = xpForLevel(minLevel);
  const lvl = levelForXp(state.xp || 0);
  const needLevel = lvl.level < minLevel;
  const xpPct = neededXp > 0 ? Math.min(100, Math.round(((state.xp || 0) / neededXp) * 100)) : 100;

  const parts = [];
  if (!prevDone) parts.push(`Пройди предыдущую главу («${prev.title}»)`);
  if (needLevel) parts.push(`Нужен LVL ${minLevel} (${neededXp} XP)`);
  return {
    unlocked: prevDone && !needLevel,
    minLevel,
    neededXp,
    xpPct,
    needPrevChapter: !prevDone,
    prevTitle: prev.title,
    reason: parts.join(' · '),
  };
}

export function getRaidBossUnlockStatus(state, boss, catalog = []) {
  if (!boss || state?.freeMode || boss.isDaily) {
    return { unlocked: true, minLevel: 1, neededXp: 0, xpPct: 100, reason: '' };
  }
  if (boss.act) return getActUnlockStatus(state, boss.act, catalog);
  const levelMap = {
    'topic-cases': 2,
    'topic-verbs': 3,
    'topic-listening': 4,
    'final-a1': 5,
    'final-a2': 10,
    'final-b1': 15,
    'final-b2': 19,
  };
  const minLevel = levelMap[boss.id] || 1;
  const neededXp = xpForLevel(minLevel);
  const lvl = levelForXp(state.xp || 0);
  const xpPct = neededXp > 0 ? Math.min(100, Math.round(((state.xp || 0) / neededXp) * 100)) : 100;
  const unlocked = lvl.level >= minLevel;
  return {
    unlocked,
    minLevel,
    neededXp,
    xpPct,
    reason: unlocked ? '' : `Нужен LVL ${minLevel} (${neededXp} XP)`,
  };
}

export function levelForXp(xp) {
  const level = Math.floor(xp / 120) + 1;
  const current = xp % 120;
  return { level, current, needed: 120, pct: Math.round((current / 120) * 100) };
}

export function awardXp(state, baseXp, correct = true) {
  if (correct) {
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    const bonus = Math.min(20, Math.floor(state.combo / 2) * 5);
    const gained = baseXp + bonus;
    state.xp += gained;
    saveState(state);
    return gained;
  }
  state.combo = 0;
  saveState(state);
  return 0;
}

export function gradeSrs(state, wordId, quality) {
  const cur = state.srs[wordId] || { box: 0, due: 0, reps: 0 };
  let nextBox = cur.box;
  if (quality === 'again') nextBox = 0;
  else if (quality === 'good') nextBox = Math.min(SRS_DAYS.length - 1, cur.box + 1);
  else if (quality === 'easy') nextBox = Math.min(SRS_DAYS.length - 1, cur.box + 2);

  const days = SRS_DAYS[nextBox];
  state.srs[wordId] = {
    box: nextBox,
    due: Date.now() + days * DAY_MS,
    reps: cur.reps + 1,
    lastQuality: quality,
  };
  saveState(state);
  return state.srs[wordId];
}

export function isDue(state, wordId) {
  const entry = state.srs[wordId];
  if (!entry) return true;
  return entry.due <= Date.now();
}

export function currentCalendarSeason(date = new Date()) {
  const m = date.getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

export function exportSaveJson(state) {
  return JSON.stringify(
    { format: 'Eesti-Quest-Anime', version: 2, savedAt: new Date().toISOString(), state },
    null,
    2
  );
}

export function importSaveJson(text) {
  const parsed = JSON.parse(text);
  if (!parsed || parsed.format !== 'Eesti-Quest-Anime' || !parsed.state) {
    throw new Error('Неверный формат файла сохранения.');
  }
  if (typeof parsed.state !== 'object' || Array.isArray(parsed.state)) {
    throw new Error('Неверный формат файла сохранения.');
  }
  const merged = sanitizeState(parsed.state);
  saveState(merged);
  return merged;
}

export function normalizeEstonian(str) {
  return String(str || '')
    .normalize('NFC')
    .toLocaleLowerCase('et')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Russian task line for comprehension questions whose prompt is in Estonian (exam/listening/reading),
 * so every question says what to do in Russian. Returns '' when the prompt already has Russian text.
 */
export function ruTaskLine(q, source = 'тексту') {
  if (/[а-яё]/i.test(String(q?.prompt || ''))) return '';
  const opts = (q?.options || []).map((o) => String(o).trim().toLocaleLowerCase('et'));
  if (opts.length === 2 && opts.includes('õige') && opts.includes('vale')) {
    return `Верно ли утверждение по ${source}? Õige — верно, Vale — неверно.`;
  }
  return `Ответь на вопрос по ${source}: выбери один вариант.`;
}

/** Strict answer check: normalized exact match only; empty/punctuation-only input is never correct. */
export function isAnswerCorrect(userValue, accepted) {
  const u = normalizeEstonian(userValue);
  if (!u) return false;
  const list = (Array.isArray(accepted) ? accepted : [accepted]).map(normalizeEstonian).filter(Boolean);
  return list.some((a) => a === u);
}

function escapeRx(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Mask every occurrence of the expected answer(s) inside a pre-answer text (hint, prompt helper):
 * «lugema -> ma loen» with answer «loen» becomes «lugema -> ma l…». Short answers are fully masked.
 */
export function maskSpoilers(text, answers) {
  let out = String(text ?? '');
  const list = [...new Set((Array.isArray(answers) ? answers : [answers])
    .map((a) => String(a ?? '').trim())
    .filter((a) => normalizeEstonian(a).length >= 2))]
    .sort((a, b) => b.length - a.length);
  for (const a of list) {
    const rx = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRx(a)})(?=$|[^\\p{L}\\p{N}])`, 'giu');
    out = out.replace(rx, (_m, pre, word) => `${pre}${word.length <= 3 ? '___' : `${word[0]}…`}`);
  }
  return out;
}

/** Award XP for a reward key only once (exam pass, listening/reading quiz, boss round...). */
export function claimXpOnce(state, key, baseXp) {
  state.xpClaims ||= {};
  if (state.xpClaims[key]) return 0;
  state.xpClaims[key] = Date.now();
  return awardXp(state, baseXp, true);
}

export function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function recordMistake(state, item) {
  if (!item || !item.prompt || !item.answer) return;
  state.raidMistakes ||= [];
  const key = `${item.prompt}::${item.answer}`;
  const existing = state.raidMistakes.find((m) => m.key === key);
  if (existing) {
    existing.count = (existing.count || 1) + 1;
    existing.ts = Date.now();
  } else {
    state.raidMistakes.unshift({
      key,
      prompt: item.prompt,
      answer: item.answer,
      options: Array.isArray(item.options) ? item.options.slice(0, 4) : null,
      hint: item.hint || item.explanation || '',
      topic: item.topic || 'лексика',
      count: 1,
      ts: Date.now(),
    });
    if (state.raidMistakes.length > 40) state.raidMistakes.length = 40;
  }
  saveState(state);
}

export function recordDailyRaidWin(state, today = localDateKey()) {
  const cur = state.dailyRaid || { streak: 0, bestStreak: 0, lastDate: null, totalCleared: 0 };
  if (cur.lastDate === today) {
    return { ...cur, alreadyClearedToday: true };
  }
  const prevDate = new Date(`${today}T12:00:00`);
  prevDate.setDate(prevDate.getDate() - 1);
  const yesterday = localDateKey(prevDate);
  const nextStreak = cur.lastDate === yesterday ? (cur.streak || 0) + 1 : 1;
  const next = {
    streak: nextStreak,
    bestStreak: Math.max(cur.bestStreak || 0, nextStreak),
    lastDate: today,
    totalCleared: (cur.totalCleared || 0) + 1,
  };
  state.dailyRaid = next;
  saveState(state);
  return { ...next, alreadyClearedToday: false };
}

export function computeSocialLinks(state, catalog = []) {
  const bosses = state.bossesDone || {};
  const scenes = state.scenesDone || {};
  const exercises = state.exercisesDone || {};
  const dialogs = state.dialogsDone || {};
  const exams = state.examsDone || {};
  const listening = state.listeningDone || {};
  const reading = state.readingDone || {};
  const raids = state.raidsDone || {};

  const countActs = (acts) => {
    const ids = catalog.filter((c) => acts.includes(c.act)).map((c) => c.id);
    let pts = 0;
    for (const id of ids) {
      if (bosses[id]) pts += 2;
      else if (Object.keys(scenes).some((k) => k.startsWith(`${id}:`))) pts += 1;
    }
    return pts;
  };

  const links = [
    {
      id: 'mare',
      name: 'Маре',
      arcana: 'Наставница · I–II Акты',
      sprite: '/assets/sprites/mare_happy.png',
      points: countActs(['act1', 'act2']) + (raids['act1'] ? 2 : 0) + (raids['act2'] ? 2 : 0),
      step: 4,
      bonusKind: 'maxHp',
      bonusLabel: (r) => (r > 0 ? `+${r * 10} Max HP в рейдах` : 'Пройди главы Актов I–II для +10 HP за ранг'),
    },
    {
      id: 'martin',
      name: 'Мартин',
      arcana: 'Хроникёр · Грамматика и Падежи',
      sprite: '/assets/sprites/martin_neutral.png',
      points: countActs(['act3', 'act4']) + Object.keys(state.mapDone || {}).length + (raids['topic-cases'] ? 3 : 0),
      step: 3,
      bonusKind: 'grammarDmg',
      bonusLabel: (r) => (r > 0 ? `+${r * 8}% урона по грамматике и падежам` : 'Главы Актов III–IV и Карта падежей усилят урон'),
    },
    {
      id: 'kati',
      name: 'Кати',
      arcana: 'Голос Города · Диалоги и Слух',
      sprite: '/assets/sprites/kati_happy.png',
      points: countActs(['act5']) + Math.floor(Object.keys(dialogs).length / 3) + Object.keys(listening).length * 2 + (raids['topic-listening'] ? 3 : 0),
      step: 3,
      bonusKind: 'freeHint',
      bonusLabel: (r) => (r >= 3 ? `1 бесплатная подсказка + ${r * 4} стартового SP` : r > 0 ? '1 бесплатная подсказка за рейд' : 'Акт V, диалоги и аудирование откроют бесплатную подсказку'),
    },
    {
      id: 'juri',
      name: 'Юри',
      arcana: 'Мастер Практики · Акты VI–VII',
      sprite: '/assets/sprites/juri_happy.png',
      points: countActs(['act6', 'act7']) + Math.floor(Object.keys(exercises).length / 8) + (raids['act6'] ? 2 : 0) + (raids['act7'] ? 2 : 0),
      step: 4,
      bonusKind: 'vocabDmg',
      bonusLabel: (r) => (r > 0 ? `+${r * 8}% урона по лексике и All-Out Attack` : 'Главы Актов VI–VII и практика усилят All-Out Attack'),
    },
    {
      id: 'lepp',
      name: 'Д-р Лепп',
      arcana: 'Хранитель Экзаменов · B1/B2',
      sprite: '/assets/sprites/dr_lepp_neutral.png',
      points: Object.keys(exams).length * 4 + Object.keys(reading).length * 2 + Object.keys(raids).filter((k) => k.startsWith('final-')).length * 3,
      step: 3,
      bonusKind: 'xpHeal',
      bonusLabel: (r) => (r > 0 ? `+${r * 6}% XP за рейды и +${r * 4} HP при All-Out Attack` : 'Экзамены, Чтение B2 и финальные боссы усилят награды'),
    },
  ];

  return links.map((l) => {
    const rank = Math.min(5, Math.floor(l.points / l.step));
    const nextAt = rank < 5 ? (rank + 1) * l.step : l.step * 5;
    const pct = rank >= 5 ? 100 : Math.min(100, Math.round(((l.points % l.step) / l.step) * 100));
    return { ...l, rank, nextAt, pct, bonusText: l.bonusLabel(rank) };
  });
}
