const STORAGE_KEY = 'eesti-quest-anime-v1';
const DAY_MS = 86400000;
const SRS_DAYS = [0, 1, 3, 7, 14, 30];

export const STAT_KEYS = ['grammar', 'listening', 'vocab', 'speed', 'culture'];
export const STAT_THRESHOLDS = [0, 30, 80, 160, 280];
export const STAT_META = {
  grammar: { label: 'Грамматика', icon: '📐', bonus: (r) => `+${(r - 1) * 6}% XP в практике и боссах` },
  listening: { label: 'Слух', icon: '🎧', bonus: (r) => `+${(r - 1) * 8}% XP в аудировании и диалогах` },
  vocab: { label: 'Словарь', icon: '📚', bonus: (r) => `+${(r - 1) * 6}% крон (EEK) за награды` },
  speed: { label: 'Скорость', icon: '⚡', bonus: (r) => `+${(r - 1) * 3} сек к таймеру Блица` },
  culture: { label: 'Культура', icon: '🏛', bonus: (r) => `+${(r - 1) * 10} Max HP в рейдах` },
};

export const THEMES = [
  { id: 'default', name: 'Таллинский кобальт', price: 0, desc: 'Базовая синяя палитра Eesti-Quest' },
  { id: 'neon', name: 'Неон-Таллин', price: 80, desc: 'Киберпанк-циан и неоновая маджента' },
  { id: 'crimson', name: 'Persona Crimson', price: 100, desc: 'Алый, угольно-чёрный и золотые акценты' },
  { id: 'winter', name: 'Зимняя Ратуша', price: 80, desc: 'Морозный ледяной синий и серебро' },
];

export const TITLES = [
  { id: 'algaja', label: 'Algaja', price: 0, desc: 'Новичок в Таллине' },
  { id: 'kohvik', label: 'Kohviku püsiklient', price: 40, desc: 'Завсегдатай кофейни' },
  { id: 'randur', label: 'Tallinna Rändur', price: 60, desc: 'Странник Старого города' },
  { id: 'kaane', label: 'Käände-meister', price: 90, desc: 'Повелитель 14 падежей' },
  { id: 'kutt', label: 'Mementose Kütt', price: 120, desc: 'Охотник на Теней' },
  { id: 'legend', label: 'Tallinna Legend', price: 200, desc: 'Легенда Эстонии' },
];

export const MASCOT_SKINS = [
  { id: 'classic', name: 'Классический Hõbekass', price: 0, badge: '', desc: 'Родной образ в берете' },
  { id: 'phantom', name: 'Призрачный Кот P5', price: 75, badge: '🎭', desc: 'Алая аура Фантомных Воров' },
  { id: 'neon', name: 'Неон-Хакер', price: 75, badge: '🕶️', desc: 'Кибер-свечение ночного Таллина' },
  { id: 'winter', name: 'Зимний Магистр', price: 75, badge: '❄️', desc: 'Ледяное сияние Ратушной площади' },
  { id: 'royal', name: 'Король Кадриорга', price: 150, badge: '👑', desc: 'Золотая корона и аура чемпиона' },
];

export const SHOP_CONSUMABLES = [
  { id: 'coffee', name: 'Кофе из R-Kiosk', icon: '☕', price: 25, desc: 'Восстанавливает HP в бою (+35 HP в рейде / +1 HP на боссе главы)' },
  { id: 'fifty', name: '50/50', icon: '✂️', price: 30, desc: 'Убирает 2 неверных варианта в бою или практике' },
  { id: 'comboShield', name: 'Страховка комбо', icon: '🛡', price: 25, desc: 'Защищает текущее комбо от 1 ошибки' },
  { id: 'streakFreeze', name: 'Заморозка стрика', icon: '❄️', price: 45, desc: 'Автоматически спасает стрик при пропуске 1 дня' },
];

export const MASCOT_TREATS = [
  { id: 'kilu', name: 'Килька по-таллински', icon: '🐟', price: 20, charges: 5, desc: '+15% XP на следующие 5 наград' },
  { id: 'kama', name: 'Кама-йогурт', icon: '🥣', price: 35, charges: 10, desc: '+15% XP на следующие 10 наград' },
  { id: 'vastlakukkel', name: 'Вастлакуккель', icon: '🧁', price: 50, charges: 15, desc: '+15% XP на следующие 15 наград' },
];

const BOUNTY_POOL = [
  { id: 'srs10', kind: 'srs', label: 'Закрыть 10 карточек SRS', target: 10, icon: '📚' },
  { id: 'dlg2', kind: 'dialogs', label: 'Пройти 2 аудиодиалога', target: 2, icon: '🎧' },
  { id: 'combo5', kind: 'combo', label: 'Набить комбо 5× без ошибок', target: 5, icon: '🔥' },
  { id: 'blitz1', kind: 'blitz', label: 'Сыграть 1 раунд Блица 60 сек', target: 1, icon: '⚡' },
  { id: 'ex4', kind: 'exercises', label: 'Решить 4 упражнения или раунда', target: 4, icon: '✏️' },
  { id: 'nemesis1', kind: 'nemesis', label: 'Изгнать 1 Немезиса или пройти рейд', target: 1, icon: '👁' },
];

export const ACHIEVEMENTS = [
  { id: 'first_xp', icon: '✨', title: 'Первый шаг', desc: 'Заработать первые очки XP', rewardEek: 25, rewardXp: 0, check: (s) => (s.xp || 0) > 0, progress: (s) => [Math.min(1, (s.xp || 0) > 0 ? 1 : 0), 1] },
  { id: 'lvl_5', icon: '⭐', title: 'Уровень 5', desc: 'Достичь 5 уровня', rewardEek: 30, rewardXp: 25, check: (s) => levelForXp(s.xp || 0).level >= 5, progress: (s) => [Math.min(5, levelForXp(s.xp || 0).level), 5] },
  { id: 'lvl_10', icon: '🌟', title: 'Ветеран Таллина', desc: 'Достичь 10 уровня', rewardEek: 60, rewardXp: 40, check: (s) => levelForXp(s.xp || 0).level >= 10, progress: (s) => [Math.min(10, levelForXp(s.xp || 0).level), 10] },
  { id: 'lvl_20', icon: '👑', title: 'Мастер Эстонии', desc: 'Достичь 20 уровня', rewardEek: 120, rewardXp: 80, check: (s) => levelForXp(s.xp || 0).level >= 20, progress: (s) => [Math.min(20, levelForXp(s.xp || 0).level), 20] },
  { id: 'combo_5', icon: '🔥', title: 'Горячая серия', desc: 'Набить комбо 5× подряд', rewardEek: 20, rewardXp: 15, check: (s) => (s.maxCombo || 0) >= 5, progress: (s) => [Math.min(5, s.maxCombo || 0), 5] },
  { id: 'combo_10', icon: '💥', title: 'Неудержимый', desc: 'Набить комбо 10× подряд', rewardEek: 35, rewardXp: 25, check: (s) => (s.maxCombo || 0) >= 10, progress: (s) => [Math.min(10, s.maxCombo || 0), 10] },
  { id: 'combo_15', icon: '🎯', title: 'Снайпер', desc: 'Набить комбо 15× без единого промаха', rewardEek: 60, rewardXp: 40, check: (s) => (s.maxCombo || 0) >= 15, progress: (s) => [Math.min(15, s.maxCombo || 0), 15] },
  { id: 'boss_1', icon: '🗡', title: 'Первая победа', desc: 'Победить босса первой главы', rewardEek: 25, rewardXp: 20, check: (s) => Object.keys(s.bossesDone || {}).length >= 1, progress: (s) => [Math.min(1, Object.keys(s.bossesDone || {}).length), 1] },
  { id: 'boss_5', icon: '⚔️', title: 'Покоритель глав', desc: 'Победить 5 боссов глав', rewardEek: 50, rewardXp: 35, check: (s) => Object.keys(s.bossesDone || {}).length >= 5, progress: (s) => [Math.min(5, Object.keys(s.bossesDone || {}).length), 5] },
  { id: 'boss_15', icon: '🏆', title: 'Гроза кампании', desc: 'Победить 15 боссов глав', rewardEek: 100, rewardXp: 60, check: (s) => Object.keys(s.bossesDone || {}).length >= 15, progress: (s) => [Math.min(15, Object.keys(s.bossesDone || {}).length), 15] },
  { id: 'flawless_boss', icon: '💎', title: 'Без царапин', desc: 'Победить босса или рейд с полным HP', rewardEek: 50, rewardXp: 35, check: (s) => (s.flawlessBosses || 0) >= 1, progress: (s) => [Math.min(1, s.flawlessBosses || 0), 1] },
  { id: 'raid_1', icon: '👹', title: 'Фантомный Вор', desc: 'Победить первого рейд-босса', rewardEek: 30, rewardXp: 25, check: (s) => Object.keys(s.raidsDone || {}).length >= 1, progress: (s) => [Math.min(1, Object.keys(s.raidsDone || {}).length), 1] },
  { id: 'raid_5', icon: '🔥', title: 'Покоритель Мементоса', desc: 'Победить 5 рейд-боссов', rewardEek: 75, rewardXp: 50, check: (s) => Object.keys(s.raidsDone || {}).length >= 5, progress: (s) => [Math.min(5, Object.keys(s.raidsDone || {}).length), 5] },
  { id: 'streak_3', icon: '📅', title: 'В ритме (3 дня)', desc: 'Серия дейликов 3 дня подряд', rewardEek: 35, rewardXp: 25, check: (s) => (s.dailyRaid?.bestStreak || 0) >= 3, progress: (s) => [Math.min(3, s.dailyRaid?.bestStreak || 0), 3] },
  { id: 'streak_7', icon: '🔱', title: 'Железная привычка', desc: 'Серия дейликов 7 дней подряд', rewardEek: 80, rewardXp: 60, check: (s) => (s.dailyRaid?.bestStreak || 0) >= 7, progress: (s) => [Math.min(7, s.dailyRaid?.bestStreak || 0), 7] },
  { id: 'srs_10', icon: '🃏', title: 'Картотека', desc: 'Изучить 10 слов в SRS', rewardEek: 20, rewardXp: 15, check: (s) => Object.keys(s.srs || {}).length >= 10, progress: (s) => [Math.min(10, Object.keys(s.srs || {}).length), 10] },
  { id: 'srs_50', icon: '📖', title: 'Лексикон', desc: 'Изучить 50 слов в SRS', rewardEek: 45, rewardXp: 30, check: (s) => Object.keys(s.srs || {}).length >= 50, progress: (s) => [Math.min(50, Object.keys(s.srs || {}).length), 50] },
  { id: 'srs_100', icon: '📚', title: '100 слов в SRS', desc: 'Довести словарь SRS до 100 слов', rewardEek: 90, rewardXp: 60, check: (s) => Object.keys(s.srs || {}).length >= 100, progress: (s) => [Math.min(100, Object.keys(s.srs || {}).length), 100] },
  { id: 'blitz_1', icon: '⚡', title: 'Молниеносный старт', desc: 'Сыграть первый раунд Блица 60 сек', rewardEek: 20, rewardXp: 15, check: (s) => (s.blitz?.played || 0) >= 1, progress: (s) => [Math.min(1, s.blitz?.played || 0), 1] },
  { id: 'blitz_200', icon: '🏎', title: 'Спринтер', desc: 'Набрать 200+ очков в Блице', rewardEek: 40, rewardXp: 30, check: (s) => Math.max(s.blitz?.bestWords || 0, s.blitz?.bestCases || 0) >= 200, progress: (s) => [Math.min(200, Math.max(s.blitz?.bestWords || 0, s.blitz?.bestCases || 0)), 200] },
  { id: 'blitz_500', icon: '👑', title: 'Король Блица', desc: 'Набрать 500+ очков в Блице', rewardEek: 90, rewardXp: 60, check: (s) => Math.max(s.blitz?.bestWords || 0, s.blitz?.bestCases || 0) >= 500, progress: (s) => [Math.min(500, Math.max(s.blitz?.bestWords || 0, s.blitz?.bestCases || 0)), 500] },
  { id: 'nemesis_1', icon: '👁', title: 'Экзорцист', desc: 'Изгнать первого Немезиса', rewardEek: 35, rewardXp: 25, check: (s) => (s.nemesesBanished || 0) >= 1, progress: (s) => [Math.min(1, s.nemesesBanished || 0), 1] },
  { id: 'nemesis_5', icon: '🗡', title: 'Охотник на Теней', desc: 'Изгнать 5 Немезисов', rewardEek: 85, rewardXp: 55, check: (s) => (s.nemesesBanished || 0) >= 5, progress: (s) => [Math.min(5, s.nemesesBanished || 0), 5] },
  { id: 'bounty_chest', icon: '🎁', title: 'Охотник за контрактами', desc: 'Открыть ежедневный сундук контрактов', rewardEek: 35, rewardXp: 25, check: (s) => (s.bountyChests || 0) >= 1, progress: (s) => [Math.min(1, s.bountyChests || 0), 1] },
  { id: 'night_owl', icon: '🦉', title: 'Ночная сова', desc: 'Позаниматься после полуночи (00:00–05:00)', rewardEek: 25, rewardXp: 20, check: (s) => Boolean(s.nightOwl), progress: (s) => [s.nightOwl ? 1 : 0, 1] },
  { id: 'shop_first', icon: '🛍', title: 'Первая покупка', desc: 'Купить любой предмет в магазине', rewardEek: 15, rewardXp: 15, check: (s) => (s.shopPurchases || 0) >= 1, progress: (s) => [Math.min(1, s.shopPurchases || 0), 1] },
  { id: 'collector', icon: '🎨', title: 'Коллекционер', desc: 'Открыть 3 предмета косметики', rewardEek: 60, rewardXp: 40, check: (s) => countOwnedCosmetics(s) >= 3, progress: (s) => [Math.min(3, countOwnedCosmetics(s)), 3] },
  { id: 'cat_friend', icon: '🐱', title: 'Друг Hõbekass', desc: 'Угостить кота-маскота лакомством', rewardEek: 20, rewardXp: 15, check: (s) => (s.mascot?.treatsFed || 0) >= 1, progress: (s) => [Math.min(1, s.mascot?.treatsFed || 0), 1] },
];

function countOwnedCosmetics(s) {
  const c = s.cosmetics || {};
  return Math.max(0, (c.ownedThemes?.length || 1) - 1)
    + Math.max(0, (c.ownedTitles?.length || 1) - 1)
    + Math.max(0, (c.ownedSkins?.length || 1) - 1);
}

const pendingToastQueue = [];
export function pushToastNotification(badge, title, sub = '') {
  pendingToastQueue.push({ badge, title, sub });
  if (pendingToastQueue.length > 12) pendingToastQueue.shift();
}
export function drainToastNotifications() {
  return pendingToastQueue.splice(0, pendingToastQueue.length);
}

function defaultState() {
  return {
    version: 3,
    xp: 0,
    eek: 0,
    combo: 0,
    maxCombo: 0,
    comboShieldActive: false,
    streakFreezes: 0,
    inventory: { coffee: 0, fifty: 0, comboShield: 0 },
    cosmetics: {
      ownedThemes: ['default'],
      activeTheme: 'default',
      ownedTitles: ['algaja'],
      activeTitle: 'algaja',
      ownedSkins: ['classic'],
      activeSkin: 'classic',
    },
    bounties: { date: null, tasks: [], chestClaimed: false },
    bountyChests: 0,
    stats: { grammar: 0, listening: 0, vocab: 0, speed: 0, culture: 0 },
    blitz: { bestWords: 0, bestCases: 0, played: 0, totalCorrect: 0 },
    nemeses: [],
    nemesesBanished: 0,
    achievements: {},
    mascot: { buffCharges: 0, buffName: '', lastTreat: null, treatsFed: 0 },
    flawlessBosses: 0,
    shopPurchases: 0,
    nightOwl: false,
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
  'raidsDone', 'mapDone', 'seasonsDone', 'timeMachineDone', 'xpClaims', 'srs', 'achievements'];

/** Coerce a loaded/imported save into a structurally valid state (corrupt fields fall back to defaults). */
export function sanitizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = { ...base, ...raw };
  const num = (v, d = 0) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : d);
  out.xp = num(raw.xp);
  out.eek = num(raw.eek);
  out.combo = num(raw.combo);
  out.maxCombo = num(raw.maxCombo);
  out.comboShieldActive = raw.comboShieldActive === true;
  out.streakFreezes = num(raw.streakFreezes);
  out.bountyChests = num(raw.bountyChests);
  out.nemesesBanished = num(raw.nemesesBanished);
  out.flawlessBosses = num(raw.flawlessBosses);
  out.shopPurchases = num(raw.shopPurchases);
  out.nightOwl = raw.nightOwl === true;

  const inv = raw.inventory && typeof raw.inventory === 'object' ? raw.inventory : {};
  out.inventory = {
    coffee: num(inv.coffee),
    fifty: num(inv.fifty),
    comboShield: num(inv.comboShield),
  };

  const cos = raw.cosmetics && typeof raw.cosmetics === 'object' ? raw.cosmetics : {};
  const validThemes = new Set(THEMES.map((t) => t.id));
  const validTitles = new Set(TITLES.map((t) => t.id));
  const validSkins = new Set(MASCOT_SKINS.map((s) => s.id));
  const ownedThemes = [...new Set(['default', ...(Array.isArray(cos.ownedThemes) ? cos.ownedThemes : [])].filter((id) => validThemes.has(id)))];
  const ownedTitles = [...new Set(['algaja', ...(Array.isArray(cos.ownedTitles) ? cos.ownedTitles : [])].filter((id) => validTitles.has(id)))];
  const ownedSkins = [...new Set(['classic', ...(Array.isArray(cos.ownedSkins) ? cos.ownedSkins : [])].filter((id) => validSkins.has(id)))];
  out.cosmetics = {
    ownedThemes,
    activeTheme: ownedThemes.includes(cos.activeTheme) ? cos.activeTheme : 'default',
    ownedTitles,
    activeTitle: ownedTitles.includes(cos.activeTitle) ? cos.activeTitle : 'algaja',
    ownedSkins,
    activeSkin: ownedSkins.includes(cos.activeSkin) ? cos.activeSkin : 'classic',
  };

  const bnt = raw.bounties && typeof raw.bounties === 'object' ? raw.bounties : {};
  out.bounties = {
    date: typeof bnt.date === 'string' ? bnt.date : null,
    tasks: Array.isArray(bnt.tasks) ? bnt.tasks.filter((t) => t && t.id && t.kind && t.target > 0).slice(0, 3) : [],
    chestClaimed: bnt.chestClaimed === true,
  };

  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  out.stats = {
    grammar: num(st.grammar),
    listening: num(st.listening),
    vocab: num(st.vocab),
    speed: num(st.speed),
    culture: num(st.culture),
  };

  const bl = raw.blitz && typeof raw.blitz === 'object' ? raw.blitz : {};
  out.blitz = {
    bestWords: num(bl.bestWords),
    bestCases: num(bl.bestCases),
    played: num(bl.played),
    totalCorrect: num(bl.totalCorrect),
  };

  out.nemeses = Array.isArray(raw.nemeses)
    ? raw.nemeses.filter((n) => n && typeof n === 'object' && n.id && n.prompt && n.answer).slice(0, 20)
    : [];

  const mc = raw.mascot && typeof raw.mascot === 'object' ? raw.mascot : {};
  out.mascot = {
    buffCharges: num(mc.buffCharges),
    buffName: typeof mc.buffName === 'string' ? mc.buffName : '',
    lastTreat: typeof mc.lastTreat === 'string' ? mc.lastTreat : null,
    treatsFed: num(mc.treatsFed),
  };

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
  out.version = 3;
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

export function getStatRank(points = 0) {
  let rank = 1;
  for (let i = 1; i < STAT_THRESHOLDS.length; i += 1) {
    if (points >= STAT_THRESHOLDS[i]) rank = i + 1;
  }
  const floor = STAT_THRESHOLDS[rank - 1];
  const next = rank < 5 ? STAT_THRESHOLDS[rank] : STAT_THRESHOLDS[4];
  const pct = rank >= 5 ? 100 : Math.min(100, Math.round(((points - floor) / Math.max(1, next - floor)) * 100));
  return { rank, points, next, pct };
}

export function getPersonaStats(state) {
  const st = state?.stats || {};
  return STAT_KEYS.map((key) => {
    const info = getStatRank(st[key] || 0);
    const meta = STAT_META[key];
    return { key, ...meta, ...info, bonusText: meta.bonus(info.rank) };
  });
}

export function addStatPoints(state, statKey, amount = 1) {
  if (!STAT_KEYS.includes(statKey) || amount <= 0) return 0;
  state.stats ||= { grammar: 0, listening: 0, vocab: 0, speed: 0, culture: 0 };
  const prevRank = getStatRank(state.stats[statKey] || 0).rank;
  state.stats[statKey] = (state.stats[statKey] || 0) + Math.floor(amount);
  const nextRank = getStatRank(state.stats[statKey]).rank;
  if (nextRank > prevRank) {
    const meta = STAT_META[statKey];
    pushToastNotification('⭐ STAT RANK UP!', `${meta.icon} ${meta.label} → Ранг ${nextRank}`, meta.bonus(nextRank));
  }
  saveState(state);
  return nextRank;
}

export function awardEek(state, baseAmount) {
  const amt = Math.max(0, Math.floor(baseAmount || 0));
  if (amt <= 0) return 0;
  const vocabRank = getStatRank(state.stats?.vocab || 0).rank;
  const mult = 1 + (vocabRank - 1) * 0.06;
  const finalAmt = Math.max(1, Math.round(amt * mult));
  state.eek = (state.eek || 0) + finalAmt;
  saveState(state);
  return finalAmt;
}

export function getActiveTitleLabel(state) {
  const id = state?.cosmetics?.activeTitle || 'algaja';
  return TITLES.find((t) => t.id === id)?.label || 'Algaja';
}

export function awardXp(state, baseXp, correct = true, opts = {}) {
  if (correct) {
    state.combo = (state.combo || 0) + 1;
    state.maxCombo = Math.max(state.maxCombo || 0, state.combo);
    const bonus = Math.min(20, Math.floor(state.combo / 2) * 5);
    let mult = 1;
    if (opts.stat === 'grammar') mult += (getStatRank(state.stats?.grammar || 0).rank - 1) * 0.06;
    if (opts.stat === 'listening') mult += (getStatRank(state.stats?.listening || 0).rank - 1) * 0.08;
    if (state.mascot?.buffCharges > 0 && baseXp > 0) {
      mult += 0.15;
      state.mascot.buffCharges = Math.max(0, state.mascot.buffCharges - 1);
      if (state.mascot.buffCharges === 0) state.mascot.buffName = '';
    }
    const gained = Math.round((baseXp + bonus) * mult);
    state.xp = (state.xp || 0) + gained;
    const hr = new Date().getHours();
    if (hr >= 0 && hr < 5) state.nightOwl = true;
    if (!opts.noEek && baseXp > 0) {
      awardEek(state, Math.max(3, Math.round(baseXp * 0.4)));
    }
    recordBountyProgress(state, 'combo', state.combo, 'max');
    if (!opts.skipAchievements) checkAchievements(state);
    saveState(state);
    return gained;
  }
  if (state.comboShieldActive && (state.combo || 0) > 0) {
    state.comboShieldActive = false;
    pushToastNotification('🛡 СТРАХОВКА КОМБО', `Серия ${state.combo}× спасена!`, 'Щит поглотил ошибку');
    saveState(state);
    return 0;
  }
  state.combo = 0;
  saveState(state);
  return 0;
}

export function gradeSrs(state, wordId, quality) {
  state.srs ||= {};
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
  if (quality !== 'again') {
    addStatPoints(state, 'vocab', quality === 'easy' ? 3 : 2);
    recordBountyProgress(state, 'srs', 1);
    checkAchievements(state);
  }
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

function buildNemesisName(item) {
  const ans = String(item.answer || '').trim();
  const topic = String(item.topic || '').toLowerCase();
  if (topic.includes('падеж') || /osastav|omastav|nimetav/i.test(item.prompt || '')) {
    return `Призрак падежа «${ans}»`;
  }
  if (topic.includes('глагол') || /ma$|da$/i.test(ans)) {
    return `Тень глагола «${ans}»`;
  }
  return `Тень слова «${ans}»`;
}

export function recordMistake(state, item) {
  if (!item || !item.prompt || !item.answer) return;
  state.raidMistakes ||= [];
  const key = `${item.prompt}::${item.answer}`;
  const existing = state.raidMistakes.find((m) => m.key === key);
  let count = 1;
  if (existing) {
    existing.count = (existing.count || 1) + 1;
    existing.ts = Date.now();
    count = existing.count;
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
  if (count >= 2) {
    state.nemeses ||= [];
    const curNem = state.nemeses.find((n) => n.key === key);
    if (curNem) {
      curNem.mistakes = count;
    } else {
      const name = buildNemesisName(item);
      state.nemeses.unshift({
        id: `nem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        key,
        name,
        prompt: item.prompt,
        answer: item.answer,
        options: Array.isArray(item.options) ? item.options.slice(0, 4) : null,
        topic: item.topic || 'лексика',
        mistakes: count,
        spawnedAt: Date.now(),
      });
      if (state.nemeses.length > 20) state.nemeses.length = 20;
      pushToastNotification('👁 ПОЯВИЛСЯ НЕМЕЗИС!', name, 'Изгони Тень в разделе «Блиц & Тени»');
    }
  }
  saveState(state);
}

export function banishNemesis(state, nemesisId) {
  state.nemeses ||= [];
  const idx = state.nemeses.findIndex((n) => n.id === nemesisId);
  if (idx < 0) return null;
  const [nem] = state.nemeses.splice(idx, 1);
  state.raidMistakes = (state.raidMistakes || []).filter((m) => m.key !== nem.key);
  state.nemesesBanished = (state.nemesesBanished || 0) + 1;
  const gainedXp = awardXp(state, 55, true, { noEek: true, skipAchievements: true });
  const gainedEek = awardEek(state, 45);
  addStatPoints(state, nem.topic === 'лексика' ? 'vocab' : 'grammar', 8);
  recordBountyProgress(state, 'nemesis', 1);
  checkAchievements(state);
  saveState(state);
  pushToastNotification('⚔️ ТЕНЬ ИЗГНАНА!', nem.name, `+${gainedXp} XP · +${gainedEek} EEK`);
  return { nem, gainedXp, gainedEek };
}

export function recordDailyRaidWin(state, today = localDateKey()) {
  const cur = state.dailyRaid || { streak: 0, bestStreak: 0, lastDate: null, totalCleared: 0 };
  if (cur.lastDate === today) {
    return { ...cur, alreadyClearedToday: true, freezeUsed: false };
  }
  const prevDate = new Date(`${today}T12:00:00`);
  prevDate.setDate(prevDate.getDate() - 1);
  const yesterday = localDateKey(prevDate);
  const twoDays = new Date(`${today}T12:00:00`);
  twoDays.setDate(twoDays.getDate() - 2);
  const twoDaysAgo = localDateKey(twoDays);

  let nextStreak = 1;
  let freezeUsed = false;
  if (cur.lastDate === yesterday) {
    nextStreak = (cur.streak || 0) + 1;
  } else if (cur.lastDate === twoDaysAgo && (state.streakFreezes || 0) > 0 && (cur.streak || 0) > 0) {
    state.streakFreezes -= 1;
    nextStreak = (cur.streak || 0) + 1;
    freezeUsed = true;
    pushToastNotification('❄️ ЩИТ СТРИКА СРАБОТАЛ!', `Серия ${nextStreak} дн. спасена`, 'Потрачена 1 заморозка стрика');
  }
  const next = {
    streak: nextStreak,
    bestStreak: Math.max(cur.bestStreak || 0, nextStreak),
    lastDate: today,
    totalCleared: (cur.totalCleared || 0) + 1,
  };
  state.dailyRaid = next;
  recordBountyProgress(state, 'nemesis', 1);
  checkAchievements(state);
  saveState(state);
  return { ...next, alreadyClearedToday: false, freezeUsed };
}

export function ensureDailyBounties(state, today = localDateKey()) {
  if (state.bounties?.date === today && state.bounties.tasks?.length === 3) {
    return state.bounties;
  }
  let seed = 0;
  for (let i = 0; i < today.length; i += 1) seed = (seed * 31 + today.charCodeAt(i)) >>> 0;
  const pool = [...BOUNTY_POOL];
  const picked = [];
  while (picked.length < 3 && pool.length) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const idx = seed % pool.length;
    const [item] = pool.splice(idx, 1);
    picked.push({ ...item, progress: 0 });
  }
  state.bounties = { date: today, tasks: picked, chestClaimed: false };
  saveState(state);
  return state.bounties;
}

export function recordBountyProgress(state, kind, amount = 1, mode = 'add', today = localDateKey()) {
  const b = ensureDailyBounties(state, today);
  let changed = false;
  for (const t of b.tasks) {
    if (t.kind !== kind || t.progress >= t.target) continue;
    const prev = t.progress || 0;
    t.progress = mode === 'max' ? Math.min(t.target, Math.max(prev, amount)) : Math.min(t.target, prev + amount);
    if (t.progress !== prev) changed = true;
    if (prev < t.target && t.progress >= t.target) {
      pushToastNotification('📋 КОНТРАКТ ВЫПОЛНЕН!', t.label, 'Забери сундук, когда закроешь все 3');
    }
  }
  if (changed) saveState(state);
  return b;
}

export function claimBountyChest(state, today = localDateKey()) {
  const b = ensureDailyBounties(state, today);
  if (b.chestClaimed) return null;
  if (!b.tasks.every((t) => (t.progress || 0) >= t.target)) return null;
  b.chestClaimed = true;
  state.bountyChests = (state.bountyChests || 0) + 1;
  state.streakFreezes = (state.streakFreezes || 0) + 1;
  const gainedXp = awardXp(state, 80, true, { noEek: true, skipAchievements: true });
  const gainedEek = awardEek(state, 60);
  checkAchievements(state);
  saveState(state);
  pushToastNotification('🎁 СУНДУК КОНТРАКТОВ!', `+${gainedXp} XP · +${gainedEek} EEK`, '+1 ❄️ Заморозка стрика');
  return { gainedXp, gainedEek, streakFreezes: state.streakFreezes };
}

export function buyShopItem(state, category, id) {
  if (category === 'consumable') {
    const item = SHOP_CONSUMABLES.find((c) => c.id === id);
    if (!item || (state.eek || 0) < item.price) return { ok: false, reason: 'Недостаточно EEK' };
    state.eek -= item.price;
    if (id === 'streakFreeze') state.streakFreezes = (state.streakFreezes || 0) + 1;
    else {
      state.inventory ||= { coffee: 0, fifty: 0, comboShield: 0 };
      state.inventory[id] = (state.inventory[id] || 0) + 1;
    }
    state.shopPurchases = (state.shopPurchases || 0) + 1;
    checkAchievements(state);
    saveState(state);
    pushToastNotification('🛒 ПОКУПКА', `${item.icon} ${item.name}`, `−${item.price} EEK`);
    return { ok: true, item };
  }
  if (category === 'theme' || category === 'title' || category === 'skin') {
    const list = category === 'theme' ? THEMES : category === 'title' ? TITLES : MASCOT_SKINS;
    const ownedKey = category === 'theme' ? 'ownedThemes' : category === 'title' ? 'ownedTitles' : 'ownedSkins';
    const activeKey = category === 'theme' ? 'activeTheme' : category === 'title' ? 'activeTitle' : 'activeSkin';
    const item = list.find((x) => x.id === id);
    if (!item) return { ok: false, reason: 'Товар не найден' };
    state.cosmetics ||= { ownedThemes: ['default'], activeTheme: 'default', ownedTitles: ['algaja'], activeTitle: 'algaja', ownedSkins: ['classic'], activeSkin: 'classic' };
    if (state.cosmetics[ownedKey].includes(id)) {
      state.cosmetics[activeKey] = id;
      saveState(state);
      return { ok: true, equipped: true, item };
    }
    if ((state.eek || 0) < item.price) return { ok: false, reason: 'Недостаточно EEK' };
    state.eek -= item.price;
    state.cosmetics[ownedKey].push(id);
    state.cosmetics[activeKey] = id;
    state.shopPurchases = (state.shopPurchases || 0) + 1;
    checkAchievements(state);
    saveState(state);
    pushToastNotification('✨ КОСМЕТИКА ОТКРЫТА', item.name || item.label, `Экипировано · −${item.price} EEK`);
    return { ok: true, item };
  }
  return { ok: false, reason: 'Неизвестная категория' };
}

export function equipCosmetic(state, category, id) {
  const ownedKey = category === 'theme' ? 'ownedThemes' : category === 'title' ? 'ownedTitles' : 'ownedSkins';
  const activeKey = category === 'theme' ? 'activeTheme' : category === 'title' ? 'activeTitle' : 'activeSkin';
  if (!state.cosmetics?.[ownedKey]?.includes(id)) return false;
  state.cosmetics[activeKey] = id;
  saveState(state);
  return true;
}

export function useConsumable(state, id) {
  state.inventory ||= { coffee: 0, fifty: 0, comboShield: 0 };
  if ((state.inventory[id] || 0) <= 0) return false;
  state.inventory[id] -= 1;
  if (id === 'comboShield') state.comboShieldActive = true;
  saveState(state);
  return true;
}

export function feedMascot(state, treatId) {
  const treat = MASCOT_TREATS.find((t) => t.id === treatId);
  if (!treat || (state.eek || 0) < treat.price) return { ok: false, reason: 'Недостаточно EEK' };
  state.eek -= treat.price;
  state.mascot ||= { buffCharges: 0, buffName: '', lastTreat: null, treatsFed: 0 };
  state.mascot.buffCharges = (state.mascot.buffCharges || 0) + treat.charges;
  state.mascot.buffName = `${treat.icon} +15% XP`;
  state.mascot.lastTreat = treat.id;
  state.mascot.treatsFed = (state.mascot.treatsFed || 0) + 1;
  state.shopPurchases = (state.shopPurchases || 0) + 1;
  checkAchievements(state);
  saveState(state);
  pushToastNotification('🐱 HÕBEKASS ДОВОЛЕН!', `${treat.icon} ${treat.name}`, `+15% XP на ${treat.charges} наград (всего: ${state.mascot.buffCharges})`);
  return { ok: true, treat };
}

export function recordFlawlessBoss(state) {
  state.flawlessBosses = (state.flawlessBosses || 0) + 1;
  checkAchievements(state);
  saveState(state);
}

export function checkAchievements(state) {
  state.achievements ||= {};
  const newlyUnlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (state.achievements[a.id]) continue;
    if (a.check(state)) {
      state.achievements[a.id] = Date.now();
      state.xp = (state.xp || 0) + (a.rewardXp || 0);
      state.eek = (state.eek || 0) + (a.rewardEek || 0);
      newlyUnlocked.push(a);
      pushToastNotification(`🏆 АЧИВКА · ${a.icon}`, a.title, `+${a.rewardXp} XP · +${a.rewardEek} EEK`);
    }
  }
  if (newlyUnlocked.length) saveState(state);
  return newlyUnlocked;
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
