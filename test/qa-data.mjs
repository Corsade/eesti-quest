// Strict QA validator for every data file under public/data/ and every asset
// reference in data + source. Exits non-zero and prints every problem found.
// Usage: node test/qa-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { normalizeEstonian, maskSpoilers } from '../src/state.js';

const root = path.resolve(import.meta.dirname, '..');
const pub = path.join(root, 'public');
const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(pub, rel), 'utf8'));
const hasCyr = (s) => /[А-Яа-яЁё]/.test(String(s || ''));
const blank = (s) => normalizeEstonian(s) === '';

// ---------- White-label ----------
// Source textbook titles / authors / publishers must never appear in shipped data or UI.
export const WHITE_LABEL_RE = new RegExp([
  String.raw`\bnagu\s+eesti\b`,
  String.raw`\be\s*nagu\s*eesti\b`,
  String.raw`\bt\s+nagu\s+tallinn\b`,
  String.raw`\btere\s+jälle\b`,
  String.raw`\bmangus\b`,
  String.raw`\bsimmul\b`,
  String.raw`\bkransiver\b`,
  String.raw`\bminu\s+lemmik\s+grammatika\b`,
  String.raw`\basta\s+[oõ]im\b`,
  String.raw`\bkuula\s+ja\s+r[aä]{2}gi\b`,
  String.raw`\bkeelek[oõ]rv`,
  String.raw`\bkas\s+sa\s+oskad\s+eesti`,
  String.raw`\bsuheldes\b`,
  String.raw`\bvestmik\b`,
  String.raw`\bbaass[oõ]nastik\b`,
  String.raw`grammatika\s+tabelites`,
  'Максимов',
  'Тематический словарь',
  'Популярная грамматика',
  String.raw`\bISBN\b`,
  String.raw`\bлк\.\s*\d`,
  String.raw`\bstr\.\s*\d`,
  String.raw`\bkeeletark\b`,
  String.raw`\bunit\s+\d`,
  String.raw`\bp\.\s?\d{2,3}\b`,
  String.raw`ключ\s+учебника`,
].join('|'), 'iu');

function walkFiles(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

const textFiles = [
  ...walkFiles(path.join(pub, 'data'), ['.json']),
  ...walkFiles(path.join(root, 'src'), ['.js', '.css']),
  path.join(root, 'index.html'),
  path.join(root, 'README.md'),
];
for (const f of textFiles) {
  if (!fs.existsSync(f)) continue;
  const txt = fs.readFileSync(f, 'utf8');
  const lines = txt.split('\n');
  lines.forEach((ln, i) => {
    const m = ln.match(WHITE_LABEL_RE);
    if (m) err(`WHITE-LABEL ${path.relative(root, f)}:${i + 1}: «${m[0]}»`);
  });
}
for (const f of walkFiles(pub, [''])) {
  const base = path.basename(f);
  if (WHITE_LABEL_RE.test(base.replace(/[_-]+/g, ' '))) err(`WHITE-LABEL asset filename: ${path.relative(root, f)}`);
}

// ---------- Asset references ----------
const refRe = /["'`(](\/(?:assets|audio|data)\/[^"'`)\s?#]+)/g;
const checkedRefs = new Set();
function checkRef(ref, where) {
  const clean = ref.replace(/[?#].*$/, '');
  if (checkedRefs.has(clean + '|' + where)) return;
  checkedRefs.add(clean + '|' + where);
  if (clean.includes('${')) return; // template literal in source
  if (!fs.existsSync(path.join(pub, clean.replace(/^\//, '')))) err(`MISSING ASSET ${clean} (referenced in ${where})`);
}
for (const f of textFiles) {
  if (!fs.existsSync(f)) continue;
  const txt = fs.readFileSync(f, 'utf8');
  for (const m of txt.matchAll(refRe)) checkRef(m[1], path.relative(root, f));
}

// ---------- Generic MCQ check ----------
function checkChoice(q, where, { requireRu = false } = {}) {
  if (blank(q.prompt)) err(`${where}: empty prompt`);
  if (blank(q.answer)) err(`${where}: empty answer`);
  if (!Array.isArray(q.options) || q.options.length < 2) { err(`${where}: options missing / < 2`); return; }
  const norm = q.options.map(normalizeEstonian);
  if (norm.some((o) => o === '')) err(`${where}: blank option`);
  const dup = norm.filter((o, i) => norm.indexOf(o) !== i);
  if (dup.length) err(`${where}: duplicate options ${JSON.stringify(dup)}`);
  const hits = norm.filter((o) => o === normalizeEstonian(q.answer)).length;
  if (hits !== 1) err(`${where}: answer «${q.answer}» matches ${hits} options`);
  if (!q.options.includes(q.answer)) err(`${where}: answer not byte-identical to an option («${q.answer}»)`);
  if (requireRu && !hasCyr(q.prompt)) err(`${where}: no Russian instruction in prompt «${q.prompt}»`);
}

// Reviewed exceptions: the answer token legitimately appears in the task text.
const SPOILER_ALLOW = new Set([
  'l06-millal/boss/l06-b4', // «Ära mine siit ___!» — first «Ära» is the negation, blank is the verb particle
  'l19-helistame/ex/l19-ex5', // prompt offers the two alternatives «sisse или välja»
  'l23-korter/ex/l23-ex2', // prompt lists the suffix alternatives -lane/-line/-nik/-lik
]);

// Leftovers of a blind brand-name substitution must never ship.
const BROKEN_BRAND_RE = /курс[а-я]*\s+базового курса|в книге\s+Eesti-Quest|raamatus\s+"?Eesti-Quest|Eesti-Quest\s+Tere|из Eesti-Quest|Директор Eesti-Quest/;

function containsWord(hay, needle) {
  const h = ` ${normalizeEstonian(hay)} `;
  const n = normalizeEstonian(needle);
  if (!n) return false;
  return h.includes(` ${n} `);
}

// ---------- Lessons ----------
const idx = readJson('data/lessons/index.json');
const ids = new Set();
let exCount = 0;
for (const entry of idx.lessons) {
  if (ids.has(entry.id)) err(`index: duplicate chapter id ${entry.id}`);
  ids.add(entry.id);
  const lesson = readJson(entry.dataPath.replace(/^\//, '').replace(/\?.*$/, ''));
  const items = [
    ...lesson.exercises.map((x) => ['ex', x]),
    ...(lesson.boss?.rounds || []).map((x) => ['boss', x]),
  ];
  const seenIds = new Set();
  for (const [where0, q] of items) {
    exCount += 1;
    const where = `${entry.id}/${where0}/${q.id}`;
    if (seenIds.has(`${where0}:${q.id}`)) err(`${where}: duplicate item id`);
    seenIds.add(`${where0}:${q.id}`);
    if (!hasCyr(q.prompt)) err(`${where}: no Russian instruction in prompt «${q.prompt}»`);
    if (blank(q.prompt)) err(`${where}: empty prompt`);
    if (blank(q.answer)) err(`${where}: empty answer`);
    switch (q.kind) {
      case 'choice':
        checkChoice(q, where);
        break;
      case 'fill_gap':
      case 'compound':
      case 'fix_error': {
        const acc = (q.accepted?.length ? q.accepted : [q.answer]);
        if (acc.some(blank)) err(`${where}: blank accepted answer`);
        if (!acc.map(normalizeEstonian).includes(normalizeEstonian(q.answer))) warn(`${where}: answer not in accepted list`);
        // spoiler: the expected answer must not be printed before the attempt
        for (const a of acc) {
          if (normalizeEstonian(a).length < 2) continue;
          if (SPOILER_ALLOW.has(where)) continue;
          if (q.kind !== 'fix_error' && containsWord(q.prompt, a)) err(`${where}: SPOILER answer «${a}» in prompt «${q.prompt}»`);
          if (q.etTemplate && containsWord(q.etTemplate, a)) err(`${where}: SPOILER answer «${a}» in etTemplate «${q.etTemplate}»`);
          // hints are rendered through maskSpoilers(); verify the masked text is clean and still useful
          if (q.hint) {
            const shown = maskSpoilers(q.hint, acc);
            if (containsWord(shown, a)) err(`${where}: SPOILER answer «${a}» survives masking in hint «${shown}»`);
          }
        }
        break;
      }
      case 'listen_build': {
        if (!Array.isArray(q.tokens) || q.tokens.length < 2) { err(`${where}: listen_build needs >= 2 tokens`); break; }
        const built = normalizeEstonian(q.tokens.join(' '));
        const acc = (q.accepted?.length ? q.accepted : [q.answer]).map(normalizeEstonian);
        if (!acc.includes(built)) err(`${where}: tokens «${q.tokens.join(' ')}» cannot form answer «${q.answer}»`);
        if (!(q.audioTrack || lesson.audio?.track)) err(`${where}: listen_build without audio`);
        if (q.audioStart == null || q.audioEnd == null || !(q.audioEnd > q.audioStart)) err(`${where}: bad audio window ${q.audioStart}-${q.audioEnd}`);
        if (containsWord(q.prompt, q.answer)) err(`${where}: SPOILER full answer in prompt`);
        break;
      }
      case 'speak':
        if (where0 === 'boss') err(`${where}: speak (self-graded) item inside boss rounds = free damage`);
        break;
      default:
        err(`${where}: unknown kind ${q.kind}`);
    }
    if (q.kind === 'choice' && q.hint && containsWord(maskSpoilers(q.hint, [q.answer]), q.answer) && normalizeEstonian(q.answer).length >= 2) {
      err(`${where}: SPOILER answer «${q.answer}» survives masking in hint`);
    }
  }
  for (const sc of lesson.scenes || []) {
    for (const ln of sc.lines || []) if (blank(ln.et)) err(`${entry.id}/${sc.id}: empty dialogue line`);
  }
  const lessonText = JSON.stringify(lesson);
  const bb = lessonText.match(BROKEN_BRAND_RE);
  if (bb) err(`${entry.id}: broken brand substitution «${bb[0]}»`);
  if (lesson.boss && lesson.boss.hp !== lesson.boss.rounds.length) err(`${entry.id}: boss.hp ${lesson.boss.hp} != rounds ${lesson.boss.rounds.length}`);
}

// ---------- Exams ----------
const exams = readJson('data/exams.json');
for (const ex of exams.exams) {
  const trackIds = new Set(ex.listeningTracks.map((t) => t.id));
  const qids = new Set();
  for (const q of ex.questions) {
    const where = `exams/${ex.id}/${q.id}`;
    if (qids.has(q.id)) err(`${where}: duplicate question id`);
    qids.add(q.id);
    checkChoice(q, where);
    if (q.trackId && !trackIds.has(q.trackId)) err(`${where}: unknown trackId ${q.trackId}`);
  }
}

// ---------- Listening & reading ----------
for (const tr of readJson('data/listening.json').tracks) {
  for (const q of tr.questions || []) checkChoice(q, `listening/${tr.id}/${q.id}`);
  if (!tr.segments?.length || !tr.questions?.length) err(`listening/${tr.id}: no segments or questions`);
  (tr.segments || []).forEach((s, i, a) => { if (i && s.start < a[i - 1].end - 0.05) err(`listening/${tr.id}: segment ${i} overlaps previous`); });
  for (const s of tr.segments || []) {
    if (!(s.end > s.start)) err(`listening/${tr.id}: bad segment timing ${s.start}-${s.end}`);
    if (tr.duration && s.end > tr.duration + 0.3) err(`listening/${tr.id}: segment ends at ${s.end}s after the audio (${tr.duration}s)`);
    if (blank(s.ru)) err(`listening/${tr.id}: segment without translation`);
    if (blank(s.et)) err(`listening/${tr.id}: empty segment text`);
  }
}
for (const t of readJson('data/reading_b2.json').texts) {
  for (const q of t.questions || []) checkChoice(q, `reading/${t.id}/${q.id}`);
}

// ---------- Vocab / phrasebook basic integrity ----------
const gv = readJson('data/global_vocab.json').vocab;
const vids = new Set();
for (const v of gv) {
  if (vids.has(v.id)) err(`global_vocab: duplicate id ${v.id}`);
  vids.add(v.id);
  if (blank(v.et) || blank(v.ru)) err(`global_vocab/${v.id}: empty et/ru`);
}
for (const p of readJson('data/phrasebook.json').phrases) {
  if (blank(p.et) || blank(p.ru)) err(`phrasebook: empty et/ru (${JSON.stringify(p).slice(0, 80)})`);
}

if (warns.length) console.log(`QA_DATA_WARNINGS (${warns.length}):\n  ` + warns.slice(0, 40).join('\n  '));
if (errors.length) {
  console.error(`QA_DATA_FAILED: ${errors.length} problems\n  ` + errors.join('\n  '));
  process.exit(1);
}
console.log(`QA_DATA_OK: ${idx.lessons.length} chapters, ${exCount} items, ${exams.exams.length} exams, refs=${checkedRefs.size}, white-label clean`);
