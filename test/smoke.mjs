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
} from '../src/state.js';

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
assert.ok(lst.tracks.length >= 10, `listening tracks too few: ${lst.tracks.length}`);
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

console.log(`SMOKE_TEST_OK: ${idx.lessons.length} chapters, ${totalScenes} scenes, ${totalExercises} exercises, ${gv.vocab.length} vocab, ${gg.grammar.length} grammar, ${codexItems.length} codex topics, ${pb.phrases.length} phrases, ${examTracks} exam tracks/${examQuestions} Qs, ${dlgs.dialogs.length} dialogs, ${lst.tracks.length} listening, ${rdg.texts.length} reading_b2`);
