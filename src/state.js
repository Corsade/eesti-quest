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
    mapDone: {},
    seasonsDone: {},
    timeMachineDone: {},
    seasonOverride: null,
    playbackRate: 1.0,
    srs: {},
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...defaultState(), ...parsed };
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
  const merged = { ...defaultState(), ...parsed.state };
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
