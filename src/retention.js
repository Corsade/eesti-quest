import {
  THEMES,
  TITLES,
  MASCOT_SKINS,
  SHOP_CONSUMABLES,
  MASCOT_TREATS,
  ACHIEVEMENTS,
  getPersonaStats,
  ensureDailyBounties,
  claimBountyChest,
  buyShopItem,
  equipCosmetic,
  feedMascot,
  getActiveTitleLabel,
  levelForXp,
} from './state.js';
import { playSfx } from './audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

export function applyTheme(state) {
  if (typeof document === 'undefined') return;
  const id = state?.cosmetics?.activeTheme || 'default';
  document.documentElement.dataset.theme = id;
  const themeColors = {
    default: '#0c1220',
    neon: '#080b18',
    crimson: '#14090e',
    winter: '#0a1626',
  };
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', themeColors[id] || '#0c1220');
}

const MASCOT_PHRASES = {
  morning: [
    { et: 'Tere hommikust! Kohv on valmis — teeme ühe peatüki läbi?', ru: 'Доброе утро! Кофе готов — пройдём одну главу?' },
    { et: 'Hommikune õppimine annab jõudu terveks päevaks!', ru: 'Утренняя учёба даёт силы на весь день!' },
  ],
  day: [
    { et: 'Päev on täies hoos! Proovi 60-sekundilist Blitzi!', ru: 'День в разгаре! Попробуй 60-секундный Блиц!' },
    { et: 'Väike samm iga päev viib B2-tasemeni!', ru: 'Маленький шаг каждый день ведёт к уровню B2!' },
  ],
  evening: [
    { et: 'Tere õhtust! Kordame mõned SRS-kaardid enne und?', ru: 'Добрый вечер! Повторим пару SRS-карточек перед сном?' },
    { et: 'Õhtune Tallinn särab — hea aeg uueks dialoogiks!', ru: 'Вечерний Таллин сияет — отличное время для нового диалога!' },
  ],
  night: [
    { et: 'Öökull! Hiline õppimine on tõeline pühendumus!', ru: 'Ночная сова! Поздняя учёба — настоящая преданность делу!' },
    { et: 'Tasa ja targu — öösel jäävad käänded eriti hästi meelde!', ru: 'Потихоньку-полегоньку — ночью падежи запоминаются особенно хорошо!' },
  ],
  streak: [
    { et: 'Võimas seeria! Ära lase tulel kustuda!', ru: 'Мощная серия! Не дай огню погаснуть!' },
  ],
  buff: [
    { et: 'Njämm! +15% XP on aktiivne — lähme lahingusse!', ru: 'Ням! +15% XP активно — идём в бой!' },
  ],
};

export function getMascotPhrase(state, hour = new Date().getHours()) {
  if (state?.mascot?.buffCharges > 0) return MASCOT_PHRASES.buff[0];
  if ((state?.dailyRaid?.streak || 0) >= 3 && hour % 2 === 0) return MASCOT_PHRASES.streak[0];
  const bucket = hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'day' : hour < 23 ? 'evening' : 'night';
  const list = MASCOT_PHRASES[bucket];
  return list[hour % list.length];
}

export function getSkinMeta(state) {
  const id = state?.cosmetics?.activeSkin || 'classic';
  return MASCOT_SKINS.find((s) => s.id === id) || MASCOT_SKINS[0];
}

export function renderMascotWidgetHtml(state) {
  const skin = getSkinMeta(state);
  const phrase = getMascotPhrase(state);
  const buff = state?.mascot?.buffCharges || 0;
  return `
    <div class="mascot-card skin-${esc(skin.id)}" data-mascot-widget>
      <div class="mascot-avatar-wrap">
        <img class="hub-mascot" src="/assets/sprites/mascot_happy.png" alt="Hõbekass" />
        ${skin.badge ? `<span class="mascot-skin-badge" aria-hidden="true">${skin.badge}</span>` : ''}
      </div>
      <button type="button" class="mascot-bubble" data-act="toggle-mascot-ru" title="Нажми для перевода">
        <span class="mascot-et" lang="et">«${esc(phrase.et)}»</span>
        <span class="mascot-ru" hidden>${esc(phrase.ru)}</span>
        <small class="mascot-hint">Нажми для перевода</small>
      </button>
      ${buff > 0 ? `<div class="mascot-buff-pill">${esc(state.mascot.buffName || '🐟 +15% XP')} · ещё ${buff}</div>` : ''}
      <div class="mascot-treats-row">
        ${MASCOT_TREATS.map((t) => `
          <button type="button" class="treat-chip" data-feed="${esc(t.id)}" ${(state.eek || 0) < t.price ? 'disabled' : ''} title="${esc(t.name)}: ${esc(t.desc)}">
            ${t.icon} ${t.price} EEK
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

export function bindMascotWidget(container, state, onUpdate) {
  const bubble = container.querySelector('[data-act="toggle-mascot-ru"]');
  if (bubble) {
    bubble.onclick = () => {
      const ru = bubble.querySelector('.mascot-ru');
      const hint = bubble.querySelector('.mascot-hint');
      if (!ru) return;
      const show = ru.hidden;
      ru.hidden = !show;
      if (hint) hint.textContent = show ? 'Скрыть перевод' : 'Нажми для перевода';
    };
  }
  container.querySelectorAll('[data-feed]').forEach((btn) => {
    btn.onclick = () => {
      const res = feedMascot(state, btn.dataset.feed);
      if (res.ok) {
        playSfx('ok');
        onUpdate();
      }
    };
  });
}

export function renderBountiesBannerHtml(state) {
  const b = ensureDailyBounties(state);
  const doneCount = b.tasks.filter((t) => (t.progress || 0) >= t.target).length;
  const allDone = doneCount === b.tasks.length && b.tasks.length > 0;
  return `
    <section class="panel bounties-strip" data-bounties-box>
      <div class="bounties-head">
        <div>
          <span class="badge">📋 КОНТРАКТЫ ДНЯ (${doneCount}/${b.tasks.length})</span>
          <span class="muted" style="font-size:0.82rem;margin-left:8px">Закрой все 3 → +80 XP, +60 EEK и ❄️ Щит стрика</span>
        </div>
        ${allDone && !b.chestClaimed
          ? `<button type="button" class="btn-primary" data-act="claim-bounty-chest">🎁 Открыть сундук!</button>`
          : b.chestClaimed
            ? `<span class="badge" style="background:rgba(16,185,129,0.22);color:#6ee7b7">✓ Сундук получен</span>`
            : `<span class="muted" style="font-size:0.8rem">❄️ Щитов стрика: <strong>${state.streakFreezes || 0}</strong></span>`}
      </div>
      <div class="bounties-grid">
        ${b.tasks.map((t) => {
          const p = Math.min(t.target, t.progress || 0);
          const pct = Math.round((p / t.target) * 100);
          const done = p >= t.target;
          return `
            <div class="bounty-item ${done ? 'is-done' : ''}">
              <div class="bounty-top">
                <span>${t.icon} ${esc(t.label)}</span>
                <strong>${done ? '✓' : `${p}/${t.target}`}</strong>
              </div>
              <div class="hp-track"><div class="hp-fill ${done ? 'is-player' : 'is-sp'}" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

export function bindBountiesBanner(container, state, onUpdate) {
  const claim = container.querySelector('[data-act="claim-bounty-chest"]');
  if (claim) {
    claim.onclick = () => {
      const res = claimBountyChest(state);
      if (res) {
        playSfx('allout');
        onUpdate();
      }
    };
  }
}

export function buildStatsRadarSvg(statsList) {
  const cx = 140;
  const cy = 128;
  const maxR = 82;
  const n = statsList.length;
  const pointAt = (idx, ratio) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / n;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
  };
  const rings = [0.2, 0.4, 0.6, 0.8, 1].map((r) => {
    const pts = statsList.map((_, i) => pointAt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" class="radar-ring" />`;
  }).join('');
  const axes = statsList.map((_, i) => {
    const [x, y] = pointAt(i, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="radar-axis" />`;
  }).join('');
  const polyPts = statsList.map((s, i) => {
    const ratio = 0.2 + ((s.rank - 1 + s.pct / 100) / 4) * 0.8;
    return pointAt(i, Math.min(1, ratio)).map((v) => v.toFixed(1)).join(',');
  }).join(' ');
  const dots = statsList.map((s, i) => {
    const ratio = 0.2 + ((s.rank - 1 + s.pct / 100) / 4) * 0.8;
    const [x, y] = pointAt(i, Math.min(1, ratio));
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" class="radar-dot" />`;
  }).join('');
  const labels = statsList.map((s, i) => {
    const [x, y] = pointAt(i, 1.24);
    const anchor = Math.abs(x - cx) < 10 ? 'middle' : x > cx ? 'start' : 'end';
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}" class="radar-label">${s.icon} ${esc(s.label)} (${s.rank})</text>`;
  }).join('');

  return `
    <svg class="persona-radar-svg" viewBox="0 0 280 256" role="img" aria-label="Радар 5 статов протагониста">
      ${rings}
      ${axes}
      <polygon points="${polyPts}" class="radar-fill" />
      ${dots}
      ${labels}
    </svg>
  `;
}

export function renderProfileAndShop(root, { state, onHeaderUpdate, initialTab = 'stats' }) {
  let tab = initialTab;
  let shopNotice = '';

  function draw() {
    const statsList = getPersonaStats(state);
    const lvl = levelForXp(state.xp);
    const titleLabel = getActiveTitleLabel(state);
    const unlockedAch = Object.keys(state.achievements || {}).length;

    let bodyHtml = '';
    if (tab === 'stats') {
      bodyHtml = `
        <div class="profile-stats-layout">
          <div class="panel radar-panel">
            <span class="badge">PERSONA 5 · 5 СТАТОВ</span>
            <h2 style="margin:8px 0 4px">${esc(titleLabel)} · LVL ${lvl.level}</h2>
            <p class="muted" style="margin:0 0 12px">Баланс: <strong>🪙 ${state.eek || 0} EEK</strong> · Рекорд Блица: <strong>${Math.max(state.blitz?.bestWords || 0, state.blitz?.bestCases || 0)}</strong> · Изгнано Теней: <strong>${state.nemesesBanished || 0}</strong></p>
            ${buildStatsRadarSvg(statsList)}
          </div>
          <div class="panel stats-list-panel">
            <h3>Ранги и пассивные бонусы</h3>
            <div class="stats-rows">
              ${statsList.map((s) => `
                <div class="stat-row">
                  <div class="stat-row-head">
                    <strong>${s.icon} ${esc(s.label)}</strong>
                    <span class="badge">Ранг ${s.rank}/5 · ${s.points} очк.</span>
                  </div>
                  <div class="hp-track"><div class="hp-fill is-sp" style="width:${s.pct}%"></div></div>
                  <div class="muted" style="font-size:0.8rem">Пассивка: ${esc(s.rank > 1 ? s.bonusText : 'Откроется на ранге 2 (' + s.bonusText + ')')}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="panel" style="margin-top:14px">
          <h3 style="margin-top:0">Быстрое переключение косметики</h3>
          <div class="cosmetic-quick-grid">
            <div>
              <div class="muted" style="font-size:0.82rem;margin-bottom:6px">Титул в HUD:</div>
              <div class="row-actions" style="margin-top:0">
                ${(state.cosmetics?.ownedTitles || ['algaja']).map((id) => {
                  const t = TITLES.find((x) => x.id === id);
                  if (!t) return '';
                  return `<button type="button" class="nav-pill ${state.cosmetics.activeTitle === id ? 'is-active' : ''}" data-equip-cat="title" data-equip-id="${esc(id)}">${esc(t.label)}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="muted" style="font-size:0.82rem;margin-bottom:6px">Тема оформления:</div>
              <div class="row-actions" style="margin-top:0">
                ${(state.cosmetics?.ownedThemes || ['default']).map((id) => {
                  const t = THEMES.find((x) => x.id === id);
                  if (!t) return '';
                  return `<button type="button" class="nav-pill ${state.cosmetics.activeTheme === id ? 'is-active' : ''}" data-equip-cat="theme" data-equip-id="${esc(id)}">${esc(t.name)}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="muted" style="font-size:0.82rem;margin-bottom:6px">Скин Hõbekass:</div>
              <div class="row-actions" style="margin-top:0">
                ${(state.cosmetics?.ownedSkins || ['classic']).map((id) => {
                  const s = MASCOT_SKINS.find((x) => x.id === id);
                  if (!s) return '';
                  return `<button type="button" class="nav-pill ${state.cosmetics.activeSkin === id ? 'is-active' : ''}" data-equip-cat="skin" data-equip-id="${esc(id)}">${s.badge} ${esc(s.name)}</button>`;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (tab === 'shop') {
      const inv = state.inventory || {};
      const cos = state.cosmetics || {};
      bodyHtml = `
        ${shopNotice ? `<div class="feedback is-ok" style="margin-bottom:12px">${esc(shopNotice)}</div>` : ''}
        <div class="panel" style="margin-bottom:14px">
          <div class="shop-bal-bar">
            <div>
              <span class="badge">🪙 БАЛАНС</span>
              <h2 style="margin:6px 0 0">${state.eek || 0} EEK</h2>
            </div>
            <div class="muted" style="font-size:0.84rem">
              Инвентарь: ☕ ${inv.coffee || 0} · ✂️ ${inv.fifty || 0} · 🛡 ${inv.comboShield || 0} · ❄️ ${state.streakFreezes || 0}
            </div>
          </div>
        </div>

        <h3 class="shop-sec-title">🎒 Боевые расходники</h3>
        <div class="shop-grid">
          ${SHOP_CONSUMABLES.map((item) => {
            const count = item.id === 'streakFreeze' ? (state.streakFreezes || 0) : (inv[item.id] || 0);
            const canBuy = (state.eek || 0) >= item.price;
            return `
              <div class="panel shop-card">
                <div class="shop-card-top">
                  <strong>${item.icon} ${esc(item.name)}</strong>
                  <span class="badge">В сумке: ${count}</span>
                </div>
                <p class="muted" style="margin:6px 0 10px;font-size:0.84rem">${esc(item.desc)}</p>
                <button type="button" class="btn-primary" data-buy-cat="consumable" data-buy-id="${esc(item.id)}" ${canBuy ? '' : 'disabled'}>Купить · ${item.price} EEK</button>
              </div>
            `;
          }).join('')}
        </div>

        <h3 class="shop-sec-title">🐱 Угощения для Hõbekass (+15% XP)</h3>
        <div class="shop-grid">
          ${MASCOT_TREATS.map((t) => {
            const canBuy = (state.eek || 0) >= t.price;
            return `
              <div class="panel shop-card">
                <strong>${t.icon} ${esc(t.name)}</strong>
                <p class="muted" style="margin:6px 0 10px;font-size:0.84rem">${esc(t.desc)}</p>
                <button type="button" class="btn-primary" data-feed-shop="${esc(t.id)}" ${canBuy ? '' : 'disabled'}>Угостить · ${t.price} EEK</button>
              </div>
            `;
          }).join('')}
        </div>

        <h3 class="shop-sec-title">🎨 Темы оформления</h3>
        <div class="shop-grid">
          ${THEMES.map((t) => {
            const owned = (cos.ownedThemes || []).includes(t.id);
            const active = cos.activeTheme === t.id;
            const canBuy = owned || (state.eek || 0) >= t.price;
            return `
              <div class="panel shop-card ${active ? 'is-equipped' : ''}">
                <div class="shop-card-top">
                  <strong>${esc(t.name)}</strong>
                  ${active ? '<span class="badge">АКТИВНА</span>' : ''}
                </div>
                <p class="muted" style="margin:6px 0 10px;font-size:0.84rem">${esc(t.desc)}</p>
                <button type="button" class="${active ? 'btn-ghost' : 'btn-primary'}" data-buy-cat="theme" data-buy-id="${esc(t.id)}" ${active || !canBuy ? 'disabled' : ''}>${active ? 'Выбрана ✓' : owned ? 'Применить' : `Купить · ${t.price} EEK`}</button>
              </div>
            `;
          }).join('')}
        </div>

        <h3 class="shop-sec-title">🏷 Титулы рядом с уровнем</h3>
        <div class="shop-grid">
          ${TITLES.map((t) => {
            const owned = (cos.ownedTitles || []).includes(t.id);
            const active = cos.activeTitle === t.id;
            const canBuy = owned || (state.eek || 0) >= t.price;
            return `
              <div class="panel shop-card ${active ? 'is-equipped' : ''}">
                <div class="shop-card-top">
                  <strong>${esc(t.label)}</strong>
                  ${active ? '<span class="badge">НАДЕТ</span>' : ''}
                </div>
                <p class="muted" style="margin:6px 0 10px;font-size:0.84rem">${esc(t.desc)}</p>
                <button type="button" class="${active ? 'btn-ghost' : 'btn-primary'}" data-buy-cat="title" data-buy-id="${esc(t.id)}" ${active || !canBuy ? 'disabled' : ''}>${active ? 'Активен ✓' : owned ? 'Надеть' : `Купить · ${t.price} EEK`}</button>
              </div>
            `;
          }).join('')}
        </div>

        <h3 class="shop-sec-title">🐱 Скины для Hõbekass</h3>
        <div class="shop-grid">
          ${MASCOT_SKINS.map((s) => {
            const owned = (cos.ownedSkins || []).includes(s.id);
            const active = cos.activeSkin === s.id;
            const canBuy = owned || (state.eek || 0) >= s.price;
            return `
              <div class="panel shop-card ${active ? 'is-equipped' : ''}">
                <div class="shop-card-top">
                  <strong>${s.badge} ${esc(s.name)}</strong>
                  ${active ? '<span class="badge">АКТИВЕН</span>' : ''}
                </div>
                <p class="muted" style="margin:6px 0 10px;font-size:0.84rem">${esc(s.desc)}</p>
                <button type="button" class="${active ? 'btn-ghost' : 'btn-primary'}" data-buy-cat="skin" data-buy-id="${esc(s.id)}" ${active || !canBuy ? 'disabled' : ''}>${active ? 'Надет ✓' : owned ? 'Надеть' : `Купить · ${s.price} EEK`}</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (tab === 'bounties') {
      bodyHtml = renderBountiesBannerHtml(state);
    } else {
      bodyHtml = `
        <div class="panel" style="margin-bottom:14px">
          <span class="badge">🏆 ВИТРИНА ТРОФЕЕВ</span>
          <h2 style="margin:6px 0 4px">Открыто достижений: ${unlockedAch} / ${ACHIEVEMENTS.length}</h2>
          <p class="muted" style="margin:0">Каждая медаль даёт бонусные XP и эстонские кроны (EEK).</p>
        </div>
        <div class="ach-grid">
          ${ACHIEVEMENTS.map((a) => {
            const unlocked = Boolean(state.achievements?.[a.id]);
            const [cur, max] = a.progress(state);
            const pct = Math.round((cur / Math.max(1, max)) * 100);
            return `
              <div class="panel ach-card ${unlocked ? 'is-unlocked' : 'is-locked'}">
                <div class="ach-head">
                  <span class="ach-icon">${a.icon}</span>
                  <div>
                    <strong>${esc(a.title)}</strong>
                    <div class="muted" style="font-size:0.82rem">${esc(a.desc)}</div>
                  </div>
                </div>
                <div class="hp-track" style="margin:8px 0 4px"><div class="hp-fill ${unlocked ? 'is-player' : 'is-sp'}" style="width:${unlocked ? 100 : pct}%"></div></div>
                <div class="ach-foot">
                  <span>${unlocked ? '✓ Получено' : `${cur} / ${max}`}</span>
                  <span>+${a.rewardXp} XP · +${a.rewardEek} EEK</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <section class="profile-shell">
        <div class="sub-tabs" role="tablist">
          <button type="button" class="vn-tab ${tab === 'stats' ? 'is-active' : ''}" data-ptab="stats">📊 5 Статов</button>
          <button type="button" class="vn-tab ${tab === 'shop' ? 'is-active' : ''}" data-ptab="shop">🛒 Магазин (${state.eek || 0} EEK)</button>
          <button type="button" class="vn-tab ${tab === 'bounties' ? 'is-active' : ''}" data-ptab="bounties">📋 Контракты</button>
          <button type="button" class="vn-tab ${tab === 'achievements' ? 'is-active' : ''}" data-ptab="achievements">🏆 Ачивки (${unlockedAch}/${ACHIEVEMENTS.length})</button>
        </div>
        ${bodyHtml}
      </section>
    `;

    root.querySelectorAll('[data-ptab]').forEach((b) => {
      b.onclick = () => { tab = b.dataset.ptab; shopNotice = ''; draw(); };
    });
    root.querySelectorAll('[data-equip-cat]').forEach((b) => {
      b.onclick = () => {
        if (equipCosmetic(state, b.dataset.equipCat, b.dataset.equipId)) {
          applyTheme(state);
          playSfx('ok');
          onHeaderUpdate();
          draw();
        }
      };
    });
    root.querySelectorAll('[data-buy-cat]').forEach((b) => {
      b.onclick = () => {
        const res = buyShopItem(state, b.dataset.buyCat, b.dataset.buyId);
        if (res.ok) {
          applyTheme(state);
          playSfx('ok');
          shopNotice = res.equipped ? `Применено: ${res.item.name || res.item.label}` : `Куплено: ${res.item.name || res.item.label}`;
          onHeaderUpdate();
          draw();
        }
      };
    });
    root.querySelectorAll('[data-feed-shop]').forEach((b) => {
      b.onclick = () => {
        const res = feedMascot(state, b.dataset.feedShop);
        if (res.ok) {
          playSfx('ok');
          shopNotice = `Hõbekass угощён: ${res.treat.name} (+15% XP)`;
          onHeaderUpdate();
          draw();
        }
      };
    });
    bindBountiesBanner(root, state, () => { onHeaderUpdate(); draw(); });
  }

  draw();
  return () => {};
}
