import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  levelForXp,
  normalizeEstonian,
  gradeSrs,
  currentCalendarSeason,
  exportSaveJson,
  importSaveJson,
  recordMistake,
  recordDailyRaidWin,
  computeSocialLinks,
  resetState,
  getActUnlockStatus,
  getChapterUnlockStatus,
  getRaidBossUnlockStatus,
  isAnswerCorrect,
  ruTaskLine,
  maskSpoilers,
  claimXpOnce,
  sanitizeState,
  awardXp,
  awardEek,
  buyShopItem,
  useConsumable,
  addStatPoints,
  getPersonaStats,
  ensureDailyBounties,
  recordBountyProgress,
  claimBountyChest,
  banishNemesis,
  feedMascot,
  ACHIEVEMENTS,
  drainToastNotifications,
} from '../src/state.js';
import { buildStatsRadarSvg } from '../src/retention.js';
import { buildBlitzQuestions } from '../src/blitz.js';
import { execFileSync } from 'node:child_process';
import { RAID_BOSSES, buildDailyQuestions } from '../src/raids.js';

// 1. Validate core state helpers
assert.equal(levelForXp(0).level, 1);
assert.equal(levelForXp(250).level, 3);
assert.equal(normalizeEstonian('Palun, üks kohv!'), 'palun üks kohv');
assert.equal(currentCalendarSeason(new Date('2026-06-24T12:00:00Z')), 'summer');
assert.equal(currentCalendarSeason(new Date('2026-12-24T12:00:00Z')), 'winter');

const st = { xp: 140, combo: 2, srs: {} };
const s1 = gradeSrs(st, 'v13-01', 'good');
assert.equal(s1.box, 1);
const s2 = gradeSrs(st, 'v13-01', 'again');
assert.equal(s2.box, 0);

const exported = exportSaveJson(st);
const imported = importSaveJson(exported);
assert.equal(imported.xp, 140);

// 2. Validate catalog, every lesson JSON, and every referenced asset/audio file
const pub = path.resolve(import.meta.dirname, '../public');
const idx = JSON.parse(fs.readFileSync(path.join(pub, 'data/lessons/index.json'), 'utf8'));
assert.ok(idx.lessons.length >= 63, `expected >= 63 chapters (30 A1 + 3 reviews + 10 A2/B1 + 10 B1/B2 + 10 Bonus B1/B2), got ${idx.lessons.length}`);

let totalVocab = 0;
let totalExercises = 0;
let totalScenes = 0;

for (const entry of idx.lessons) {
  const lpath = path.join(pub, entry.dataPath.replace(/^\//, '').replace(/\?.*$/, ''));
  assert.ok(fs.existsSync(lpath), `missing lesson JSON: ${entry.dataPath}`);
  const lesson = JSON.parse(fs.readFileSync(lpath, 'utf8'));
  assert.equal(lesson.schemaVersion, 1, `${entry.id}: schemaVersion != 1`);
  assert.ok(lesson.scenes.length >= 1, `${entry.id}: no scenes`);
  assert.ok(lesson.exercises.length >= 4, `${entry.id}: too few exercises`);
  assert.ok(lesson.boss?.rounds?.length >= 3, `${entry.id}: boss needs >= 3 rounds`);
  assert.ok(lesson.vocab.length >= 15, `${entry.id}: vocab too small (${lesson.vocab.length})`);

  if (lesson.audio?.track) {
    assert.ok(fs.existsSync(path.join(pub, lesson.audio.track.replace(/^\//, '').replace(/\?.*$/, ''))), `${entry.id}: audio missing ${lesson.audio.track}`);
  }
  assert.ok(fs.existsSync(path.join(pub, lesson.assets.background.replace(/^\//, '').replace(/\?.*$/, ''))), `${entry.id}: bg missing ${lesson.assets.background}`);
  assert.ok(fs.existsSync(path.join(pub, lesson.assets.cover.replace(/^\//, '').replace(/\?.*$/, ''))), `${entry.id}: cover missing ${lesson.assets.cover}`);
  assert.ok(fs.existsSync(path.join(pub, lesson.boss.sprite.replace(/^\//, '').replace(/\?.*$/, ''))), `${entry.id}: boss sprite missing ${lesson.boss.sprite}`);

  for (const [cid, char] of Object.entries(lesson.assets.characters || {})) {
    for (const [emo, spath] of Object.entries(char.sprites || {})) {
      assert.ok(fs.existsSync(path.join(pub, spath.replace(/^\//, '').replace(/\?.*$/, ''))), `${entry.id}: sprite missing ${cid}.${emo} (${spath})`);
    }
  }
  // Every dialogue line must be playable: lesson track + timing, or its own TTS clip
  for (const scene of lesson.scenes) {
    for (const line of scene.lines) {
      const tr = line.track || lesson.audio?.track;
      assert.ok(tr && line.start != null && line.end != null, `${entry.id}/${line.id}: line has no audio`);
      assert.ok(fs.existsSync(path.join(pub, tr.replace(/^\//, ''))), `${entry.id}/${line.id}: audio file missing ${tr}`);
    }
  }
  for (const ex of [...lesson.exercises, ...lesson.boss.rounds]) {
    if (ex.audioTrack) assert.ok(fs.existsSync(path.join(pub, ex.audioTrack.replace(/^\//, ''))), `${entry.id}/${ex.id}: clip missing`);
  }
  totalScenes += lesson.scenes.length;
  totalExercises += lesson.exercises.length;
  totalVocab += lesson.vocab.length;
}

// 3. Validate global banks + 99 audio dialogs + Grammar Codex + Phrasebook + CEFR Exams
const gv = JSON.parse(fs.readFileSync(path.join(pub, 'data/global_vocab.json'), 'utf8'));
const gg = JSON.parse(fs.readFileSync(path.join(pub, 'data/global_grammar.json'), 'utf8'));
const dlgs = JSON.parse(fs.readFileSync(path.join(pub, 'data/dialogs.json'), 'utf8'));
const codex = JSON.parse(fs.readFileSync(path.join(pub, 'data/grammar_codex.json'), 'utf8'));
const pb = JSON.parse(fs.readFileSync(path.join(pub, 'data/phrasebook.json'), 'utf8'));
const exams = JSON.parse(fs.readFileSync(path.join(pub, 'data/exams.json'), 'utf8'));

assert.ok(gv.vocab.length >= 1100, `global vocab too small: ${gv.vocab.length}`);
assert.ok(gg.grammar.length >= 130, `global grammar too small: ${gg.grammar.length}`);
assert.equal(dlgs.dialogs.length, 99, `expected 99 separate dialogs, got ${dlgs.dialogs.length}`);
for (const d of dlgs.dialogs) {
  assert.ok(fs.existsSync(path.join(pub, d.path.replace(/^\//, '').replace(/\?.*$/, ''))), `missing dialog audio: ${d.path}`);
}
const codexItems = codex.grammar || codex.topics || [];
assert.ok(codexItems.length >= 50, `grammar codex too small: ${codexItems.length}`);
assert.ok(pb.phrases.length >= 1000, `phrasebook too small: ${pb.phrases.length}`);
assert.equal(exams.exams.length, 3, `expected 3 CEFR exams, got ${exams.exams.length}`);
let examTracks = 0;
let examQuestions = 0;
for (const ex of exams.exams) {
  assert.ok(ex.listeningTracks.length >= 4, `${ex.id}: needs >= 4 listening tracks`);
  assert.ok(ex.questions.length >= 10, `${ex.id}: needs >= 10 questions`);
  for (const tr of ex.listeningTracks) {
    assert.ok(fs.existsSync(path.join(pub, tr.path.replace(/^\//, '').replace(/\?.*$/, ''))), `missing exam audio: ${tr.path}`);
    examTracks += 1;
  }
  examQuestions += ex.questions.length;
}

const lst = JSON.parse(fs.readFileSync(path.join(pub, 'data/listening.json'), 'utf8'));
assert.ok(lst.tracks.length >= 16, `listening tracks too few: ${lst.tracks.length}`);
for (const tr of lst.tracks) {
  assert.ok(fs.existsSync(path.join(pub, tr.audio.replace(/^\//, '').replace(/\?.*$/, ''))), `missing listening audio: ${tr.audio}`);
  assert.ok((tr.segments || []).length >= 3, `${tr.id}: too few segments`);
  assert.ok((tr.questions || []).length >= 3, `${tr.id}: too few questions`);
}
const rdg = JSON.parse(fs.readFileSync(path.join(pub, 'data/reading_b2.json'), 'utf8'));
assert.ok(rdg.texts.length >= 8, `reading_b2 texts too few: ${rdg.texts.length}`);
for (const t of rdg.texts) {
  assert.ok((t.paragraphs || []).length >= 2, `${t.id}: too few paragraphs`);
  assert.ok(Object.keys(t.glossary || {}).length >= 8, `${t.id}: glossary too small`);
  assert.ok((t.questions || []).length >= 3, `${t.id}: too few questions`);
}

// 4. Validate Persona Raids, Social Links, Daily Mementos & boss sprites
assert.ok(RAID_BOSSES.length >= 14, `expected >= 14 raid bosses, got ${RAID_BOSSES.length}`);
const seenBossSprites = new Set(['/assets/sprites/boss_mementos.png']);
assert.ok(fs.existsSync(path.join(pub, 'assets/sprites/boss_mementos.png')), 'daily mementos boss sprite missing');
const spriteFile = (sp) => sp.split('?')[0];
for (const b of RAID_BOSSES) {
  for (const sp of Object.values(b.sprites || {})) {
    assert.ok(fs.existsSync(path.join(pub, spriteFile(sp).replace(/^\//, ''))), `raid boss sprite missing: ${b.id} -> ${sp}`);
  }
  assert.ok(!seenBossSprites.has(spriteFile(b.sprites.calm)), `duplicate raid boss sprite: ${b.id} -> ${b.sprites.calm}`);
  seenBossSprites.add(spriteFile(b.sprites.calm));
}
const raidState = { bossesDone: { 'l01-tere': true, 'l02-keel': true }, srs: {}, raidMistakes: [], dailyRaid: { streak: 0, bestStreak: 0, lastDate: null, totalCleared: 0 } };
recordMistake(raidState, { prompt: 'Test prompt', answer: 'tere', options: ['tere', 'head aega', 'palun', 'aitäh'] });
assert.equal(raidState.raidMistakes.length, 1);
const dailyQs = buildDailyQuestions(raidState, gv.vocab, gg.grammar, 8);
assert.equal(dailyQs.length, 8, 'daily mementos raid should generate 8 questions');
const d1 = recordDailyRaidWin(raidState, '2026-12-03');
assert.equal(d1.streak, 1);
const d2 = recordDailyRaidWin(raidState, '2026-12-04');
assert.equal(d2.streak, 2);
const sl = computeSocialLinks(raidState, idx.lessons);
assert.equal(sl.length, 5, 'expected 5 Social Links');
assert.ok(sl[0].rank >= 1, 'Mare Social Link should reach rank >= 1 after 2 Act I bosses');
for (const l of sl) {
  assert.ok(fs.existsSync(path.join(pub, l.sprite.replace(/^\//, ''))), `social link sprite missing: ${l.id} -> ${l.sprite}`);
}

// 5. Validate Stage 3 Level & XP Gating, Sandbox freeMode, and Reset
const fresh = resetState();
assert.equal(fresh.xp, 0);
assert.equal(fresh.freeMode, false);
assert.equal(getChapterUnlockStatus(fresh, idx.lessons[0], idx.lessons).unlocked, true, 'Chapter 1 must be unlocked at start');
assert.equal(getChapterUnlockStatus(fresh, idx.lessons[1], idx.lessons).unlocked, false, 'Chapter 2 must be locked before Chapter 1 boss');
assert.equal(getActUnlockStatus(fresh, 'act2', idx.lessons).unlocked, false, 'Act II must be locked at LVL 1');
assert.equal(getRaidBossUnlockStatus(fresh, RAID_BOSSES.find((b) => b.id === 'act2'), idx.lessons).unlocked, false, 'Act II raid boss must be locked at LVL 1');
fresh.bossesDone[idx.lessons[0].id] = true;
assert.equal(getChapterUnlockStatus(fresh, idx.lessons[1], idx.lessons).unlocked, true, 'Chapter 2 unlocks after Chapter 1 boss');
fresh.freeMode = true;
assert.equal(getActUnlockStatus(fresh, 'act7', idx.lessons).unlocked, true, 'freeMode unlocks all acts');
assert.equal(getChapterUnlockStatus(fresh, idx.lessons[idx.lessons.length - 1], idx.lessons).unlocked, true, 'freeMode unlocks all chapters');
const roundtrip = importSaveJson(exportSaveJson(fresh));
assert.equal(roundtrip.freeMode, true, 'freeMode survives export/import JSON');
const wiped = resetState();
assert.equal(wiped.xp, 0);
assert.equal(Object.keys(wiped.bossesDone).length, 0);
assert.equal(wiped.freeMode, false);


// ---------- QA regression: answer validation, spoilers, XP farming, save hygiene ----------
for (const junk of ['', '   ', '\t\n', '!!!', '.', '-', '?', '…', '«»']) {
  assert.equal(isAnswerCorrect(junk, 'loen'), false, `empty/punctuation «${junk}» must never be correct`);
  assert.equal(isAnswerCorrect(junk, ['', '  ']), false, 'empty expected answer must never match');
}
assert.equal(isAnswerCorrect('l', 'loen'), false, 'prefix must not match (no .includes)');
assert.equal(isAnswerCorrect('loen raamatut', 'loen'), false, 'superstring must not match');
assert.equal(isAnswerCorrect('lo', 'loen'), false, 'partial must not match');
assert.equal(isAnswerCorrect('  LOEN!  ', 'loen'), true, 'case/space/punctuation are normalized');
assert.equal(isAnswerCorrect('Tere   hommikust', 'Tere hommikust!'), true);
assert.equal(isAnswerCorrect('olen', 'õlen'), false, 'diacritics are significant');
assert.equal(isAnswerCorrect('9:15', '9.15'), true);
assert.match(ruTaskLine({ prompt: 'Kus asub torn?', options: ['a', 'b'] }), /[а-я]/, 'Estonian-only prompt needs a Russian task line');
assert.match(ruTaskLine({ prompt: 'X', options: ['Õige', 'Vale'] }), /Верно ли/);
assert.equal(ruTaskLine({ prompt: 'Выбери форму', options: ['a', 'b'] }), '', 'Russian prompt needs no extra line');
assert.equal(maskSpoilers('lugema → ma loen', 'loen').includes('loen'), false, 'hint must mask the answer');
assert.equal(maskSpoilers('ma olen kodus', 'ol'), 'ma olen kodus', 'mask only whole words');
{
  const s = sanitizeState({});
  const first = claimXpOnce(s, 'exam:x', 50);
  assert.ok(first > 0, 'first claim awards XP');
  assert.equal(claimXpOnce(s, 'exam:x', 50), 0, 'second claim must not award XP');
  assert.equal(s.xp, first);
  const reset = resetState();
  assert.equal(reset.xp, 0);
  assert.deepEqual(reset.xpClaims || {}, {}, 'reset clears XP claims');
  assert.throws(() => importSaveJson('{"format":"Eesti-Quest-Anime","state":[]}'), 'array state rejected');
  assert.throws(() => importSaveJson('{oops'), 'corrupt JSON rejected');
  const weird = sanitizeState({ xp: -50, raidMistakes: [null, { prompt: 'a' }, { prompt: 'p', answer: 'a' }] });
  assert.ok(weird.xp >= 0, 'negative XP sanitized');
  assert.equal(weird.raidMistakes.length, 1, 'broken mistake entries dropped');
}

// ---------- Retention Pack: EEK, Shop, Consumables, Themes, Stats Radar, Blitz, Nemeses, Bounties, Achievements, Mascot, Reset ----------
{
  const st = resetState();
  assert.equal(st.eek, 0);
  assert.ok(ACHIEVEMENTS.length >= 25, 'must have 25+ achievements');

  // EEK & Shop & Consumables & Themes
  awardEek(st, 300);
  assert.equal(st.eek, 300);
  assert.equal(buyShopItem(st, 'consumable', 'coffee').ok, true);
  assert.equal(st.inventory.coffee, 1);
  assert.equal(useConsumable(st, 'coffee'), true);
  assert.equal(st.inventory.coffee, 0);
  assert.equal(buyShopItem(st, 'consumable', 'comboShield').ok, true);
  assert.equal(useConsumable(st, 'comboShield'), true);
  assert.equal(st.comboShieldActive, true);
  st.combo = 4;
  awardXp(st, 0, false);
  assert.equal(st.combo, 4, 'comboShield protects combo on mistake');
  assert.equal(st.comboShieldActive, false);

  assert.equal(buyShopItem(st, 'theme', 'crimson').ok, true);
  assert.equal(st.cosmetics.activeTheme, 'crimson');
  assert.equal(buyShopItem(st, 'title', 'kohvik').ok, true);
  assert.equal(st.cosmetics.activeTitle, 'kohvik');
  assert.equal(buyShopItem(st, 'skin', 'phantom').ok, true);
  assert.equal(st.cosmetics.activeSkin, 'phantom');
  assert.ok(st.achievements.shop_first, 'shop_first achievement unlocked');
  assert.ok(st.achievements.collector, 'collector achievement unlocked after 3 cosmetics');

  // 5 Stats & SVG Radar
  addStatPoints(st, 'grammar', 35);
  const pStats = getPersonaStats(st);
  assert.equal(pStats.length, 5);
  assert.equal(pStats.find((x) => x.key === 'grammar').rank, 2);
  const svg = buildStatsRadarSvg(pStats);
  assert.ok(svg.includes('<svg') && svg.includes('<polygon'), 'SVG radar renders polygon');

  // Daily Bounties + Chest + Streak Freeze
  const b = ensureDailyBounties(st, '2026-12-04');
  assert.equal(b.tasks.length, 3);
  for (const t of b.tasks) recordBountyProgress(st, t.kind, t.target, 'add', '2026-12-04');
  const chest = claimBountyChest(st, '2026-12-04');
  assert.ok(chest && chest.streakFreezes >= 1, 'bounty chest grants streak freeze');
  assert.ok(st.achievements.bounty_chest, 'bounty_chest achievement unlocked');
  st.dailyRaid = { streak: 3, bestStreak: 3, lastDate: '2026-12-02', totalCleared: 3 };
  const savedStreak = recordDailyRaidWin(st, '2026-12-04');
  assert.equal(savedStreak.freezeUsed, true, 'streak freeze saves 1 missed day');
  assert.equal(savedStreak.streak, 4);

  // Blitz questions
  const wQs = buildBlitzQuestions(gv.vocab, st, 'words', 10);
  const cQs = buildBlitzQuestions(gv.vocab, st, 'cases', 10);
  assert.ok(wQs.length >= 5 && wQs[0].options.length === 4, 'blitz words questions built');
  assert.ok(cQs.length >= 5 && cQs[0].options.length === 4, 'blitz cases questions built');

  // Nemesis spawn on 2nd mistake & banish
  recordMistake(st, { prompt: 'Форма käima', answer: 'käin', topic: 'глаголы' });
  assert.equal(st.nemeses.length, 0, '1 mistake does not spawn nemesis');
  recordMistake(st, { prompt: 'Форма käima', answer: 'käin', topic: 'глаголы' });
  assert.equal(st.nemeses.length, 1, '2nd mistake spawns nemesis');
  const ban = banishNemesis(st, st.nemeses[0].id);
  assert.ok(ban && ban.gainedEek > 0, 'banishing nemesis awards EEK');
  assert.equal(st.nemeses.length, 0, 'banished nemesis removed');
  assert.ok(st.achievements.nemesis_1, 'nemesis_1 achievement unlocked');

  // Mascot feeding + +15% XP buff
  awardEek(st, 50);
  assert.equal(feedMascot(st, 'kilu').ok, true);
  assert.equal(st.mascot.buffCharges, 5);
  assert.ok(st.achievements.cat_friend, 'cat_friend achievement unlocked');
  const xpWithBuff = awardXp(st, 100, true, { noEek: true });
  assert.ok(xpWithBuff >= 115, 'mascot buff adds +15% XP');
  assert.equal(st.mascot.buffCharges, 4);
  assert.ok(drainToastNotifications().length > 0, 'toast queue captured events');

  // JSON export/import roundtrip & full Reset
  const rt = importSaveJson(exportSaveJson(st));
  assert.equal(rt.cosmetics.activeTheme, 'crimson');
  assert.equal(rt.nemesesBanished, 1);
  assert.equal(rt.mascot.buffCharges, 4);
  const cleared = resetState();
  assert.equal(cleared.eek, 0);
  assert.equal(cleared.cosmetics.activeTheme, 'default');
  assert.equal(cleared.cosmetics.activeTitle, 'algaja');
  assert.equal(cleared.cosmetics.activeSkin, 'classic');
  assert.equal(cleared.nemeses.length, 0);
  assert.equal(cleared.streakFreezes, 0);
  assert.equal(cleared.mascot.buffCharges, 0);
  assert.equal(Object.keys(cleared.achievements).length, 0);
}
// Data integrity + white-label + answer leaks (full audit lives in test/qa-data.mjs)
execFileSync(process.execPath, [path.join(path.dirname(new URL(import.meta.url).pathname), 'qa-data.mjs')], { stdio: 'inherit' });

console.log(`SMOKE_TEST_OK: ${idx.lessons.length} chapters, ${totalScenes} scenes, ${totalExercises} exercises, ${gv.vocab.length} vocab, ${gg.grammar.length} grammar, ${codexItems.length} codex topics, ${pb.phrases.length} phrases, ${examTracks} exam tracks/${examQuestions} Qs, ${dlgs.dialogs.length} dialogs, ${lst.tracks.length} listening, ${rdg.texts.length} reading_b2, ${RAID_BOSSES.length} raid_bosses, ${sl.length} social_links`);
