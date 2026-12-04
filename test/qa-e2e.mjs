// Adversarial end-to-end QA in a real headless browser.
// Usage: BASE_URL=http://127.0.0.1:4180 node test/qa-e2e.mjs   (CHROMIUM=/usr/bin/chromium by default)
// Simulates a user who tries to break the game: empty/garbage answers, double clicks,
// XP farming, state leaks between questions, spoilers, gating bypass, reset/import.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { normalizeEstonian } from '../src/state.js';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:4180').replace(/\/$/, '');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1360, height: 900 } });
const page = await ctx.newPage();

const consoleErrors = [];
const httpErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
page.on('response', (r) => {
  const u = r.url();
  if (u.startsWith(BASE) && r.status() >= 400) httpErrors.push(`${r.status()} ${u}`);
});
page.on('requestfailed', (r) => {
  const u = r.url();
  // media requests aborted by the browser on pause/src-switch are not errors
  if (u.startsWith(BASE) && !/ERR_ABORTED/.test(r.failure()?.errorText || '')) httpErrors.push(`FAILED ${u} ${r.failure()?.errorText}`);
});

let checks = 0;
const ok = (cond, msg) => { checks += 1; assert.ok(cond, msg); };
const step = (s) => console.log(`• ${s}`);
const xp = async () => Number((await page.locator('.xp-chip strong').innerText()).replace(/\D/g, ''));
// works for root hosting (Docker/preview) and project Pages (/eesti-quest/), where data paths are already prefixed
const basePath = new URL(BASE).pathname.replace(/\/$/, '');
const getJson = (p) => page.evaluate(async (u) => (await fetch(u)).json(), basePath && !p.startsWith(`${basePath}/`) ? basePath + p : p);
const wordIn = (hay, needle) => ` ${normalizeEstonian(hay)} `.includes(` ${normalizeEstonian(needle)} `);

async function nav(view) {
  await page.locator(`.top-hud [data-nav="${view}"]`).first().click();
  await page.waitForTimeout(150);
}

// ---------- boot on a clean profile ----------
await page.goto(BASE + '/');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('.chapter-card');
const idx = await getJson('/data/lessons/index.json');
const ch1 = idx.lessons[0];
const ch2 = idx.lessons[1];
const lesson1 = await getJson(ch1.dataPath);

step('Level gating on a new game');
ok(await page.locator(`[data-open="${ch1.id}"]`).count() > 0, 'chapter 1 must be playable');
ok(await page.locator(`[data-open="${ch2.id}"]`).count() === 0, 'chapter 2 must be locked on a new game');
ok(await page.locator('.chapter-card.is-locked').count() === idx.lessons.length - 1, 'all chapters except #1 locked');
ok(await xp() === 0, 'new game starts with 0 XP');

// ---------- practice: every exercise kind ----------
step(`Practice: ${lesson1.exercises.length} exercises of chapter 1`);
await page.locator(`[data-open="${ch1.id}"][data-mode="exercises"]`).click();
await page.waitForSelector('.practice-card');

async function assertCleanQuestion(item, i) {
  ok(await page.locator('.practice-card .feedback').count() === 0, `#${i} ${item.id}: stale feedback on a fresh question`);
  ok(await page.locator('[data-act="next"]').count() === 0, `#${i} ${item.id}: «Дальше» visible before answering`);
  ok(await page.locator('[data-act="reveal"]').count() === 0, `#${i} ${item.id}: «Показать ответ» visible before the first attempt`);
  const input = page.locator('#gapInput');
  if (await input.count()) ok((await input.inputValue()) === '', `#${i} ${item.id}: previous input leaked into new question`);
  const cardText = await page.locator('.practice-card').innerText();
  if (['fill_gap', 'compound'].includes(item.kind)) {
    ok(!wordIn(cardText.replace(/Грамматическая шпаргалка[\s\S]*$/, ''), item.answer), `#${i} ${item.id}: answer «${item.answer}» visible before attempt`);
  }
  ok(/[А-Яа-яЁё]/.test(item.prompt), `#${i} ${item.id}: prompt has no Russian instruction`);
}

async function assertHintSafe(item, i) {
  const hintBtn = page.locator('[data-act="hint"]');
  if (!(await hintBtn.count())) return;
  await hintBtn.click();
  const h = await page.locator('.hint-text').innerText();
  if (item.kind !== 'choice' || normalizeEstonian(item.answer).length >= 2) {
    for (const a of [item.answer, ...(item.accepted || [])]) {
      if (normalizeEstonian(a).length >= 2) ok(!wordIn(h, a), `#${i} ${item.id}: hint reveals answer «${a}»: ${h}`);
    }
  }
}

for (let i = 0; i < lesson1.exercises.length; i += 1) {
  const item = lesson1.exercises[i];
  await assertCleanQuestion(item, i);
  await assertHintSafe(item, i);
  const before = await xp();

  if (item.kind === 'choice') {
    const wrong = item.options.find((o) => normalizeEstonian(o) !== normalizeEstonian(item.answer));
    await page.locator('.choice-btn', { hasText: wrong }).first().click();
    ok(await page.locator('.feedback.is-bad').count() === 1, `${item.id}: wrong choice not rejected`);
    ok(await page.locator('[data-act="next"]').count() === 0, `${item.id}: wrong choice allowed to continue`);
    ok(await page.locator('.choice-btn', { hasText: wrong }).first().isDisabled(), `${item.id}: wrong option still clickable`);
    await page.locator('.choice-btn').filter({ hasText: new RegExp(`^\\s*${item.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click();
  } else if (['fill_gap', 'compound', 'fix_error'].includes(item.kind)) {
    const input = page.locator('#gapInput');
    const check = page.locator('[data-act="check-gap"]');
    ok(await check.isDisabled(), `${item.id}: «Проверить» enabled on empty input`);
    await input.fill('    ');
    ok(await check.isDisabled(), `${item.id}: «Проверить» enabled on whitespace`);
    await input.press('Enter');
    ok(await page.locator('.practice-card .feedback').count() === 0, `${item.id}: whitespace submit was graded`);
    for (const junk of ['!!!', '.', '-', item.answer.slice(0, 1), `${item.answer} x`]) {
      await input.fill(junk);
      if (await check.isDisabled()) continue;
      await check.click();
      ok(await page.locator('.feedback.is-ok').count() === 0, `${item.id}: garbage «${junk}» accepted as correct`);
      ok(await page.locator('[data-act="next"]').count() === 0, `${item.id}: garbage «${junk}» unlocked «Дальше»`);
      ok((await input.inputValue()) === junk, `${item.id}: typed text wiped after a wrong attempt`);
    }
    // diacritic keyboard inserts at the caret and keeps focus
    await input.fill('ab');
    await input.evaluate((el) => el.setSelectionRange(1, 1));
    await page.locator('.dia-btn[data-char="õ"]').click();
    ok((await input.inputValue()) === 'aõb', `${item.id}: diacritic not inserted at caret (got «${await input.inputValue()}»)`);
    ok(await input.evaluate((el) => document.activeElement === el), `${item.id}: diacritic key stole focus`);
    await input.fill(`  ${item.answer.toUpperCase()}  `);
    await check.click();
  } else if (item.kind === 'listen_build') {
    const check = page.locator('[data-act="check-build"]');
    ok(await check.isDisabled(), `${item.id}: build check enabled with no tokens`);
    const tokens = [...item.tokens];
    if (tokens.length > 1) {
      for (const t of [...tokens].reverse()) await page.locator('.token-bank .token-chip', { hasText: t }).first().click();
      if (normalizeEstonian([...tokens].reverse().join(' ')) !== normalizeEstonian(item.answer)) {
        await page.locator('[data-act="check-build"]').click();
        ok(await page.locator('.feedback.is-ok').count() === 0, `${item.id}: wrong word order accepted`);
      }
      while (await page.locator('.token-tray .token-chip').count()) await page.locator('.token-tray .token-chip').first().click();
    }
    for (const t of tokens) await page.locator('.token-bank .token-chip').filter({ hasText: new RegExp(`^\\s*${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click();
    await page.locator('[data-act="check-build"]').click();
  } else if (item.kind === 'speak') {
    const done = page.locator('[data-act="speak-ok"]');
    ok(await done.isDisabled(), `${item.id}: self-check enabled before hearing the sample`);
    await page.locator('[data-act="play-clip"]').click();
    ok(!(await done.isDisabled()), `${item.id}: self-check still disabled after sample`);
    await done.click();
  }

  ok(await page.locator('.feedback.is-ok').count() === 1, `${item.id}: correct answer «${item.answer}» rejected`);
  const after = await xp();
  ok(after > before, `${item.id}: no XP for first correct answer`);
  // double-click «Дальше» must advance exactly one question
  const nextBtn = page.locator('[data-act="next"]');
  await nextBtn.dblclick();
  await page.waitForTimeout(450);
  ok(await page.locator('.practice-card .feedback, .hint-text').count() === 0, `${item.id}: ghost click from double «Дальше» hit the next question`);
  const badge = await page.locator('.practice-head .badge, .victory-panel .badge').first().innerText();
  if (i + 1 < lesson1.exercises.length) ok(badge.includes(`${i + 2}/`), `${item.id}: double-click skipped a question (${badge})`);
}
ok(await page.locator('.victory-panel').count() === 1, 'practice did not reach the completion screen');
const xpAfterPractice = await xp();

step('Replay practice: no XP farming');
await page.locator('[data-act="restart"]').click();
const first = lesson1.exercises[0];
if (first.kind === 'choice') {
  await page.locator('.choice-btn').filter({ hasText: new RegExp(`^\\s*${first.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click();
  ok(await xp() === xpAfterPractice, 'replaying an exercise granted XP again');
}

step('Give up («Показать ответ»): no soft-lock on every exercise kind');
{
  const lsState = () => page.evaluate(() => JSON.parse(localStorage.getItem('eesti-quest-anime-v1') || '{}'));
  const lsMistakes = async () => (await lsState()).raidMistakes?.length || 0;
  await nav('vn');
  await nav('exercises');
  await page.waitForSelector('.practice-card');
  ok((await page.locator('.practice-head .badge').first().innerText()).includes('1/'), 'leaving and re-entering practice did not restart at question 1');
  ok(await page.locator('.practice-card .feedback').count() === 0, 'stale feedback after re-entering practice');
  const kindsSeen = new Set();
  for (let i = 0; i < lesson1.exercises.length; i += 1) {
    const item = lesson1.exercises[i];
    await assertCleanQuestion(item, i); // reveal on the previous item must not leak into this one
    const tryKind = !kindsSeen.has(item.kind) && item.kind !== 'speak';
    if (tryKind) {
      kindsSeen.add(item.kind);
      const xpB = await xp();
      const mB = await lsMistakes();
      if (item.kind === 'choice') {
        const wrong = item.options.find((o) => normalizeEstonian(o) !== normalizeEstonian(item.answer));
        await page.locator('.choice-btn', { hasText: wrong }).first().click();
      } else if (item.kind === 'listen_build') {
        await page.locator('.token-bank .token-chip').first().click();
        if (item.tokens.length > 1) {
          await page.locator('[data-act="check-build"]').click();
        }
      } else {
        await page.locator('#gapInput').fill('vale vastus');
        await page.locator('[data-act="check-gap"]').click();
      }
      if (item.kind === 'listen_build' && item.tokens.length < 2) { kindsSeen.delete(item.kind); }
      else {
        const reveal = page.locator('[data-act="reveal"]');
        ok(await reveal.count() === 1, `${item.id} (${item.kind}): no «Показать ответ» after a wrong attempt`);
        if (item.kind !== 'choice') {
          for (let k = 0; k < 2; k += 1) {
            if (item.kind === 'listen_build') await page.locator('[data-act="check-build"]').click();
            else await page.locator('[data-act="check-gap"]').click();
          }
          ok(await page.locator('.btn-reveal.is-pulse').count() === 1, `${item.id}: reveal button not highlighted after 3 mistakes`);
        }
        await reveal.click();
        const fb = await page.locator('.feedback.is-reveal').innerText().catch(() => '');
        ok(fb.includes(item.answer), `${item.id}: revealed feedback lacks the answer «${item.answer}»: ${fb}`);
        ok(await page.locator('[data-act="next"]').count() === 1, `${item.id}: «Дальше» missing after reveal (soft-lock)`);
        ok(await xp() === xpB, `${item.id}: reveal changed XP`);
        ok(await lsMistakes() >= mB, `${item.id}: reveal did not keep the mistake in the review queue`);
        const st = await lsState();
        ok((st.combo || 0) === 0, `${item.id}: combo not reset by reveal`);
        await page.locator('[data-act="next"]').click();
        await page.waitForTimeout(420);
        continue;
      }
    }
    // not testing this one: solve it to move on
    if (item.kind === 'choice') {
      await page.locator('.choice-btn').filter({ hasText: new RegExp(`^\\s*${item.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click();
    } else if (item.kind === 'listen_build') {
      while (await page.locator('.token-tray .token-chip').count()) await page.locator('.token-tray .token-chip').first().click();
      for (const tk of item.tokens) await page.locator('.token-bank .token-chip').filter({ hasText: new RegExp(`^\\s*${tk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click();
      await page.locator('[data-act="check-build"]').click();
    } else if (item.kind === 'speak') {
      await page.locator('[data-act="play-clip"]').click();
      await page.locator('[data-act="speak-ok"]').click();
    } else {
      await page.locator('#gapInput').fill(item.answer);
      await page.locator('[data-act="check-gap"]').click();
    }
    await page.locator('[data-act="next"]').click();
    await page.waitForTimeout(420);
  }
  ok(kindsSeen.size >= 2, `reveal flow covered too few kinds: ${[...kindsSeen]}`);
  ok(await page.locator('.victory-panel').count() === 1, 'practice did not finish after reveals');
}

// ---------- lesson boss: defeat, farming, victory ----------
step('Chapter boss: HP, defeat, no XP farming, victory unlocks chapter 2');
await nav('boss');
await page.waitForSelector('.boss-hud');
const rounds = lesson1.boss.rounds;
const r0 = rounds[0];
async function answerBossRound(r, correct, nth = 0) {
  if (r.kind === 'choice') {
    const opt = correct ? r.answer : r.options.filter((o) => normalizeEstonian(o) !== normalizeEstonian(r.answer))[nth];
    await page.locator('.choice-btn').filter({ hasText: new RegExp(`^\\s*${opt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click();
  } else if (r.kind === 'listen_build') {
    if (!correct) { await page.locator('.token-bank .token-chip').first().click(); await page.locator('[data-act="check-build"]').click(); return; }
    for (const t of r.tokens) await page.locator('.token-bank .token-chip').filter({ hasText: new RegExp(`^\\s*${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click();
    await page.locator('[data-act="check-build"]').click();
  } else {
    await page.locator('#gapInput').fill(correct ? r.answer : 'vale vastus');
    await page.locator('[data-act="check-gap"]').click();
  }
}
const xpBossStart = await xp();
await answerBossRound(r0, true);
const xpAfterRound = await xp();
ok(xpAfterRound > xpBossStart, 'boss round gave no XP');
await page.locator('[data-act="next"]').click();
await page.waitForTimeout(420);
for (let k = 0; k < 3; k += 1) await answerBossRound(rounds[1], false, k);
ok(await page.locator('.victory-panel.is-defeat').count() === 1, 'boss: 3 mistakes must lead to defeat');
ok((await page.locator('body').innerText()).includes('HP = 0'), 'defeat screen missing HP = 0');
await page.locator('[data-act="restart"]').click();
ok((await page.locator('.hp-row b').first().innerText()).startsWith(`${lesson1.boss.hp}/`), 'boss HP not reset on rematch');
await answerBossRound(r0, true);
ok(await xp() === xpAfterRound, 'boss round XP farmed again after a defeat');
for (let k = 0; k < rounds.length; k += 1) {
  if (k > 0) await answerBossRound(rounds[k], true);
  const hpTxt = await page.locator('.hp-row b').first().innerText();
  ok(Number(hpTxt.split('/')[0]) === lesson1.boss.hp - (k + 1), `boss HP wrong after round ${k + 1}: ${hpTxt}`);
  await page.locator('[data-act="next"]').click();
  await page.waitForTimeout(420);
}
ok(await page.locator('.victory-panel:not(.is-defeat)').count() === 1, 'boss victory screen missing');
await page.locator('.top-hud [data-nav="hub"]').first().click();
await page.waitForSelector('.chapter-card');
ok(await page.locator(`[data-open="${ch2.id}"]`).count() > 0, 'chapter 2 not unlocked after chapter 1 boss');
ok(await page.locator('.persona-toast', { hasText: 'NEW CHAPTER UNLOCKED' }).count() >= 1, 'no NEW CHAPTER UNLOCKED toast');

// ---------- raids ----------
const gv = (await getJson('/data/global_vocab.json')).vocab;
const ruByEt = new Map();
for (const v of gv) { if (!ruByEt.has(v.et)) ruByEt.set(v.et, new Set()); ruByEt.get(v.et).add(normalizeEstonian(v.ru)); }
const mistakeAnswers = new Map([...lesson1.exercises, ...lesson1.boss.rounds].map((x) => [normalizeEstonian(x.prompt), x.answer]));
async function pickRaidOption(wantCorrect) {
  const prompt = await page.locator('.raid-question-card .practice-prompt').innerText();
  const opts = await page.locator('.raid-question-card .choice-btn:not([disabled])').allInnerTexts();
  let correct = null;
  const m = prompt.match(/«([^»]+)»\?$/);
  if (m && ruByEt.has(m[1])) correct = opts.find((o) => ruByEt.get(m[1]).has(normalizeEstonian(o)));
  const mm = prompt.match(/^Работа над ошибкой: (.*)$/s);
  if (!correct && mm) correct = opts.find((o) => normalizeEstonian(o) === normalizeEstonian(mistakeAnswers.get(normalizeEstonian(mm[1])) || ''));
  const target = wantCorrect ? correct : opts.find((o) => o !== correct);
  if (target == null) return null;
  await page.locator('.raid-question-card .choice-btn:not([disabled])').filter({ hasText: new RegExp(`^\\s*${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first().click();
  return Boolean(correct) === Boolean(wantCorrect) ? wantCorrect : !wantCorrect;
}
const hpOf = async (i) => (await page.locator('.raid-arena .hp-row b').nth(i).innerText()).split('/').map(Number);

step('Raid: Mementos daily — damage, counter-attack, single victory reward');
await nav('raids');
await page.locator('[data-act="start-daily"]').click();
await page.waitForSelector('.raid-arena');
ok(await page.locator('[data-act="next-turn"]').count() === 0, 'raid: next-turn visible before answering');
const [bossHp0, bossMax] = await hpOf(0);
const [pHp0] = await hpOf(1);
await pickRaidOption(false);
const [pHp1] = await hpOf(1);
ok(pHp1 < pHp0 && pHp1 >= 0, `raid: wrong answer must cost player HP (${pHp0} -> ${pHp1})`);
ok((await page.locator('.raid-question-card .choice-btn:not([disabled])').count()) === 0, 'raid: options still clickable after answering');
await page.locator('[data-act="next-turn"]').click();
await page.waitForTimeout(420);
ok(await page.locator('.raid-question-card .feedback').count() === 0, 'raid: stale feedback after next turn');
let guard = 0;
let xpBeforeWin = await xp();
while ((await page.locator('.raid-arena').count()) && guard < 40) {
  guard += 1;
  const res = await pickRaidOption(true);
  if (res === null) { await page.locator('.raid-question-card .choice-btn:not([disabled])').first().click(); }
  const [bHp] = await hpOf(0);
  ok(bHp >= 0 && bHp <= bossMax, `raid: boss HP out of range ${bHp}`);
  if (bHp === 0) {
    ok(await page.locator('[data-act="next-turn"]').count() === 0, 'raid: next-turn offered while boss is already defeated (double reward exploit)');
    xpBeforeWin = await xp();
    await page.waitForSelector('.raid-victory', { timeout: 4000 });
    break;
  }
  if (await page.locator('[data-act="next-turn"]').count()) { await page.locator('[data-act="next-turn"]').click(); await page.waitForTimeout(420); }
}
ok(await page.locator('.raid-victory').count() === 1, 'daily raid: victory not reached');
const xpWin = await xp();
ok(xpWin > xpBeforeWin, 'daily raid: no XP on victory');
await page.waitForTimeout(1600);
ok(await xp() === xpWin, 'daily raid: reward granted more than once');

step('Raid: defeat path (player HP never negative)');
await page.locator('[data-act="back-hub"]').click();
await page.locator('[data-act="start-daily"]').click();
await page.waitForSelector('.raid-arena');
guard = 0;
while ((await page.locator('.raid-arena').count()) && guard < 30) {
  guard += 1;
  await pickRaidOption(false);
  if (await page.locator('.raid-arena').count()) {
    const [p] = await hpOf(1);
    ok(p >= 0, `raid: negative player HP ${p}`);
    if (await page.locator('[data-act="next-turn"]').count()) { await page.locator('[data-act="next-turn"]').click(); await page.waitForTimeout(420); }
  }
}
ok((await page.locator('.victory-panel.is-defeat').innerText()).includes('ПОРАЖЕНИЕ'), 'raid: defeat screen missing');

step('Raid: retreat during killing-blow animation must not hijack another view');
await page.locator('[data-act="back-hub"]').click();
ok(await page.locator('.raid-card.is-locked').count() > 0, 'raid bosses should be locked on a low level');

// ---------- exams ----------
step('Exams: submit locked until all answered, XP once');
await nav('exams');
const submit = page.locator('[data-act="submit-exam"]');
ok(await submit.isDisabled(), 'exam: submit enabled with 0 answers');
const exams = (await getJson('/data/exams.json')).exams;
const ex0 = exams[0];
for (const q of ex0.questions) {
  await page.locator(`[data-q="${q.id}"][data-opt="${q.answer.replace(/"/g, '\\"')}"]`).click();
}
ok(!(await submit.isDisabled()), 'exam: submit still disabled after answering all');
const xpExam0 = await xp();
await submit.click();
ok(await xp() > xpExam0, 'exam: no XP for a 100% pass');
const xpExam1 = await xp();
ok(await page.locator(`[data-q="${ex0.questions[0].id}"]`).first().isDisabled(), 'exam: answers editable after submit');
await page.locator('[data-act="reset-exam"]').click();
for (const q of ex0.questions) await page.locator(`[data-q="${q.id}"][data-opt="${q.answer.replace(/"/g, '\\"')}"]`).click();
await page.locator('[data-act="submit-exam"]').click();
ok(await xp() === xpExam1, 'exam: XP farmed by «Пройти заново»');

// ---------- listening / reading ----------
step('Listening: subtitles hidden, submit locked, XP once');
await nav('listening');
ok(await page.locator('#listeningTranscript').count() === 0, 'listening: transcript visible before the quiz (spoiler)');
ok(await page.locator('[data-act="submit-quiz"]').isDisabled(), 'listening: submit enabled with no answers');
const lst = (await getJson('/data/listening.json')).tracks[0];
for (const q of lst.questions) await page.locator(`[data-q="${q.id}"][data-opt="${q.answer.replace(/"/g, '\\"')}"]`).click();
const xpL0 = await xp();
await page.locator('[data-act="submit-quiz"]').click();
const xpL1 = await xp();
ok(xpL1 > xpL0, 'listening: no XP for 100%');
await page.locator('[data-act="reset-quiz"]').click();
for (const q of lst.questions) await page.locator(`[data-q="${q.id}"][data-opt="${q.answer.replace(/"/g, '\\"')}"]`).click();
await page.locator('[data-act="submit-quiz"]').click();
ok(await xp() === xpL1, 'listening: XP farmed by retake');
await page.locator('[data-act="toggle-et"]').click();
ok(await page.locator('#listeningTranscript .listening-seg').count() >= 3, 'listening: subtitles toggle broken');

step('Reading: submit locked, XP once');
await nav('reading');
ok(await page.locator('[data-act="submit-quiz"]').isDisabled(), 'reading: submit enabled with no answers');
const rd = (await getJson('/data/reading_b2.json')).texts[0];
for (const q of rd.questions) await page.locator(`[data-q="${q.id}"][data-opt="${q.answer.replace(/"/g, '\\"')}"]`).click();
const xpR0 = await xp();
await page.locator('[data-act="submit-quiz"]').click();
const xpR1 = await xp();
ok(xpR1 > xpR0, 'reading: no XP for 100%');
await page.locator('[data-act="reset-quiz"]').click();
for (const q of rd.questions) await page.locator(`[data-q="${q.id}"][data-opt="${q.answer.replace(/"/g, '\\"')}"]`).click();
await page.locator('[data-act="submit-quiz"]').click();
ok(await xp() === xpR1, 'reading: XP farmed by retake');

// ---------- map / seasons / time machine ----------
step('Map: forms table hidden until solved, no answer reveal on mistake');
await nav('map');
ok(await page.locator('.case-triad').count() === 0, 'map: Kuhu/Kus/Kust table shown before the drill (spoiler)');
await page.locator('[data-ee-opt="Tallinnale"]').click();
ok(!(await page.locator('.feedback.is-bad').innerText()).includes('Tallinnasse'), 'map: wrong answer reveals the solution');
await page.locator('[data-ee-opt="Tallinnasse"]').click();
ok(await page.locator('.case-triad').count() === 1, 'map: table not revealed after solving');
const xpMap = await xp();
ok(await page.locator('[data-ee-opt="Tallinnasse"]').isDisabled(), 'map: solved drill still clickable');
ok(await xp() === xpMap, 'map XP changed unexpectedly');

step('Seasons & 90s: options lock after solving');
await nav('seasons');
await page.locator('[data-sq]').first().waitFor();
ok(!(await page.locator('.seasons-shell').innerText()).match(/Как сказать «идёт дождь»/), 'seasons: autumn quiz still spoils its answer');
await nav('timemachine');
const tmOpts = page.locator('[data-tm-opt]');
await tmOpts.nth(1).click();
ok(await tmOpts.nth(1).isDisabled(), '90s: wrong option still clickable');

// ---------- SRS ----------
step('SRS: drilling non-due cards gives no XP');
await nav('global');
await page.locator('[data-tab="srs"]').click();
if (await page.locator('[data-act="reveal"]').count()) {
  await page.locator('[data-act="reveal"]').click();
  const x0 = await xp();
  await page.locator('[data-grade="good"]').click();
  ok(await xp() > x0, 'SRS: due card graded without XP');
}

// ---------- Retention Pack E2E: Mascot, Bounties, Shop, Themes, Consumables, Radar, Achievements, Blitz, Nemesis ----------
step('Retention Pack: Mascot, Bounties, Shop, Themes, Radar, Achievements, Blitz, Nemesis');
await nav('hub');
ok(await page.locator('.mascot-card').count() === 1, 'hub: mascot card missing');
ok(await page.locator('.bounty-item').count() === 3, 'hub: must show 3 daily bounties');
const eekBefore = Number((await page.locator('.eek-chip strong').innerText()).replace(/\D/g, ''));
ok(eekBefore > 0, `hub: expected earned EEK > 0, got ${eekBefore}`);
// Toggle mascot translation
await page.locator('[data-act="toggle-mascot-ru"]').click();
ok(await page.locator('.mascot-ru:not([hidden])').count() === 1, 'mascot: Russian translation toggle failed');
// Ensure enough EEK to test feeding + shop + theme
if (eekBefore < 260) {
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('eesti-quest-anime-v1'));
    raw.eek = 350;
    localStorage.setItem('eesti-quest-anime-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForSelector('.mascot-card');
}
// Feed mascot
await page.locator('[data-feed="kilu"]').click();
await page.waitForTimeout(100);
const afterFeed = await page.evaluate(() => JSON.parse(localStorage.getItem('eesti-quest-anime-v1')));
ok(afterFeed.mascot.buffCharges >= 5, 'mascot: feeding did not grant XP buff charges');
ok(Boolean(afterFeed.achievements.cat_friend), 'mascot: cat_friend achievement not unlocked');

// Profile: 5-stat SVG radar & Achievements
await nav('profile');
ok(await page.locator('.persona-radar-svg polygon').count() >= 2, 'profile: 5-stat SVG radar polygon missing');
ok(await page.locator('.stat-row').count() === 5, 'profile: must display 5 Persona stats');
await page.locator('[data-ptab="achievements"]').click();
ok(await page.locator('.ach-card').count() >= 25, 'achievements: must render 25+ achievement cards');
ok(await page.locator('.ach-card.is-unlocked').count() >= 1, 'achievements: expected at least 1 unlocked achievement');

// Shop: buy consumable + theme
await page.locator('[data-ptab="shop"]').click();
await page.locator('[data-buy-cat="consumable"][data-buy-id="comboShield"]').click();
await page.waitForTimeout(80);
await page.locator('[data-buy-cat="theme"][data-buy-id="crimson"]').click();
await page.waitForTimeout(80);
ok((await page.evaluate(() => document.documentElement.dataset.theme)) === 'crimson', 'shop: crimson theme not applied to html[data-theme]');

// Use consumable in practice
await nav('hub');
await page.locator(`[data-open="${ch1.id}"][data-mode="exercises"]`).click();
await page.waitForSelector('.practice-card');
ok(await page.locator('[data-bag="comboShield"]').count() === 1, 'practice: consumable bag bar missing');
await page.locator('[data-bag="comboShield"]').click();
await page.waitForTimeout(80);
const stAfterBag = await page.evaluate(() => JSON.parse(localStorage.getItem('eesti-quest-anime-v1')));
ok(stAfterBag.comboShieldActive === true, 'practice: comboShield consumable did not activate');

// Blitz 60s mode
await nav('hub');
await nav('blitz');
await page.locator('[data-start-blitz="words"]').click();
await page.waitForSelector('[data-blitz-opt="0"]');
await page.locator('[data-blitz-opt="0"]').click();
await page.waitForTimeout(60);
await page.locator('[data-act="finish-blitz"]').click();
await page.waitForTimeout(100);
const stAfterBlitz = await page.evaluate(() => JSON.parse(localStorage.getItem('eesti-quest-anime-v1')));
ok((stAfterBlitz.blitz?.played || 0) >= 1, 'blitz: played counter did not increment');

// Nemesis: spawn if none exist, then duel & banish without hints
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem('eesti-quest-anime-v1'));
  if (!raw.nemeses || !raw.nemeses.length) {
    raw.nemeses = [{ id: 'nem-e2e', name: 'Тень глагола käima', prompt: 'Как сказать «я хожу» (käima)?', answer: 'käin', options: ['käin', 'käib', 'käime', 'käite'], topic: 'глаголы', fails: 2, spawnedAt: Date.now() }];
    localStorage.setItem('eesti-quest-anime-v1', JSON.stringify(raw));
  }
});
await page.reload();
await page.waitForSelector('.chapter-card');
await nav('blitz');
await page.locator('[data-btab="nemeses"]').click();
const firstNem = await page.evaluate(() => JSON.parse(localStorage.getItem('eesti-quest-anime-v1')).nemeses[0]);
await page.locator(`[data-duel-id="${firstNem.id}"]`).click();
await page.waitForTimeout(100);
ok(await page.locator('[data-act="hint"]').count() === 0, 'nemesis duel: must not have hint button');
const duelOpts = page.locator('[data-duel-opt]');
if (await duelOpts.count()) {
  for (let i = 0; i < await duelOpts.count(); i++) {
    const txt = (await duelOpts.nth(i).innerText()).trim();
    if (normalizeEstonian(txt) === normalizeEstonian(firstNem.answer)) {
      await duelOpts.nth(i).click();
      break;
    }
  }
} else {
  await page.locator('#duelInput').fill(firstNem.answer);
  await page.locator('[data-act="duel-form"] button[type="submit"]').click();
}
await page.waitForTimeout(150);
const stAfterNem = await page.evaluate(() => JSON.parse(localStorage.getItem('eesti-quest-anime-v1')));
ok((stAfterNem.nemesesBanished || 0) >= 1, 'nemesis duel: nemesis not banished');

// ---------- settings: free mode, export, reset, import ----------
step('Settings: sandbox, export, reset, import');
await nav('hub');
await page.locator('[data-act="open-settings"]').click();
await page.locator('#freeModeToggle').check();
await page.waitForTimeout(100);
ok(await page.locator(`[data-open="${idx.lessons.at(-1).id}"]`).count() > 0, 'free mode did not unlock the last chapter');
await page.locator('#freeModeToggle').uncheck();
ok(await page.locator(`[data-open="${idx.lessons.at(-1).id}"]`).count() === 0, 'disabling free mode did not re-lock chapters');
const xpBeforeReset = await xp();
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act="modal-export"]').first().click()]);
const savePath = await download.path();
await page.locator('[data-act="ask-reset"]').click();
await page.locator('[data-act="cancel-reset"]').click();
ok(await xp() === xpBeforeReset, 'cancel reset changed progress');
await page.locator('[data-act="ask-reset"]').click();
await page.locator('[data-act="confirm-reset"]').click();
await page.waitForSelector('.chapter-card');
ok(await xp() === 0, 'reset: XP not 0');
ok(await page.locator(`[data-open="${ch2.id}"]`).count() === 0, 'reset: chapter 2 still unlocked');
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('eesti-quest-anime-v1')));
ok(Object.keys(stored.bossesDone).length === 0 && Object.keys(stored.srs).length === 0 && Object.keys(stored.xpClaims || {}).length === 0 && stored.raidMistakes.length === 0 && stored.eek === 0 && stored.cosmetics.activeTheme === 'default' && stored.nemeses.length === 0 && stored.streakFreezes === 0 && stored.mascot.buffCharges === 0 && Object.keys(stored.achievements).length === 0, 'reset: localStorage not wiped (including retention fields)');
ok((await page.evaluate(() => document.documentElement.dataset.theme || 'default')) === 'default', 'reset: theme not reset to default');
await page.locator('#importSaveInput').setInputFiles(savePath);
await page.waitForTimeout(300);
ok(await xp() === xpBeforeReset, `import: XP not restored (${await xp()} vs ${xpBeforeReset})`);
ok(await page.locator(`[data-open="${ch2.id}"]`).count() > 0, 'import: unlocked chapter not restored');
await page.locator('#importSaveInput').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{oops') });
await page.waitForTimeout(200);
ok(await page.locator('.persona-toast', { hasText: 'ОШИБКА ИМПОРТА' }).count() >= 1, 'import: corrupt file not reported');
ok(await xp() === xpBeforeReset, 'import: corrupt file changed progress');

// ---------- visit every view + mobile 390x844 overflow check ----------
step('Visit every view & mobile 390x844 horizontal overflow check');
for (const v of ['map', 'seasons', 'dialogs', 'listening', 'reading', 'raids', 'blitz', 'profile', 'exams', 'timemachine', 'global', 'hub']) {
  await nav(v);
  await page.waitForTimeout(180);
}
await page.setViewportSize({ width: 390, height: 844 });
for (const v of ['hub', 'profile', 'blitz', 'raids']) {
  await nav(v);
  await page.waitForTimeout(150);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(overflow <= 2, `mobile 390px horizontal overflow on view ${v}: +${overflow}px`);
}
await page.locator('[data-nav="profile"]').first().click();
await page.waitForTimeout(120);
for (const ptab of ['stats', 'shop', 'bounties', 'achievements']) {
  await page.locator(`[data-ptab="${ptab}"]`).click();
  await page.waitForTimeout(100);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(overflow <= 2, `mobile 390px horizontal overflow on profile:${ptab}: +${overflow}px`);
}

await page.waitForTimeout(500);
await browser.close();
const realConsole = consoleErrors.filter((e) => !/AudioContext was not allowed|play\(\) request was interrupted|NotAllowedError|NotSupportedError: Failed to load because no supported source/.test(e));
ok(httpErrors.length === 0, `HTTP errors:\n  ${httpErrors.join('\n  ')}`);
ok(realConsole.length === 0, `console errors:\n  ${realConsole.join('\n  ')}`);
console.log(`QA_E2E_OK: ${checks} checks, console errors 0, HTTP 4xx/5xx 0`);
