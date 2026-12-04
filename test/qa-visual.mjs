// Visual/layout QA: every top-level view, lesson views, raid battle and modals
// in all 4 themes at desktop 1440x900 and phone 390x844.
// Usage: BASE_URL=http://127.0.0.1:4180 SHOTS=/tmp/vis node test/qa-visual.mjs
// Automated checks per screen: horizontal overflow, elements leaking past the
// viewport, broken images, WCAG text contrast (<3:1 on solid backgrounds),
// clipped button labels. Screenshots are written for manual/vision review.
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:4180').replace(/\/$/, '');
const SHOTS = process.env.SHOTS || '';
const THEMES = (process.env.THEMES || 'default,neon,crimson,winter').split(',');
const VPS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const VIEWS = ['hub', 'map', 'seasons', 'dialogs', 'listening', 'reading', 'raids', 'blitz', 'profile', 'shop', 'exams', 'timemachine', 'global'];
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
const problems = [];
const errors = [];

async function seed(page, theme) {
  await page.goto(BASE + '/');
  await page.waitForSelector('.chapter-card');
  await page.evaluate((theme) => {
    const k = 'eesti-quest-anime-v1';
    const s = JSON.parse(localStorage.getItem(k) || '{}');
    s.freeMode = true;
    s.xp = 4200; s.eek = 999;
    s.cosmetics = { ownedThemes: ['default', 'neon', 'crimson', 'winter'], activeTheme: theme, ownedTitles: ['algaja'], activeTitle: 'algaja', ownedSkins: ['classic'], activeSkin: 'classic' };
    localStorage.setItem(k, JSON.stringify(s));
  }, theme);
  await page.reload();
  await page.waitForSelector('.chapter-card');
}

const AUDIT = () => {
  const vw = window.innerWidth;
  const out = { overflowX: document.documentElement.scrollWidth - vw, leaks: [], broken: [], lowContrast: [], clipped: [] };
  const sel = (el) => (el.id ? `#${el.id}` : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') || el.tagName.toLowerCase();
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; };
  const inScroller = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 2 && !inScroller(el) && getComputedStyle(el).position !== 'fixed') out.leaks.push(`${sel(el)} right=${Math.round(r.right)}`);
  }
  for (const img of document.images) if (img.complete && img.naturalWidth === 0 && visible(img)) out.broken.push(img.getAttribute('src'));
  const parse = (c) => { const k = c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); if (k) return { r: k[1] * 255, g: k[2] * 255, b: k[3] * 255, a: k[4] ? Number(k[4]) : 1 }; const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => {
    const layers = [];
    for (let p = el; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; // gradient/image: undecidable
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 0.99) break; }
    }
    let base = { r: 255, g: 255, b: 255 };
    for (const c of layers.reverse()) base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) };
    return base;
  };
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    if (own.length < 2) continue;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color); const bg = bgOf(el);
    if (!fg || !bg) continue;
    const fgc = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
    const L1 = lum(fgc), L2 = lum(bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    if (ratio < 3) { const key = sel(el) + Math.round(ratio * 10); if (!seen.has(key)) { seen.add(key); out.lowContrast.push(`${sel(el)} ${ratio.toFixed(2)} «${own.slice(0, 30)}»`); } }
  }
  for (const b of document.querySelectorAll('button, .nav-pill, .btn-primary, .btn-ghost')) {
    if (!visible(b)) continue;
    if (b.scrollWidth > b.clientWidth + 2 && getComputedStyle(b).overflow !== 'visible') out.clipped.push(`${sel(b)} «${b.innerText.slice(0, 30)}»`);
  }
  out.leaks = out.leaks.slice(0, 8); out.lowContrast = out.lowContrast.slice(0, 12); out.clipped = out.clipped.slice(0, 8);
  return out;
};

async function check(page, theme, vp, name) {
  await page.waitForTimeout(350);
  const a = await page.evaluate(AUDIT);
  const tag = `${theme}/${vp}/${name}`;
  if (a.overflowX > 1) problems.push(`${tag}: horizontal overflow ${a.overflowX}px`);
  for (const l of a.leaks) problems.push(`${tag}: leak ${l}`);
  for (const b of a.broken) problems.push(`${tag}: broken img ${b}`);
  for (const c of a.lowContrast) problems.push(`${tag}: low contrast ${c}`);
  for (const c of a.clipped) problems.push(`${tag}: clipped ${c}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${theme}_${vp}_${name}.png`, fullPage: vp === 'phone' ? false : false });
}

async function nav(page, view) {
  const btn = page.locator(`[data-nav="${view}"]`).first();
  if (!(await btn.count())) return false;
  // on phone the nav may be a horizontal scroller: scroll the pill into view first
  await btn.scrollIntoViewIfNeeded().catch(() => {});
  await btn.click();
  await page.waitForTimeout(250);
  await page.evaluate(() => window.scrollTo(0, 0));
  return true;
}

for (const theme of THEMES) {
  for (const [vp, size] of Object.entries(VPS)) {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${theme}/${vp}: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`${theme}/${vp}: pageerror ${e.message}`));
    page.on('response', (r) => { if (r.url().startsWith(BASE) && r.status() >= 400) errors.push(`${theme}/${vp}: ${r.status()} ${r.url()}`); });
    await seed(page, theme);
    const applied = await page.evaluate(() => document.documentElement.dataset.theme || 'default');
    if (applied !== theme) problems.push(`${theme}/${vp}: theme not applied (${applied})`);
    for (const v of VIEWS) {
      if (!(await nav(page, v))) { problems.push(`${theme}/${vp}: nav ${v} missing`); continue; }
      await check(page, theme, vp, v);
    }
    // settings modal
    await nav(page, 'hub');
    await page.locator('[data-act="open-settings"]').first().click();
    await check(page, theme, vp, 'settings');
    await page.locator('button[data-act="close-modal"]').first().click();
    await page.waitForTimeout(200);
    // lesson views: first chapter + a late B2 chapter
    for (const id of ['l01', 'tt16']) {
      await nav(page, 'hub');
      const card = page.locator(`[data-open^="${id}"]`).first();
      if (!(await card.count())) { problems.push(`${theme}/${vp}: chapter ${id} not openable`); continue; }
      await card.scrollIntoViewIfNeeded(); await card.click();
      await page.waitForTimeout(500);
      for (const lv of ['vn', 'exercises', 'boss', 'vocab']) {
        if (await nav(page, lv)) await check(page, theme, vp, `${id}-${lv}`);
      }
    }
    // a raid battle screen (leave the lesson nav first)
    await nav(page, 'hub');
    await nav(page, 'raids');
    const start = page.locator('[data-raid]').first();
    if (await start.count()) { await start.scrollIntoViewIfNeeded(); await start.click(); await page.waitForTimeout(1800); await check(page, theme, vp, 'raid-battle'); } else problems.push(`${theme}/${vp}: no raid start button`);
    await ctx.close();
  }
}
await browser.close();
console.log(problems.length ? problems.join('\n') : 'no automated layout problems');
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].join('\n') : 'no console/page/http errors');
console.log(`VISUAL_QA: ${problems.length} problems, ${new Set(errors).size} errors`);
