/* タスクカードバトル — duel engine, pack draw, CPU AI, simulation.
 * Pure logic, DOM-free. Works in browsers (window.Engine) and Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- cards ----------
  let CARDS = [];
  let BY_ID = {};
  function setCards(list) {
    CARDS = list.map(c => {
      const x = Object.assign({}, c);
      if (x.def_ !== undefined && x.def === undefined) x.def = x.def_;
      delete x.def_;
      return x;
    });
    BY_ID = {};
    CARDS.forEach(c => { BY_ID[c.id] = c; });
    return CARDS;
  }
  const card = id => BY_ID[id];
  const allCards = () => CARDS;

  // ---------- rng ----------
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // state-held rng (serializable)
  function srand(s) {
    s.rs = (s.rs + 0x6D2B79F5) >>> 0;
    let t = s.rs;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // ---------- default settings ----------
  const STARTER = ['s0-01', 's0-02', 's0-03', 's0-04', 's0-05', 's0-06', 's0-07', 's0-08', 's0-09', 's0-10'];
  function starterDeck() { return STARTER.concat(STARTER); }

  function x2(ids) { return ids.concat(ids); }
  // v9: stages 4-11 carry wall monsters (high DEF, low ATK)
  const DEFAULT_CPUS = [
    { id: 'c1', name: 'ドブネズミのチュウタ', ai: 10, deck: x2(STARTER) },
    { id: 'c2', name: 'もりのかりうど ケン', ai: 20,
      deck: x2(['s0-03', 's0-04', 's0-05', 's0-06', 's0-07', 's0-08', 's0-09', 's0-10']).concat(['s1-05', 's1-03', 's1-02', 's1-t2']) },
    { id: 'c3', name: 'ゴブリンおやぶん', ai: 30,
      deck: x2(['s0-05', 's0-07', 's0-08', 's0-09', 's0-10', 's1-01', 's1-03', 's1-05', 's1-t1', 's1-m2']) },
    { id: 'c4', name: 'てつのきし ガルド', ai: 45,
      deck: x2(['s1-01', 's1-03', 's1-04', 's1-06', 's1-07', 's1-08', 's1-09', 's1-m1', 's1-t1', 's1-t2']) },
    { id: 'c5', name: 'まじゅつし ミラ', ai: 55,
      deck: x2(['s1-07', 's1-09', 's1-10', 's2-01', 's2-03', 's2-28', 's2-09', 's2-m1', 's2-m2', 's2-m3']) },
    { id: 'c6', name: 'ほのおのけんとうし ザイン', ai: 65,
      deck: x2(['s2-02', 's2-30', 's2-05', 's2-07', 's2-08', 's2-10', 's3-01', 's3-02', 's2-t1', 's2-m1']) },
    { id: 'c7', name: 'こおりのじょおう セツナ', ai: 75,
      deck: x2(['s3-01', 's3-03', 's3-05', 's3-30', 's3-21', 's3-23', 's3-25', 's3-m6', 's3-t3', 's3-t4']) },
    { id: 'c8', name: 'あんこくきし ヴァルド', ai: 85,
      deck: x2(['s4-23', 's4-12', 's4-01', 's4-30', 's4-06', 's4-16', 's4-03', 's3-m8', 's3-t5', 's3-t3']) },
    { id: 'c9', name: 'りゅうつかい ドラガ', ai: 92,
      deck: x2(['s4-04', 's4-30', 's4-07', 's4-29', 's4-25', 's4-13', 's4-24', 's4-m4', 's4-m6', 's4-t5']) },
    { id: 'c10', name: 'デュエルの まおう', ai: 100,
      deck: x2(['s5-01', 's5-02', 's5-30', 's5-08', 's5-20', 's5-12', 's5-13', 's5-m2', 's5-t4', 's5-t3']) },
    { id: 'c11', name: 'いせきの はおう ラー', ai: 100,
      deck: x2(['s6-19', 's6-22', 's6-23', 's6-21', 's6-12', 's6-03', 's6-25', 's5-m8', 's5-t4', 's5-t5']) },
  ];

  // v8 default decks: a saved settings doc still holding exactly one of these gets the v9 deck (walls)
  const V8_DECKS = {
    c5: x2(['s1-07', 's1-09', 's1-10', 's2-01', 's2-03', 's2-06', 's2-09', 's2-m1', 's2-m2', 's2-m3']),
    c6: x2(['s2-02', 's2-04', 's2-05', 's2-07', 's2-08', 's2-10', 's3-01', 's3-02', 's2-t1', 's2-m1']),
    c7: x2(['s3-01', 's3-03', 's3-05', 's3-09', 's3-21', 's3-23', 's3-25', 's3-m6', 's3-t3', 's3-t4']),
    c8: x2(['s4-23', 's4-12', 's4-01', 's4-02', 's4-06', 's4-16', 's4-03', 's3-m8', 's3-t5', 's3-t3']),
    c9: x2(['s4-04', 's4-05', 's4-07', 's4-10', 's4-25', 's4-13', 's4-24', 's4-m4', 's4-m6', 's4-t5']),
    c10: x2(['s5-01', 's5-02', 's5-07', 's5-08', 's5-20', 's5-12', 's5-13', 's5-m2', 's5-t4', 's5-t3']),
    c11: x2(['s6-19', 's6-22', 's6-14', 's6-21', 's6-12', 's6-03', 's6-13', 's5-m8', 's5-t4', 's5-t5']),
  };
  // v7 default decks of the stages that changed in v8: a saved settings doc still holding exactly these gets the v8 deck
  const V7_DECKS = {
    c7: x2(['s3-01', 's3-02', 's3-03', 's3-04', 's3-05', 's3-08', 's3-09', 's3-m1', 's3-t1', 's2-m2']),
    c8: x2(['s3-06', 's3-07', 's3-10', 's4-01', 's4-02', 's4-03', 's4-06', 's3-m3', 's3-t1', 's4-t2']),
    c9: x2(['s4-01', 's4-04', 's4-05', 's4-07', 's4-08', 's4-09', 's4-10', 's4-m1', 's4-m2', 's4-t1']),
    c10: x2(['s4-10', 's5-01', 's5-02', 's5-03', 's5-04', 's5-05', 's5-07', 's5-08', 's5-m2', 's5-t1']),
    c11: x2(['s6-01', 's6-04', 's6-06', 's6-07', 's6-13', 's6-14', 's6-19', 's6-22', 's5-m2', 's5-t2']),
  };
  const DEFAULT_SETTINGS = {
    gaugeMax: 10,
    allClearBonus: true,
    allClearPacks: 1,
    streak3Days: 3, streak3Mult: 1.5,
    streak7Days: 7, streak7Mult: 2.0,
    openPerDay: 3,
    unlock: { 1: 0, 2: 60, 3: 180, 4: 400, 5: 800, 6: 1400 },
    rates: {
      1: { N: 75, R: 20, SR: 4.5, UR: 0.5 },
      2: { N: 75, R: 20, SR: 4.5, UR: 0.5 },
      3: { N: 75, R: 20, SR: 4.5, UR: 0.5 },
      4: { N: 75, R: 20, SR: 4.5, UR: 0.5 },
      5: { N: 75, R: 20, SR: 4.5, UR: 0.5 },
      6: { N: 0, R: 60, SR: 32, UR: 8 },
    },
    packSize: 5,
    life: 4000,
    deckMin: 15,
    deckMax: 30,
    maxCopies: 3,
    handStart: 5,
    cpuPerDay: 10,
    lateMult: 1.0,
    adjOn: true,
    trapAuto: false, // v11: false = human players choose whether to fire a set trap (prompt); true = old automatic firing
    adjMinus: 1,
    adjPlus: 1,
    winEvery: 10,
    // v6 reward rarity: each CPU win adds the stage's weight to the block score; the reward rarity is rolled
    // from the block's average weight (score / wins in the block) using the band whose `min` it reaches.
    stageWeights: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12],
    // v8: starting LP of a CPU duel (both sides) by stage; online duels: the invited player picks from LIFE_OPTIONS
    stageLife: [4000, 4000, 5000, 5000, 6000, 6000, 7000, 7000, 8000, 8000, 10000],
    onlineLife: 8000,
    rewardBands: [
      { min: 0, N: 85, R: 14, SR: 0.9, UR: 0.1 },
      { min: 2, N: 55, R: 38, SR: 6.5, UR: 0.5 },
      { min: 4, N: 25, R: 50, SR: 23, UR: 2 },
      { min: 6, N: 8, R: 42, SR: 42, UR: 8 },
      { min: 8, N: 0, R: 25, SR: 55, UR: 20 },
      { min: 10, N: 0, R: 10, SR: 55, UR: 35 },
    ],
    cpus: DEFAULT_CPUS,
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  function defaultSettings() { return clone(DEFAULT_SETTINGS); }
  function mergeSettings(s) {
    const d = defaultSettings();
    if (!s) return d;
    const out = Object.assign(d, clone(s));
    out.unlock = Object.assign(defaultSettings().unlock, s.unlock || {});
    out.rates = Object.assign(defaultSettings().rates, s.rates || {});
    if (!Array.isArray(out.cpus) || !out.cpus.length) out.cpus = clone(DEFAULT_CPUS);
    if (!Array.isArray(out.stageWeights)) out.stageWeights = clone(DEFAULT_SETTINGS.stageWeights);
    if (!Array.isArray(out.stageLife) || !out.stageLife.length) out.stageLife = clone(DEFAULT_SETTINGS.stageLife);
    if (!(+out.onlineLife > 0)) out.onlineLife = DEFAULT_SETTINGS.onlineLife;
    if (!Array.isArray(out.rewardBands) || !out.rewardBands.length) out.rewardBands = clone(DEFAULT_SETTINGS.rewardBands);
    // v8: unedited v7 default decks → v8 decks (effect cards for stages 7-11)
    out.cpus.forEach(c => {
      if (c && Array.isArray(c.deck) && [V7_DECKS, V8_DECKS].some(D => D[c.id] && JSON.stringify(c.deck) === JSON.stringify(D[c.id]))) {
        const d = DEFAULT_CPUS.find(x => x.id === c.id); if (d) c.deck = d.deck.slice();
      }
    });
    // old saves used ai:'easy'|'normal' — upgrade default duelists to their stage smartness (0-100)
    out.cpus.forEach(c => {
      if (c && typeof c.ai !== 'number') {
        const d = DEFAULT_CPUS.find(x => x.id === c.id);
        c.ai = d && (c.ai === undefined || c.ai === 'easy' || c.ai === 'normal') ? d.ai : aiLevel(c.ai);
      }
    });
    return out;
  }

  // ---------- task award (quality adjustment at approval) ----------
  // adj: -1 (てきとう), 0 (OK), +1 (とくに がんばった). Returns {base, adj, delta, pts}; pts never below 0.
  function awardPoints(taskPts, late, settings, adj) {
    const S = settings || DEFAULT_SETTINGS;
    const base = Math.round((+taskPts || 0) * (late ? (+S.lateMult || 1) : 1));
    const dir = S.adjOn === false ? 0 : (adj > 0 ? 1 : adj < 0 ? -1 : 0);
    const raw = dir > 0 ? Math.abs(+S.adjPlus || 0) : dir < 0 ? -Math.abs(+S.adjMinus || 0) : 0;
    const pts = Math.max(0, Math.round(base + raw));
    return { base, adj: dir, delta: pts - base, pts };
  }

  // ---------- re-rating an approved task (v7) ----------
  // window: until the end of the day AFTER the task's date (dates are YYYY-MM-DD on the family's clock = JST)
  function addDaysYMD(ds, n) { const [y, m, d] = String(ds).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
  function rerateOpen(entryDate, todayStr) { return !!entryDate && !!todayStr && todayStr <= addDaysYMD(entryDate, 1); }
  function canRerate(changer, player, entryDate, todayStr) { return canApprove(changer, player) && rerateOpen(entryDate, todayStr); }
  function entryBase(e) { return e.base !== undefined ? (+e.base || 0) : (+e.pts || 0) - (+e.adjPts || 0); }
  // o: {player, date, taskId, adj, by, today, ts}. Mutates st. Never takes back packs; gauge/cumulative may go down (even below 0).
  function rerate(st, o, settings) {
    const S = settings || DEFAULT_SETTINGS;
    if (!canApprove(o.by, o.player)) return { ok: false, reason: 'not_allowed' };
    if (!rerateOpen(o.date, o.today)) return { ok: false, reason: 'locked' };
    const e = ((st.days || {})[o.date] || []).find(x => x.taskId === o.taskId);
    if (!e) return { ok: false, reason: 'not_found' };
    const from = +e.adj || 0, base = entryBase(e);
    const aw = awardPoints(base, false, S, o.adj); // base already includes the late multiplier
    if (aw.adj === from) return { ok: false, reason: 'same' };
    const oldPts = +e.pts || 0, newPts = aw.pts, delta = newPts - oldPts;
    e.base = base; e.adj = aw.adj; e.adjPts = aw.delta; e.pts = newPts; e.rerated = true;
    (e.adjHistory = e.adjHistory || []).push({ from, to: aw.adj, by: o.by, ts: o.ts || new Date().toISOString(), fromPts: oldPts, toPts: newPts });
    st.cumulative = (+st.cumulative || 0) + delta;
    st.gauge = (+st.gauge || 0) + delta;
    const gm = Math.max(1, +S.gaugeMax || 10);
    let packs = 0;
    while (st.gauge >= gm) { st.gauge -= gm; st.packs = (+st.packs || 0) + 1; packs++; }
    return { ok: true, from, to: aw.adj, base, oldPts, newPts, delta, packs, entry: e };
  }

  // ---------- packs ----------
  const RAR = ['N', 'R', 'SR', 'UR'];
  const SERIES = [1, 2, 3, 4, 5, 6];
  // v9: a card with "pool": false is retired from packs and rewards (owners keep it and can still use it)
  const inPool = c => !!c && c.pool !== false;
  const isRetired = id => !!BY_ID[id] && BY_ID[id].pool === false;
  // collection completion: obtainable cards + retired cards the player owns (a retired card you don't own is not counted)
  function collectionCount(owned, series) {
    owned = owned || {};
    const list = CARDS.filter(c => (series === undefined || c.series === series) && (inPool(c) || owned[c.id] > 0));
    return { have: list.filter(c => owned[c.id] > 0).length, total: list.length, list };
  }
  function packPool(series) {
    const pool = { N: [], R: [], SR: [], UR: [] };
    CARDS.forEach(c => { if (c.series === series && pool[c.rarity] && inPool(c)) pool[c.rarity].push(c.id); });
    return pool;
  }
  function streakMult(settings, streak) {
    if (streak >= settings.streak7Days) return settings.streak7Mult;
    if (streak >= settings.streak3Days) return settings.streak3Mult;
    return 1;
  }
  // effective rates (percent) after streak boost: R/SR/UR multiplied, N takes the rest
  function effectiveRates(settings, series, streak) {
    const base = (settings.rates && settings.rates[series]) || DEFAULT_SETTINGS.rates[1];
    const m = streakMult(settings, streak || 0);
    let R = (+base.R || 0) * m, SR = (+base.SR || 0) * m, UR = (+base.UR || 0) * m;
    let tot = R + SR + UR;
    if (tot > 100) { R *= 100 / tot; SR *= 100 / tot; UR *= 100 / tot; tot = 100; }
    let N = m === 1 ? (+base.N || 0) : Math.max(0, 100 - tot);
    return { N, R, SR, UR };
  }
  function rollRarity(rates, rnd) {
    const tot = RAR.reduce((a, r) => a + (+rates[r] || 0), 0) || 1;
    let x = rnd() * tot;
    for (const r of RAR) { x -= (+rates[r] || 0); if (x < 0) return r; }
    return 'N';
  }
  function resolveRarity(pool, r) {
    let i = RAR.indexOf(r);
    for (let k = i; k >= 0; k--) if (pool[RAR[k]].length) return RAR[k];
    for (let k = i + 1; k < RAR.length; k++) if (pool[RAR[k]].length) return RAR[k];
    return null;
  }
  function drawPack(settings, series, rnd, streak) {
    rnd = rnd || Math.random;
    const pool = packPool(series);
    const rates = effectiveRates(settings, series, streak);
    const out = [];
    const n = settings.packSize || 5;
    for (let i = 0; i < n; i++) {
      const r = resolveRarity(pool, rollRarity(rates, rnd));
      if (!r) break;
      const list = pool[r];
      out.push(list[Math.floor(rnd() * list.length)]);
    }
    return out;
  }
  function unlockedSeries(settings, cumulative) {
    return SERIES.filter(s => (cumulative || 0) >= (+settings.unlock[s] || 0));
  }

  // ---------- deck validation ----------
  function validateDeck(deck, owned, settings, ignoreOwned) {
    const errs = [];
    if (deck.length < settings.deckMin) errs.push('min');
    if (deck.length > settings.deckMax) errs.push('max');
    const cnt = {};
    deck.forEach(id => { cnt[id] = (cnt[id] || 0) + 1; });
    const byName = {};
    Object.keys(cnt).forEach(id => {
      const c = card(id);
      if (!c) { errs.push('unknown:' + id); return; }
      byName[c.name] = (byName[c.name] || 0) + cnt[id];
      if (!ignoreOwned && (owned[id] || 0) < cnt[id]) errs.push('notowned:' + id);
    });
    Object.keys(byName).forEach(n => { if (byName[n] > settings.maxCopies) errs.push('copies:' + n); });
    return errs;
  }

  // ---------- duel ----------
  const ZONES = 5;
  // v8: swap (ATK⇄DEF), aura (continuous field/aura/curse), equips (eqA/eqD) are folded in by refresh()
  function baseA(m) { const c = card(m.id); return m.swap ? c.def : c.atk; }
  function baseD(m) { const c = card(m.id); return m.swap ? c.atk : c.def; }
  function effAtk(m) { return Math.max(0, baseA(m) + (m.bonus || 0) + (m.aura || 0) + (m.eqA || 0)); }
  function effDef(m) { return Math.max(0, baseD(m) + (m.eqD || 0)); }
  // v11: a face-down (set) monster's effects are all inactive until it is flipped face-up
  function fxOf(m) { if (m && m.down) return null; const c = m && card(m.id); return (c && c.fx) || null; }
  function hasFx(m, k) { const f = fxOf(m); return !!f && f.k === k; }
  // monster effect kinds (card.fx = {k, n}); s_ = when summoned from hand, d_ = when destroyed, c_ = continuous
  const FX_KINDS = ['s_draw', 's_heal', 's_burn', 's_destroy', 's_break', 's_rally', 'd_draw', 'd_burn', 'd_revive',
    'c_aura', 'c_trapimmune', 'c_pierce', 'c_double', 'c_direct', 'c_guard',
    // v9 walls: c_thorns (attacked → attacker's owner takes n), c_sap (its attacker loses n ATK before battle),
    // c_endure (once per turn not destroyed by battle), c_protect (in defense: the opponent may only attack it)
    'c_thorns', 'c_sap', 'c_endure', 'c_protect'];
  // short child-readable message for an 'fx' event
  function fxLabel(e) {
    const n = e.n;
    switch (e.k) {
      case 's_draw': return 'カードを ' + n + 'まい ひいた！';
      case 's_heal': return 'ライフが ' + n + ' ふえた！';
      case 's_burn': return 'あいてに ' + n + ' ダメージ！';
      case 's_destroy': return 'あいての モンスターを はかい！';
      case 's_break': return 'あいての まほう・わなを はかい！';
      case 's_rally': return 'なかまの こうげきりょく アップ！';
      case 'd_draw': return 'やられたけど カードを ' + n + 'まい ひいた！';
      case 'd_burn': return 'やられたけど あいてに ' + n + ' ダメージ！';
      case 'd_revive': return e.got ? 'ぼちから なかまを よびだした！' : 'よびだせる なかまが いなかった';
      case 'c_trapimmune': return 'わなが きかない！';
      case 'c_direct': return 'ちょくせつ こうげき！';
      case 'c_pierce': return 'しゅびを つらぬいた！';
      case 'c_guard': return 'ダメージを ふせいだ！';
      case 'c_thorns': return 'あいてに ' + n + ' ダメージ！';
      case 'c_sap': return 'あいての こうげきりょくが ' + n + ' ダウン！';
      case 'c_endure': return 'バトルで やられなかった！';
      case 'c_protect': return 'なかまを まもった！';
    }
    return 'こうか はつどう！';
  }
  const ATTACK_TRAPS = { pitfall: 1, negate: 1, chain: 1, mirror: 1, banish: 1, bind: 1, blast: 1, cweaken: 1 };
  const isDown = t => !!t && !t.up; // face-down set card
  // recompute continuous values (auras, fields, curses, equips) for both sides; drop equips whose monster left
  function refresh(s) {
    for (let pi = 0; pi < 2; pi++) {
      const me = s.players[pi], op = s.players[1 - pi];
      const uids = new Set(me.mon.filter(Boolean).map(m => m.uid));
      me.st.forEach((t, i) => { if (t && t.up && t.eq !== undefined && !uids.has(t.eq)) { me.st[i] = null; me.grave.push(t.id); s.ev.push({ t: 'stdestroy', p: pi, slot: i, id: t.id }); } });
      let field = 0, weak = 0;
      me.st.forEach(t => { if (t && t.up && card(t.id).effect === 'cfield') field += +card(t.id).param || 0; });
      op.st.forEach(t => { if (t && t.up && card(t.id).effect === 'cweaken') weak += +card(t.id).param || 0; });
      me.mon.forEach((m, i) => {
        if (!m) return;
        let a = field - (hasFx(m, 'c_trapimmune') ? 0 : weak);
        me.mon.forEach((o, j) => { if (o && j !== i && hasFx(o, 'c_aura')) a += fxOf(o).n; });
        let eA = 0, eD = 0;
        me.st.forEach(t => { if (t && t.up && t.eq === m.uid) { const c = card(t.id); eA += +c.param || 0; eD += +c.param2 || 0; } });
        m.aura = a; m.eqA = eA; m.eqD = eD;
      });
    }
  }

  function newDuel(opt) {
    const s = {
      v: 1, rs: (opt.seed >>> 0) || 1, turn: 1, active: opt.first || 0, first: opt.first || 0,
      summoned: false, winner: null, reason: '', life0: opt.life || 4000, uid: 0,
      manual: [0, 1].map(i => !!(opt.manual && opt.manual[i])), // v11: players who decide their own traps (prompt)
      players: [0, 1].map(i => ({
        name: opt.names ? opt.names[i] : (i ? 'P2' : 'P1'),
        life: opt.life || 4000,
        deck: opt.decks[i].slice(),
        hand: [], mon: [null, null, null, null, null], st: [null, null, null, null, null], grave: [],
      })),
      ev: [],
    };
    const rnd = () => srand(s);
    s.players.forEach(p => shuffle(p.deck, rnd));
    const h = opt.hand || 5;
    s.players.forEach((p, i) => { for (let k = 0; k < h; k++) drawOne(s, i, true); });
    s.ev = [{ t: 'turn', p: s.active, turn: 1 }];
    return s;
  }
  function drawOne(s, pi, silent) {
    const p = s.players[pi];
    if (!p.deck.length) return false;
    p.hand.push({ uid: ++s.uid, id: p.deck.pop() });
    if (!silent) s.ev.push({ t: 'draw', p: pi });
    return true;
  }
  // v9: a "wall" monster (high DEF, low ATK) — AI keeps one or two, not a full board of them
  // v11: fine to set face-down (no "when summoned" effect lost, no effect that only works face-up in defense)
  function setOk(c) { const f = c && c.fx; return !f || !(f.k.indexOf('s_') === 0 || f.k === 'c_protect' || f.k === 'c_aura'); }
  function isWall(c) { return !!c && c.type === 'monster' && c.def >= c.atk * 2 && c.def - c.atk >= 1200; }
  function protectors(p) { const out = []; p.mon.forEach((m, j) => { if (m && m.pos === 'def' && !m.down && hasFx(m, 'c_protect')) out.push(j); }); return out; }
  function emptySlot(arr) { for (let i = 0; i < arr.length; i++) if (!arr[i]) return i; return -1; }
  function handIndex(p, uid) { return p.hand.findIndex(h => h.uid === uid); }

  function legalActions(s) {
    if (s.winner !== null) return [];
    // v11: while a trap decision is pending, only the defender acts: fire one eligible trap or decline
    if (s.pendingTrap) return s.pendingTrap.opts.map(o => ({ type: 'trap', uid: o.uid })).concat([{ type: 'trap', uid: null }]);
    const pi = s.active, me = s.players[pi], op = s.players[1 - pi];
    const acts = [];
    const monSlot = emptySlot(me.mon), stSlot = emptySlot(me.st);
    me.hand.forEach(h => {
      const c = card(h.id);
      if (c.type === 'monster') {
        if (!s.summoned && monSlot >= 0) {
          acts.push({ type: 'summon', uid: h.uid, pos: 'atk' });
          acts.push({ type: 'summon', uid: h.uid, pos: 'def' });
          acts.push({ type: 'summon', uid: h.uid, pos: 'set' }); // v11: face-down defense
        }
      } else if (c.type === 'trap') {
        if (stSlot >= 0) acts.push({ type: 'set', uid: h.uid });
      } else if (c.type === 'magic') {
        switch (c.effect) {
          case 'atkup': me.mon.forEach((m, i) => { if (m) acts.push({ type: 'magic', uid: h.uid, target: i }); }); break;
          case 'heal': acts.push({ type: 'magic', uid: h.uid }); break;
          case 'draw': if (me.deck.length) acts.push({ type: 'magic', uid: h.uid }); break;
          // v12: a face-down monster may be targeted too (it flips face-up; destroyed only if its ATK is low enough)
          case 'destroy': op.mon.forEach((m, i) => { if (m && (m.down || effAtk(m) <= c.param)) acts.push({ type: 'magic', uid: h.uid, target: i }); }); break;
          case 'revive':
            if (monSlot >= 0) {
              const seen = {};
              me.grave.forEach((id, gi) => { if (card(id).type === 'monster' && !seen[id]) { seen[id] = 1; acts.push({ type: 'magic', uid: h.uid, target: gi }); } });
            }
            break;
          case 'wipe': if (me.mon.some(Boolean) || op.mon.some(Boolean)) acts.push({ type: 'magic', uid: h.uid }); break;
          case 'storm': if (op.st.some(isDown)) acts.push({ type: 'magic', uid: h.uid }); break;
          // v8
          case 'equip': if (stSlot >= 0) me.mon.forEach((m, i) => { if (m) acts.push({ type: 'magic', uid: h.uid, target: i }); }); break;
          case 'cfield': if (stSlot >= 0) acts.push({ type: 'magic', uid: h.uid }); break;
          case 'burn': case 'drain': acts.push({ type: 'magic', uid: h.uid }); break;
          case 'lock': if (op.lockT !== s.turn + 1) acts.push({ type: 'magic', uid: h.uid }); break;
          case 'discard': if (op.hand.length) acts.push({ type: 'magic', uid: h.uid }); break;
          case 'lpper': if (me.mon.some(Boolean) || op.mon.some(Boolean)) acts.push({ type: 'magic', uid: h.uid }); break;
          case 'swap': op.mon.forEach((m, i) => { if (m && !m.down) acts.push({ type: 'magic', uid: h.uid, target: i }); }); break;
          case 'shift': op.mon.forEach((m, i) => { if (m) acts.push({ type: 'magic', uid: h.uid, target: i }); }); break; // face-down: flips it face-up in attack position
        }
      }
    });
    me.mon.forEach((m, i) => {
      if (!m) return;
      if (!m.attacked && !m.atkN && !m.changed && m.summonedTurn !== s.turn) acts.push({ type: 'position', slot: i });
    });
    if (s.turn > 1 && me.lockT !== s.turn) {
      const oppHas = op.mon.some(Boolean);
      const prot = protectors(op); // v9: defense-position c_protect monsters are the only legal targets (no direct attacks)
      me.mon.forEach((m, i) => {
        if (!m || m.pos !== 'atk' || m.attacked) return;
        if (!oppHas || (hasFx(m, 'c_direct') && !prot.length)) acts.push({ type: 'attack', slot: i, target: -1 });
        if (oppHas) op.mon.forEach((o, j) => { if (o && (!prot.length || prot.includes(j))) acts.push({ type: 'attack', slot: i, target: j }); });
      });
    }
    acts.push({ type: 'end' });
    return acts;
  }
  function sameAction(a, b) {
    return a.type === b.type && a.uid === b.uid && a.pos === b.pos && a.target === b.target && a.slot === b.slot;
  }
  function isLegal(s, a) { return legalActions(s).some(b => sameAction(a, b)); }

  function destroyMon(s, pi, slot) {
    const p = s.players[pi], m = p.mon[slot];
    if (!m) return;
    p.mon[slot] = null;
    p.grave.push(m.id);
    s.ev.push({ t: 'destroy', p: pi, slot, id: m.id });
    // equips on it go too
    p.st.forEach((t, i) => { if (t && t.up && t.eq === m.uid) { p.st[i] = null; p.grave.push(t.id); s.ev.push({ t: 'stdestroy', p: pi, slot: i, id: t.id }); } });
    const f = fxOf(m);
    if (f && f.k.indexOf('d_') === 0) (s.q = s.q || []).push({ p: pi, id: m.id, fx: f });
  }
  function damage(s, pi, n) {
    if (n <= 0) return;
    const p = s.players[pi];
    p.life = Math.max(0, p.life - n);
    s.ev.push({ t: 'damage', p: pi, n });
  }
  function healP(s, pi, n) { if (n <= 0) return; s.players[pi].life += n; s.ev.push({ t: 'heal', p: pi, n }); }
  function checkWin(s) {
    if (s.winner !== null) return;
    const a = s.players[0].life <= 0, b = s.players[1].life <= 0;
    if (a && b) { s.winner = 1 - s.active; s.reason = 'life'; } // attacker's own damage can't KO both; fallback
    else if (a) { s.winner = 1; s.reason = 'life'; }
    else if (b) { s.winner = 0; s.reason = 'life'; }
    if (s.winner !== null) s.ev.push({ t: 'win', p: s.winner, reason: s.reason });
  }
  function newMon(s, id, pos, uid) { return { uid: uid || ++s.uid, id, bonus: 0, pos, attacked: false, atkN: 0, changed: false, summonedTurn: s.turn }; }
  // v11: turn a face-down monster face-up (its effects become active)
  function flipUp(s, pi, slot, why) {
    const m = s.players[pi].mon[slot];
    if (!m || !m.down) return;
    delete m.down;
    s.ev.push({ t: 'flip', p: pi, slot, id: m.id, why });
    refresh(s);
  }
  function fxEv(s, pi, id, k, extra) { s.ev.push(Object.assign({ t: 'fx', p: pi, id, k }, extra || {})); }

  // ----- v8 monster effects -----
  // ----- v11: trap decisions -----
  // A set trap whose condition occurs either fires automatically (the old rule: the first eligible one in slot order,
  // which is also the AI's choice) or, for a player in s.manual, pauses the duel in s.pendingTrap until that player
  // answers with {type:'trap', uid} (fire that trap) or {type:'trap', uid:null} (don't; the trap stays set).
  function actor(s) { return s.pendingTrap ? s.pendingTrap.p : s.active; }
  function trapOpt(t, i) { return { uid: t.uid, id: t.id, slot: i }; }
  function attackTrapOpts(s, pi, slot) {
    const A = s.players[pi].mon[slot], op = s.players[1 - pi], out = [];
    if (!A || hasFx(A, 'c_trapimmune')) return out;
    op.st.forEach((t, i) => {
      if (!isDown(t)) return;
      const c = card(t.id);
      if (!ATTACK_TRAPS[c.effect]) return;
      if (c.effect === 'pitfall' && effAtk(A) > c.param) return;
      out.push(trapOpt(t, i));
    });
    return out;
  }
  function summonTrapOpts(s, pi, slot) {
    const m = s.players[pi].mon[slot], op = s.players[1 - pi], out = [];
    if (!m || hasFx(m, 'c_trapimmune')) return out;
    op.st.forEach((t, i) => { if (isDown(t) && card(t.id).effect === 'summontrap' && effAtk(m) >= card(t.id).param) out.push(trapOpt(t, i)); });
    return out;
  }
  function counterOpts(s, pi) {
    const out = [];
    s.players[1 - pi].st.forEach((t, i) => { if (isDown(t) && card(t.id).effect === 'counter') out.push(trapOpt(t, i)); });
    return out;
  }
  // AI / automatic choice: the first eligible trap (same as the pre-v11 automatic rule)
  function aiTrapChoice(s) { const P = s.pendingTrap; return { type: 'trap', uid: P && P.opts.length ? P.opts[0].uid : null }; }
  // returns the st slot to fire (-1 = none) or 'wait' when the defender decides by hand
  function trapGate(s, dp, trigger, opts, src, ctx) {
    if (!opts.length) return -1;
    if (s.manual && s.manual[dp]) {
      s.pn = (s.pn || 0) + 1;
      s.pendingTrap = { p: dp, n: s.pn, trigger, opts, src, ctx };
      s.ev.push({ t: 'trapask', p: dp, trigger, n: s.pn });
      return 'wait';
    }
    return opts[0].slot;
  }
  // opponent's face-down "summon trap" (destroys a just-summoned monster with ATK >= param)
  function summonCheck(s, pi, slot, withFx, how) {
    const m = s.players[pi].mon[slot];
    const g = trapGate(s, 1 - pi, 'summon', summonTrapOpts(s, pi, slot), { p: pi, id: m.id, slot, how: how || (withFx ? 'hand' : 'revive') }, { pi, slot, fx: !!withFx });
    if (g !== 'wait') afterSummonTrap(s, pi, slot, withFx, g);
  }
  function afterSummonTrap(s, pi, slot, withFx, ti) {
    const op = s.players[1 - pi];
    if (ti >= 0 && op.st[ti]) {
      const t = op.st[ti];
      op.st[ti] = null; op.grave.push(t.id);
      s.ev.push({ t: 'trap', p: 1 - pi, id: t.id, slot: ti });
      destroyMon(s, pi, slot);
      return;
    }
    if (withFx) summonFx(s, pi, slot);
  }
  // pick the opponent spell/trap a "break" effect removes: continuous curse/field first, then equips, then set cards
  function breakTarget(p) {
    const rank = t => { if (!t) return -1; const e = card(t.id).effect; return t.up ? (e === 'cweaken' ? 4 : e === 'cfield' ? 3 : 2) : 1; };
    let bi = -1, br = 0;
    p.st.forEach((t, i) => { const r = rank(t); if (r > br) { br = r; bi = i; } });
    return bi;
  }
  function summonFx(s, pi, slot) {
    const me = s.players[pi], op = s.players[1 - pi], m = me.mon[slot], f = fxOf(m);
    if (!f || f.k.indexOf('s_') !== 0) return;
    fxEv(s, pi, m.id, f.k, { n: f.n, slot });
    switch (f.k) {
      case 's_draw': for (let i = 0; i < f.n; i++) drawOne(s, pi); break;
      case 's_heal': healP(s, pi, f.n); break;
      case 's_burn': damage(s, 1 - pi, f.n); checkWin(s); break;
      case 's_destroy': {
        let bj = -1;
        op.mon.forEach((o, j) => { if (o && !o.down && effAtk(o) <= f.n && (bj < 0 || effAtk(o) > effAtk(op.mon[bj]))) bj = j; });
        if (bj >= 0) destroyMon(s, 1 - pi, bj);
        break;
      }
      case 's_break': {
        const i = breakTarget(op);
        if (i >= 0) { const t = op.st[i]; op.st[i] = null; op.grave.push(t.id); s.ev.push({ t: 'stdestroy', p: 1 - pi, slot: i, id: t.id }); }
        break;
      }
      case 's_rally': me.mon.forEach((o, j) => { if (o && j !== slot) { o.bonus = (o.bonus || 0) + f.n; s.ev.push({ t: 'atk', p: pi, slot: j, delta: f.n }); } }); break;
    }
  }
  function deathFx(s, x) {
    const me = s.players[x.p], f = x.fx;
    if (f.k === 'd_draw') { fxEv(s, x.p, x.id, f.k, { n: f.n }); for (let i = 0; i < f.n; i++) drawOne(s, x.p); }
    else if (f.k === 'd_burn') { fxEv(s, x.p, x.id, f.k, { n: f.n }); damage(s, 1 - x.p, f.n); }
    else if (f.k === 'd_revive') {
      const slot = emptySlot(me.mon);
      let gi = -1;
      me.grave.forEach((id, i) => { const c = card(id); if (c.type === 'monster' && id !== x.id && c.atk <= f.n && (gi < 0 || c.atk > card(me.grave[gi]).atk)) gi = i; });
      fxEv(s, x.p, x.id, f.k, { n: f.n, got: gi >= 0 && slot >= 0 ? me.grave[gi] : null });
      if (gi < 0 || slot < 0) return;
      const id = me.grave.splice(gi, 1)[0], c = card(id);
      me.mon[slot] = newMon(s, id, c.def > c.atk ? 'def' : 'atk');
      s.ev.push({ t: 'summon', p: x.p, slot, id, pos: me.mon[slot].pos, revive: true });
    }
  }
  // resolve queued "when destroyed" effects (after the action that destroyed them)
  function flushQ(s) {
    let g = 0;
    while (s.q && s.q.length && s.winner === null && g++ < 30) { deathFx(s, s.q.shift()); refresh(s); checkWin(s); }
    delete s.q;
    refresh(s);
    checkWin(s);
  }

  function resolveAttack(s, pi, slot, target) {
    const oi = 1 - pi, me = s.players[pi], op = s.players[oi];
    const A = me.mon[slot];
    A.atkN = (A.atkN || 0) + 1;
    A.attacked = A.atkN >= (hasFx(A, 'c_double') ? 2 : 1);
    s.ev.push({ t: 'attack', p: pi, slot, target, id: A.id });
    // defender traps (monsters with c_trapimmune ignore traps)
    if (hasFx(A, 'c_trapimmune')) { if (op.st.some(t => isDown(t) && ATTACK_TRAPS[card(t.id).effect])) fxEv(s, pi, A.id, 'c_trapimmune', { slot }); }
    const opts = attackTrapOpts(s, pi, slot);
    // v12: a hand-deciding defender whose set 落とし穴 can't catch this attacker (ATK too high) gets told why (event only)
    if (!opts.length && s.manual && s.manual[oi] && !hasFx(A, 'c_trapimmune')) {
      const pits = op.st.filter(t => isDown(t) && card(t.id).effect === 'pitfall').map(t => t.id);
      if (pits.length) s.ev.push({ t: 'trapnot', p: oi, id: pits[0], atk: effAtk(A), param: card(pits[0]).param });
    }
    const g = trapGate(s, oi, 'attack', opts, { p: pi, id: A.id, slot, target }, { pi, slot, target });
    if (g === 'wait') return;
    battle(s, pi, slot, target, g);
  }
  // fire attack trap in st slot i; returns true when the attack stops
  function fireAttackTrap(s, pi, slot, i) {
    const oi = 1 - pi, me = s.players[pi], op = s.players[oi], A = me.mon[slot], t = op.st[i];
    if (!t || !A) return false;
    const c = card(t.id);
    s.ev.push({ t: 'trap', p: oi, id: t.id, slot: i });
    if (c.effect === 'cweaken') { // continuous: stays face-up
      t.up = true; refresh(s);
      s.ev.push({ t: 'atk', p: pi, slot, delta: -c.param });
      return false;
    }
    op.st[i] = null;
    op.grave.push(t.id);
    if (c.effect === 'pitfall' || c.effect === 'mirror') { destroyMon(s, pi, slot); return true; }
    if (c.effect === 'banish') { destroyMon(s, pi, slot); damage(s, pi, 500); checkWin(s); return true; }
    if (c.effect === 'negate') { s.ev.push({ t: 'negate', p: oi }); return true; }
    if (c.effect === 'bind') { s.ev.push({ t: 'negate', p: oi }); A.pos = 'def'; s.ev.push({ t: 'position', p: pi, slot, pos: 'def' }); return true; }
    if (c.effect === 'blast') { damage(s, pi, c.param); checkWin(s); if (s.winner !== null) return true; }
    if (c.effect === 'chain') { A.bonus = (A.bonus || 0) - c.param; s.ev.push({ t: 'atk', p: pi, slot, delta: -c.param }); }
    return false;
  }
  function battle(s, pi, slot, target, ti) {
    const oi = 1 - pi, me = s.players[pi], op = s.players[oi];
    if (ti >= 0 && fireAttackTrap(s, pi, slot, ti)) return;
    const A = me.mon[slot];
    if (!A) return;
    if (target === -1 || !op.mon[target]) {
      if (target === -1) { s.ev.push({ t: 'direct', p: pi, slot }); if (op.mon.some(Boolean)) fxEv(s, pi, A.id, 'c_direct', { slot }); damage(s, oi, effAtk(A)); }
      checkWin(s);
      return;
    }
    const D = op.mon[target];
    if (D.down) flipUp(s, oi, target, 'attacked'); // v11: an attacked face-down monster flips face-up, then the battle uses its DEF
    // v9 wall effects before the battle: thorns hurt the attacker's owner, sap lowers the attacker's ATK
    if (hasFx(D, 'c_protect') && D.pos === 'def' && op.mon.some((o, j) => o && j !== target)) fxEv(s, oi, D.id, 'c_protect', { slot: target });
    if (hasFx(D, 'c_thorns')) { const n = fxOf(D).n; fxEv(s, oi, D.id, 'c_thorns', { n, slot: target }); damage(s, pi, n); checkWin(s); if (s.winner !== null) return; }
    if (hasFx(D, 'c_sap')) { const n = fxOf(D).n; A.bonus = (A.bonus || 0) - n; fxEv(s, oi, D.id, 'c_sap', { n, slot: target }); s.ev.push({ t: 'atk', p: pi, slot, delta: -n }); }
    const kill = (p, sl) => { // battle destruction; c_endure survives once per turn
      const m = s.players[p].mon[sl];
      if (hasFx(m, 'c_endure') && m.endT !== s.turn) { m.endT = s.turn; fxEv(s, p, m.id, 'c_endure', { slot: sl }); return; }
      destroyMon(s, p, sl);
    };
    const a = effAtk(A), gA = hasFx(A, 'c_guard'), gD = hasFx(D, 'c_guard');
    if (D.pos === 'atk') {
      const d = effAtk(D);
      if (a > d) { kill(oi, target); if (gD) fxEv(s, oi, D.id, 'c_guard'); else damage(s, oi, a - d); }
      else if (a < d) { kill(pi, slot); if (gA) fxEv(s, pi, A.id, 'c_guard'); else damage(s, pi, d - a); }
      else { kill(oi, target); kill(pi, slot); }
    } else {
      const d = effDef(D);
      if (a > d) { kill(oi, target); if (hasFx(A, 'c_pierce')) { if (gD) fxEv(s, oi, D.id, 'c_guard'); else { fxEv(s, pi, A.id, 'c_pierce', { slot }); damage(s, oi, a - d); } } }
      else if (a < d) { if (gA) fxEv(s, pi, A.id, 'c_guard'); else damage(s, pi, d - a); }
      else s.ev.push({ t: 'bounce', p: pi });
    }
    checkWin(s);
  }

  function endTurn(s) {
    const me = s.players[s.active];
    me.mon.forEach(m => { if (m) { m.attacked = false; m.atkN = 0; m.changed = false; } });
    s.active = 1 - s.active;
    s.turn++;
    s.summoned = false;
    s.ev.push({ t: 'turn', p: s.active, turn: s.turn });
    if (s.players[s.active].lockT === s.turn) s.ev.push({ t: 'locked', p: s.active });
    if (!drawOne(s, s.active)) {
      s.winner = 1 - s.active; s.reason = 'deckout';
      s.ev.push({ t: 'win', p: s.winner, reason: 'deckout' });
      return;
    }
    if (s.turn > 400) { // safety valve
      s.winner = s.players[0].life >= s.players[1].life ? 0 : 1; s.reason = 'turns';
      s.ev.push({ t: 'win', p: s.winner, reason: 'turns' });
    }
  }

  function resolveMagic(s, pi, h, target, ci) {
    const me = s.players[pi], op = s.players[1 - pi], c = card(h.id);
    const stays = c.effect === 'equip' || c.effect === 'cfield';
    if (ci >= 0 && op.st[ci]) {
      const t = op.st[ci]; op.st[ci] = null; op.grave.push(t.id);
      s.ev.push({ t: 'trap', p: 1 - pi, id: t.id, slot: ci });
      s.ev.push({ t: 'counter', p: 1 - pi, id: h.id });
      me.grave.push(h.id);
    } else {
      if (!stays) me.grave.push(h.id);
      switch (c.effect) {
        case 'atkup': me.mon[target].bonus += c.param; s.ev.push({ t: 'atk', p: pi, slot: target, delta: c.param }); break;
        case 'heal': healP(s, pi, c.param); break;
        case 'draw': for (let i = 0; i < c.param; i++) drawOne(s, pi); break;
        case 'destroy': {
          const m = op.mon[target];
          if (m && m.down) { // v12: flip it face-up first (no "when summoned" effect), then check its ATK
            flipUp(s, 1 - pi, target, 'magic');
            if (effAtk(m) > c.param) { s.ev.push({ t: 'nodestroy', p: 1 - pi, slot: target, id: m.id, param: c.param }); break; }
          }
          destroyMon(s, 1 - pi, target);
          break;
        }
        case 'revive': {
          const id = me.grave[target];
          me.grave.splice(target, 1);
          const slot = emptySlot(me.mon);
          me.mon[slot] = newMon(s, id, 'atk');
          s.ev.push({ t: 'summon', p: pi, slot, id, pos: 'atk', revive: true });
          refresh(s);
          summonCheck(s, pi, slot, false);
          break;
        }
        case 'wipe':
          for (let i = 0; i < ZONES; i++) { destroyMon(s, pi, i); destroyMon(s, 1 - pi, i); }
          break;
        case 'storm':
          for (let i = 0; i < ZONES; i++) if (isDown(op.st[i])) { op.grave.push(op.st[i].id); s.ev.push({ t: 'stdestroy', p: 1 - pi, slot: i, id: op.st[i].id }); op.st[i] = null; }
          break;
        case 'equip': {
          const slot = emptySlot(me.st);
          me.st[slot] = { uid: h.uid, id: h.id, up: true, eq: me.mon[target].uid };
          s.ev.push({ t: 'equip', p: pi, slot, mslot: target, id: h.id });
          s.ev.push({ t: 'atk', p: pi, slot: target, delta: c.param });
          break;
        }
        case 'cfield': {
          const slot = emptySlot(me.st);
          me.st[slot] = { uid: h.uid, id: h.id, up: true };
          me.mon.forEach((m, i) => { if (m) s.ev.push({ t: 'atk', p: pi, slot: i, delta: c.param }); });
          break;
        }
        case 'burn': damage(s, 1 - pi, c.param); break;
        case 'drain': damage(s, 1 - pi, c.param); healP(s, pi, c.param); break;
        case 'lpper': {
          const n = me.mon.filter(Boolean).length + op.mon.filter(Boolean).length;
          healP(s, pi, c.param * n);
          break;
        }
        case 'discard':
          for (let k = 0; k < c.param && op.hand.length; k++) {
            const i = Math.floor(srand(s) * op.hand.length), x = op.hand.splice(i, 1)[0];
            op.grave.push(x.id); s.ev.push({ t: 'discard', p: 1 - pi, id: x.id });
          }
          break;
        case 'swap': { const m = op.mon[target]; m.swap = !m.swap; s.ev.push({ t: 'swap', p: 1 - pi, slot: target }); break; }
        case 'shift': { const m = op.mon[target]; if (m.down) { flipUp(s, 1 - pi, target, 'shift'); m.pos = 'atk'; } else m.pos = m.pos === 'atk' ? 'def' : 'atk'; s.ev.push({ t: 'position', p: 1 - pi, slot: target, pos: m.pos }); break; }
        case 'lock': op.lockT = s.turn + 1; s.ev.push({ t: 'lock', p: 1 - pi }); break;
      }
    }
    checkWin(s);
  }

  // v11: the defender answers a pending trap decision
  function resolvePending(s, uid) {
    const P = s.pendingTrap; delete s.pendingTrap;
    const d = s.players[P.p];
    const ti = uid === null || uid === undefined ? -1 : d.st.findIndex(t => isDown(t) && t.uid === uid && P.opts.some(o => o.uid === uid));
    if (ti < 0) s.ev.push({ t: 'trapskip', p: P.p, trigger: P.trigger });
    const x = P.ctx;
    if (P.trigger === 'attack') battle(s, x.pi, x.slot, x.target, ti);
    else if (P.trigger === 'summon') afterSummonTrap(s, x.pi, x.slot, x.fx, ti);
    else if (P.trigger === 'magic') resolveMagic(s, x.pi, x.h, x.target, ti);
  }

  // apply action for the active player. Returns {ok, err, state, ev}. Input state is not modified.
  function apply(state, a) {
    if (a && a.type === 'trap' && a.uid === undefined) a = { type: 'trap', uid: null };
    if (!isLegal(state, a)) return { ok: false, err: 'illegal', state };
    const s = clone(state);
    s.ev = [];
    const pi = s.active, me = s.players[pi], op = s.players[1 - pi];
    if (a.type === 'trap') {
      resolvePending(s, a.uid);
    } else if (a.type === 'summon') {
      const hi = handIndex(me, a.uid), h = me.hand.splice(hi, 1)[0];
      const slot = emptySlot(me.mon);
      const down = a.pos === 'set';
      me.mon[slot] = newMon(s, h.id, down ? 'def' : a.pos, h.uid);
      s.summoned = true;
      if (down) { // v11: set face-down — no summon effect, no summon trap
        me.mon[slot].down = true;
        s.ev.push({ t: 'summon', p: pi, slot, id: h.id, pos: 'def', down: true });
        refresh(s);
      } else {
        s.ev.push({ t: 'summon', p: pi, slot, id: h.id, pos: a.pos });
        refresh(s);
        summonCheck(s, pi, slot, true);
      }
    } else if (a.type === 'set') {
      const hi = handIndex(me, a.uid), h = me.hand.splice(hi, 1)[0];
      const slot = emptySlot(me.st);
      me.st[slot] = { uid: h.uid, id: h.id };
      s.ev.push({ t: 'set', p: pi, slot });
    } else if (a.type === 'magic') {
      const hi = handIndex(me, a.uid), h = me.hand.splice(hi, 1)[0];
      const c = card(h.id);
      s.ev.push({ t: 'magic', p: pi, id: h.id, target: a.target });
      // counter trap: the opponent's face-down "counter" negates this magic card
      const g = trapGate(s, 1 - pi, 'magic', counterOpts(s, pi), { p: pi, id: h.id, target: a.target }, { pi, h, target: a.target });
      if (g !== 'wait') resolveMagic(s, pi, h, a.target, g);
    } else if (a.type === 'position') {
      const m = me.mon[a.slot];
      m.changed = true;
      if (m.down) { // v11: flip summon — face-up attack position; summon traps may answer (no "when summoned" effect)
        m.pos = 'atk';
        flipUp(s, pi, a.slot, 'flipsum');
        s.ev.push({ t: 'position', p: pi, slot: a.slot, pos: m.pos });
        summonCheck(s, pi, a.slot, false, 'flip');
      } else {
        m.pos = m.pos === 'atk' ? 'def' : 'atk';
        s.ev.push({ t: 'position', p: pi, slot: a.slot, pos: m.pos });
      }
    } else if (a.type === 'attack') {
      resolveAttack(s, pi, a.slot, a.target);
    } else if (a.type === 'end') {
      endTurn(s);
    }
    if (!s.pendingTrap) flushQ(s); // "when destroyed" effects wait until the trap decision is answered
    return { ok: true, state: s, ev: s.ev };
  }

  function surrender(state, pi) {
    const s = clone(state);
    s.ev = [];
    if (s.winner === null) { s.winner = 1 - pi; s.reason = 'surrender'; s.ev.push({ t: 'win', p: s.winner, reason: 'surrender' }); }
    delete s.pendingTrap;
    return s;
  }

  // ---------- CPU AI ----------
  // legacy rule-based AI (kept as baseline / sensible-player model). level 'easy' | 'normal'
  function cpuActionBasic(s, level) {
    if (s.pendingTrap) return aiTrapChoice(s);
    const legal = legalActions(s);
    if (legal.length <= 1) return legal[0];
    const pi = s.active, me = s.players[pi], op = s.players[1 - pi];
    const easy = level === 'easy';
    const find = pred => legal.find(pred);
    const handCard = uid => card(me.hand.find(h => h.uid === uid).id);
    const myMons = me.mon.map((m, i) => m && { m, i }).filter(Boolean);
    const opMons = op.mon.map((m, i) => m && { m, i }).filter(Boolean);
    const he = hiddenEst(s, pi), oA = m => m.down ? he.a : effAtk(m), oD = m => m.down ? he.d : effDef(m); // v11: no peeking at face-down monsters
    const opThreat = Math.max(0, ...opMons.map(x => oA(x.m)));
    const opAtkThreat = Math.max(0, ...opMons.filter(x => x.m.pos === 'atk').map(x => effAtk(x.m)));
    const sumAtk = list => list.reduce((a, x) => a + effAtk(x.m), 0);
    const magics = legal.filter(a => a.type === 'magic');
    const eff = a => handCard(a.uid).effect;

    // 1. strong magic
    if (!easy || srand(s) < 0.5) {
      // destroy strongest eligible
      const destAll = magics.filter(a => eff(a) === 'destroy');
      const dest = destAll.filter(a => !op.mon[a.target].down);
      if (dest.length) { dest.sort((a, b) => effAtk(op.mon[b.target]) - effAtk(op.mon[a.target])); return dest[0]; }
      // v12: no face-up target — gamble on a face-down one when the odds look decent (no peeking)
      const dd = destAll.filter(a => op.mon[a.target].down && hiddenChance(s, pi, handCard(a.uid).param) >= 0.5);
      if (dd.length && myMons.length) return dd[0];
      const storm = magics.find(a => eff(a) === 'storm');
      if (storm) return storm;
      const wipe = magics.find(a => eff(a) === 'wipe');
      if (wipe && opMons.length && (opMons.reduce((a, x) => a + oA(x.m), 0) > sumAtk(myMons) + 800 || (opThreat > Math.max(0, ...myMons.map(x => effAtk(x.m))) + 500 && opMons.length >= myMons.length))) return wipe;
      const draw = magics.find(a => eff(a) === 'draw' && me.deck.length > handCard(a.uid).param + 2);
      if (draw) return draw;
      const heal = magics.find(a => eff(a) === 'heal');
      if (heal && me.life <= s.life0 / 2) return heal;
      // v8 cards, played the simple way
      const bn = magics.find(a => eff(a) === 'burn' || eff(a) === 'drain');
      if (bn) return bn;
      const ds = magics.find(a => eff(a) === 'discard');
      if (ds) return ds;
      const cf = magics.find(a => eff(a) === 'cfield');
      if (cf && myMons.length) return cf;
      const lp = magics.find(a => eff(a) === 'lpper');
      if (lp && me.life <= s.life0 * 0.6) return lp;
      const myBest = Math.max(0, ...myMons.map(x => effAtk(x.m)));
      const sw = magics.filter(a => eff(a) === 'swap' && effAtk(op.mon[a.target]) > effDef(op.mon[a.target]) + 300 && effAtk(op.mon[a.target]) > myBest);
      if (sw.length) return sw[0];
      const sh = magics.filter(a => eff(a) === 'shift' && op.mon[a.target].pos === 'atk' && effAtk(op.mon[a.target]) > myBest);
      if (sh.length) return sh[0];
    }
    // 2. summon strongest
    const sums = legal.filter(a => a.type === 'summon');
    if (sums.length) {
      sums.sort((a, b) => handCard(b.uid).atk - handCard(a.uid).atk);
      let best = handCard(sums[0].uid);
      // v9: when outclassed, a wall that holds the strongest attacker goes down in defense instead
      if (!easy && opMons.length && best.atk < opAtkThreat) {
        const w = sums.filter(a => handCard(a.uid).def > opAtkThreat).sort((a, b) => handCard(b.uid).def - handCard(a.uid).def)[0];
        if (w && !myMons.some(x => isWall(card(x.m.id)) && x.m.pos === 'def')) return sums.find(a => a.uid === w.uid && a.pos === (setOk(handCard(w.uid)) ? 'set' : 'def'));
      }
      let pos = 'atk';
      if (!easy && opMons.length && best.atk < opThreat && best.def > best.atk) pos = 'def';
      if (!easy && opMons.length && best.atk < opThreat && best.def <= best.atk && best.def > opAtkThreat) pos = 'def';
      if (pos === 'def' && !easy && setOk(best)) pos = 'set'; // v11
      return sums.find(a => a.uid === sums[0].uid && a.pos === pos);
    }
    // 3. revive / atkup
    const rev = magics.filter(a => eff(a) === 'revive');
    if (rev.length) {
      rev.sort((a, b) => card(me.grave[b.target]).atk - card(me.grave[a.target]).atk);
      if (card(me.grave[rev[0].target]).atk >= 500) return rev[0];
    }
    const ups = magics.filter(a => (eff(a) === 'atkup' || eff(a) === 'equip') && me.mon[a.target].pos === 'atk' && !me.mon[a.target].attacked);
    if (ups.length && s.turn > 1) {
      ups.sort((a, b) => effAtk(me.mon[b.target]) - effAtk(me.mon[a.target]));
      return ups[0];
    }
    // 4. set traps
    const set = find(a => a.type === 'set');
    if (set) return set;
    // 5. position changes
    if (!easy) {
      for (const x of myMons) {
        const pa = find(a => a.type === 'position' && a.slot === x.i);
        if (!pa) continue;
        const atk = effAtk(x.m);
        if (x.m.pos === 'def' && atk >= opThreat && s.turn > 1) return pa;
        if (x.m.pos === 'atk' && opAtkThreat > atk && effDef(x.m) > atk && !canBeatSomething(x.m, opMons, he)) return pa;
      }
    }
    // 6. attacks
    const atks = legal.filter(a => a.type === 'attack');
    if (atks.length) {
      const bySlot = {};
      atks.forEach(a => { (bySlot[a.slot] = bySlot[a.slot] || []).push(a); });
      const slots = Object.keys(bySlot).map(Number).sort((a, b) => effAtk(me.mon[b]) - effAtk(me.mon[a]));
      for (const sl of slots) {
        const mine = effAtk(me.mon[sl]);
        const opts = bySlot[sl];
        const direct = opts.find(a => a.target === -1);
        if (direct) return direct;
        let best = null, bestScore = -1;
        opts.forEach(a => {
          const D = op.mon[a.target];
          let score = -1;
          const ma = mine - (hasFx(D, 'c_sap') ? fxOf(D).n : 0); // v9: sap lowers us first
          if (D.pos === 'atk' && effAtk(D) < ma) score = 1000 + effAtk(D);
          else if (D.pos === 'def' && oD(D) < ma) score = 500 + oD(D);
          if (score > bestScore) { bestScore = score; best = a; }
        });
        if (best) return best;
        if (easy && srand(s) < 0.35) return opts[Math.floor(srand(s) * opts.length)]; // rash attack
      }
    }
    const lk = magics.find(a => eff(a) === 'lock');
    if (lk && opThreat > 0 && !easy) return lk;
    return { type: 'end' };
  }
  // ---------- smart CPU AI (decision layer) ----------
  // level: 0..100 "smartness" (or legacy 'easy'=25 / 'normal'=70 / 'hard'=100).
  // Low levels keep the basics (defense when outclassed, no suicide attacks) but slip sometimes;
  // high levels read threats, set traps, lethal, removal/buff timing and the opponent's set cards.
  const AI_TUNE = {};
  const AI_NAMED = { easy: 25, normal: 70, hard: 100 };
  function aiLevel(level) {
    let n = typeof level === 'number' ? level : (AI_NAMED[level] !== undefined ? AI_NAMED[level] : parseFloat(level));
    if (!isFinite(n)) n = 70;
    return Math.max(0, Math.min(100, n));
  }
  function cpuAction(s, level) {
    if (s.pendingTrap) return aiTrapChoice(s); // v11: AI fires the first eligible trap (same as the old automatic rule)
    if (level === 'random') { const L = legalActions(s), nz = L.filter(a => a.type !== 'end'); return nz.length && srand(s) < 0.85 ? nz[Math.floor(srand(s) * nz.length)] : L[L.length - 1]; }
    if (level === 'basic' || level === 'basic-easy') return cpuActionBasic(s, level === 'basic' ? 'normal' : 'easy');
    const legal = legalActions(s);
    if (legal.length <= 1) return legal[0];
    try {
      const a = smartAction(s, aiLevel(level), legal);
      if (a && legal.some(b => sameAction(a, b))) return a;
    } catch (e) {
      if (typeof process !== 'undefined' && process.env && process.env.AI_STRICT) throw e;
    }
    return cpuActionBasic(s, 'normal'); // safety net
  }
  const monVal = (a, d) => 250 + 0.9 * a + 0.3 * d;
  const lifeScore = x => x - Math.max(0, 1500 - x) * 0.8;
  // v11: estimate of the opponent's face-down monsters from what player pi can see (no peeking):
  // the opponent's public monsters (graveyard + face-up field), topped up with pi's own monsters early on.
  // People tend to hide sturdy defenders, so the DEF guess is on the high side.
  // v12: online duel protocol version — both devices must run the same rules (an old device can't answer trap prompts)
  const PROTO = 12;
  function hiddenPool(s, pi) {
    const op = s.players[1 - pi], me = s.players[pi], pool = [];
    op.grave.forEach(id => { const c = card(id); if (c && c.type === 'monster') pool.push(c); });
    op.mon.forEach(m => { if (m && !m.down) pool.push(card(m.id)); });
    if (pool.length < 3) {
      me.hand.forEach(h => { const c = card(h.id); if (c && c.type === 'monster') pool.push(c); });
      me.mon.forEach(m => { if (m) pool.push(card(m.id)); });
    }
    return pool;
  }
  // v12: estimated chance (0..1) that one of the opponent's face-down monsters has ATK <= n — from public info only.
  // Hidden defenders lean sturdy, so the share is discounted a little.
  function hiddenChance(s, pi, n) {
    const pool = hiddenPool(s, pi);
    if (!pool.length) return 0.4;
    return 0.85 * pool.filter(c => (+c.atk || 0) <= n).length / pool.length;
  }
  function hiddenEst(s, pi) {
    const pool = hiddenPool(s, pi);
    if (!pool.length) return { a: 1000, d: 1200 };
    const avg = k => pool.reduce((x, c) => x + (+c[k] || 0), 0) / pool.length;
    return { a: Math.round(avg('atk')), d: Math.round(Math.max(avg('def'), avg('atk')) * 1.15) };
  }
  // v11: the duel as player pi may see it (opponent's face-down monsters masked) — used by UIs/tests to check no leak
  function publicView(s, pi) {
    const v = clone(s);
    v.players[1 - pi].mon = v.players[1 - pi].mon.map(m => m && m.down ? { uid: m.uid, down: true, pos: 'def', hidden: true } : m);
    v.players[1 - pi].hand = v.players[1 - pi].hand.map(h => ({ uid: h.uid }));
    v.players[1 - pi].deck = v.players[1 - pi].deck.map(() => null);
    return v;
  }
  function aiView(s) {
    const pi = s.active, me = s.players[pi], op = s.players[1 - pi];
    const he = hiddenEst(s, pi);
    const mk = (m, i) => m && Object.assign(fxView(card(m.id), effAtk(m)), { slot: i, id: m.id, a: effAtk(m), d: effDef(m), pos: m.pos, attacked: !!m.attacked,
      left: m.attacked ? 0 : (hasFx(m, 'c_double') ? 2 : 1) - (m.atkN || 0), flex: !m.attacked && !m.atkN && !m.changed && m.summonedTurn !== s.turn, endUsed: m.endT === s.turn },
      m.down ? { protect: false, down: true } : {}); // own face-down: its wall effects still work once attacked (it flips first), protect doesn't
    // opponent's face-down monsters: unknown card, estimated stats, no known effects
    const mkOp = (m, i) => m && (m.down ? Object.assign(fxView(null, 0), { slot: i, id: null, a: he.a, d: he.d, pos: 'def', attacked: false, left: 0, flex: false, endUsed: false, hidden: true }) : mk(m, i));
    const mine = me.mon.map(mk).filter(Boolean), ops = op.mon.map(mkOp).filter(Boolean);
    const seen = op.grave.filter(id => card(id).type === 'monster').map(id => card(id).atk).concat(ops.filter(o => !o.hidden).map(o => card(o.id).atk));
    const est = seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : 500;
    return { turn: s.turn, life0: s.life0, myLife: me.life, opLife: op.life, mine, ops, myTraps: me.st.filter(t => isDown(t) && ATTACK_TRAPS[card(t.id).effect]).length,
      opTraps: op.st.filter(isDown).length, opHand: op.hand.length, est, canAttack: s.turn > 1 && me.lockT !== s.turn, opLocked: op.lockT === s.turn + 1 };
  }
  // v8: what a monster's effect means to the AI. xv: extra value of having it on the field;
  // dLP / dV: what killing it costs the killer (LP from d_burn, value from d_draw / d_revive)
  function fxView(c, a) {
    const f = c && c.fx, o = { xv: 0, dLP: 0, dV: 0, dbl: false, direct: false, pierce: false, guard: false, immune: false, sap: 0, thorns: 0, endure: false, protect: false };
    if (!f) return o;
    const n = +f.n || 0;
    switch (f.k) {
      case 'c_aura': o.xv = n * 1.5; break;
      case 'c_trapimmune': o.immune = true; o.xv = 200; break;
      case 'c_pierce': o.pierce = true; o.xv = 250; break;
      case 'c_double': o.dbl = true; o.xv = a * 0.5; break;
      case 'c_direct': o.direct = true; o.xv = a * 0.6; break;
      case 'c_guard': o.guard = true; o.xv = 300; break;
      case 'd_burn': o.dLP = n; break;
      case 'd_draw': o.dV = 250 * n; break;
      case 'd_revive': o.dV = 0.5 * monVal(n * 0.8, n * 0.6); break;
      case 'c_sap': o.sap = n; o.xv = n * 0.6; break;
      case 'c_thorns': o.thorns = n; o.xv = n * 0.6; break;
      case 'c_endure': o.endure = true; o.xv = 250; break;
      case 'c_protect': o.protect = true; o.xv = 350; break;
    }
    return o;
  }
  // where a monster that is free to change should stand at end of turn
  function flexPos(m, maxA) { return m.a > maxA && !(m.protect && m.d > m.a) ? 'atk' : 'def'; }
  // opponent's likely reply next turn (greedy): LP damage and monster value we lose
  function oppResponse(fin, ops, V, cfg) {
    cfg = cfg || {};
    if (V.opLocked) return { dmg: 0, lost: 0 };
    const att = [];
    ops.forEach(o => { att.push({ a: o.a, w: 1, direct: o.direct }); if (o.dbl) att.push({ a: o.a, w: 1, direct: o.direct }); });
    if (V.opHand > 0) att.push({ a: V.est * (cfg.estMul || 1), w: cfg.estW === undefined ? 0.5 : cfg.estW });
    att.sort((x, y) => y.a - x.a);
    let alive = fin.map(m => Object.assign({}, m)), traps = V.myTraps, dmg = 0, lost = 0;
    for (const x of att) {
      let k = x.w;
      const prot = alive.some(m => m.protect && m.pos === 'def'); // v9: our defense-position protector must be attacked first
      if (x.direct && !prot) { dmg += x.a * k; continue; }
      if (!alive.length) { if (traps > 0) { k *= 0.45; traps--; } dmg += x.a * k; continue; }
      let bi = -1, bg = 0, bd = 0;
      alive.forEach((m, i) => {
        if (prot && !(m.protect && m.pos === 'def')) return;
        const xa = x.a - (m.sap || 0);
        let g = 0, d = 0;
        if (m.pos === 'atk' && m.a < xa) { d = m.guard ? 0 : xa - m.a; g = (m.endure && !m.endUsed ? 0 : m.val) + d; }
        else if (m.pos === 'def' && m.d < xa) g = m.endure && !m.endUsed ? 1 : m.val;
        g -= (m.thorns || 0) * 0.5;
        if (g > bg) { bg = g; bi = i; bd = d; }
      });
      if (bi < 0) continue;
      if (traps > 0) { k *= 0.45; traps--; }
      const t = alive[bi];
      dmg += bd * k - (t.thorns || 0) * k * 0.3;
      if (t.endure && !t.endUsed) { t.endUsed = true; continue; }
      lost += t.val * k;
      if (x.w === 1) alive = alive.filter((_, i) => i !== bi);
    }
    return { dmg, lost };
  }
  // choose attack/defense for monsters still free to change: start from the simple rule, then flip any that lowers the expected loss
  function bestStance(V, mine, ops, cfg, maxA) {
    const fin = mine.map(m => ({ slot: m.slot, a: m.a, d: m.d, val: monVal(m.a, m.d) + (m.xv || 0), guard: m.guard, flex: m.flex, pos: m.flex ? flexPos(m, maxA) : m.pos,
      sap: m.sap || 0, thorns: m.thorns || 0, endure: !!m.endure, endUsed: false, protect: !!m.protect }));
    const cost = r => r.dmg + r.lost;
    let t = oppResponse(fin, ops, V, cfg);
    if (cfg.stance !== false) fin.forEach(m => {
      if (!m.flex) return;
      m.pos = m.pos === 'atk' ? 'def' : 'atk';
      const t2 = oppResponse(fin, ops, V, cfg);
      if (cost(t2) < cost(t) - 1) t = t2; else m.pos = m.pos === 'atk' ? 'def' : 'atk';
    });
    return { fin, t };
  }
  function evalEnd(V, mine, ops, myLife, opLife, cfg) {
    if (opLife <= 0) return 1e6 + myLife;
    if (myLife <= 0) return -1e6;
    let maxA = 0; ops.forEach(o => { if (o.a > maxA) maxA = o.a; });
    const { fin, t } = bestStance(V, mine, ops, cfg, maxA);
    const w = cfg.w;
    let sc = lifeScore(myLife - t.dmg * w) - lifeScore(opLife) - t.lost * w;
    fin.forEach(m => { sc += m.val; });
    ops.forEach(o => { sc -= monVal(o.a, o.d) + (o.xv || 0); });
    if (myLife - t.dmg <= 0) sc -= 2500 * w;
    return sc;
  }
  // search over attack sequences (only attacks that kill or hit directly — never suicide / pointless bounces)
  function bestAttackPlan(V, cfg) {
    let best = { score: -Infinity, seq: [] }, nodes = 0;
    const rnd = cfg.rnd;
    function rec(mine, ops, myLife, opLife, seq, pen, trapsLeft) {
      nodes++;
      const leaf = evalEnd(V, mine, ops, myLife, opLife, cfg) - pen + (cfg.noise ? (rnd() - 0.5) * 2 * cfg.noise : 0);
      if (leaf > best.score) best = { score: leaf, seq: seq.slice() };
      if (opLife <= 0 || myLife <= 0 || !V.canAttack || nodes > 2500) return;
      for (let i = 0; i < mine.length; i++) {
        const m = mine[i];
        const left = m.left === undefined ? (m.attacked ? 0 : 1) : m.left;
        if (left <= 0 || (m.pos !== 'atk' && !m.flex)) continue;
        const A = Object.assign({}, m, { left: left - 1, attacked: left - 1 <= 0, flex: false, pos: 'atk' });
        const prot = ops.some(o => o.protect && o.pos === 'def');
        const tl = ops.length ? ops.map((o, j) => j).filter(j => !prot || (ops[j].protect && ops[j].pos === 'def')) : [-1];
        if (ops.length && m.direct && !prot) tl.push(-1);
        for (const j of tl) {
          let nm = mine.slice(), no = ops, ml = myLife, ol = opLife, np = pen;
          nm[i] = A;
          if (j === -1) ol -= m.a;
          else {
            const D = ops[j];
            const ma = m.a - (D.sap || 0); // v9: sap lowers our attacker before the battle (and it stays lowered)
            if (D.sap) nm[i] = Object.assign({}, A, { a: Math.max(0, ma) });
            ml -= D.thorns || 0;
            const keep = D.endure && !D.endUsed; // survives this battle once
            const gone = () => keep ? ops.map((o, k) => k === j ? Object.assign({}, o, { endUsed: true }) : o) : ops.filter((_, k) => k !== j);
            if (D.pos === 'atk') {
              if (ma > D.a) { no = gone(); if (!D.guard) ol -= ma - D.a; }
              else if (ma === D.a && !keep) { no = gone(); nm = nm.filter((_, k) => k !== i); }
              else continue; // suicide
            } else if (ma > D.d) { no = gone(); if (m.pierce && !D.guard) ol -= ma - D.d; if (D.hidden) np += 120 + 0.1 * monVal(m.a, m.d); } // v11: a face-down target may be sturdier than guessed
            else continue; // bounce / recoil
            if (!cfg.noDpen && !keep) { ml -= D.dLP || 0; np += D.dV || 0; } // its "when destroyed" effect hurts us
          }
          if (trapsLeft > 0 && !m.immune) np += cfg.trapRisk * (monVal(m.a, m.d) * 0.8 + 200);
          seq.push({ slot: m.slot, tslot: j === -1 ? -1 : ops[j].slot, flip: m.pos !== 'atk' });
          rec(nm, no, ml, ol, seq, np, m.immune ? trapsLeft : trapsLeft - 1);
          seq.pop();
        }
      }
    }
    rec(V.mine, V.ops, V.myLife, V.opLife, [], 0, V.opTraps);
    return best;
  }
  function smartAction(s, L, legal) {
    const rnd = () => srand(s);
    const pi = s.active, me = s.players[pi];
    const cfg = Object.assign({ L, w: 0.35 + 0.5 * L / 100, trapRisk: L >= 40 ? 0.5 * (L - 40) / 60 : 0, noise: (100 - L) * 3, rnd, handPen: 0.4 }, AI_TUNE);
    const slip = (AI_TUNE.slipMax !== undefined ? AI_TUNE.slipMax : 0.8) * Math.pow(1 - L / 100, 1.5); // chance of a careless choice at a decision point
    const V = aiView(s);
    const H = uid => card(me.hand.find(h => h.uid === uid).id);
    const magics = legal.filter(a => a.type === 'magic');
    const byEff = e => magics.filter(a => H(a.uid).effect === e);
    const sums = legal.filter(a => a.type === 'summon');
    const plan = Vx => bestAttackPlan(Vx, cfg);
    const withV = o => Object.assign({}, V, o);
    // best plan including this turn's summon (if still available)
    function summonOptions() {
      const seen = {}, mons = [];
      sums.forEach(a => { const c = H(a.uid); if (!seen[c.id]) { seen[c.id] = 1; mons.push({ uid: a.uid, c }); } });
      const byA = mons.slice().sort((x, y) => y.c.atk - x.c.atk).slice(0, 3);
      const byD = mons.slice().sort((x, y) => y.c.def - x.c.def).slice(0, 1);
      let cand = byA.concat(byD.filter(x => !byA.includes(x)));
      cand = cand.concat(mons.filter(x => x.c.fx && !cand.includes(x)).slice(0, 3)); // v8: effect monsters are worth a look
      const out = [];
      // v11: a defender usually goes down face-down (the opponent can't read it) unless it needs to be face-up
      cand.forEach(x => ['atk', 'def'].forEach(pos => out.push({ uid: x.uid, pos: pos === 'def' && L >= 30 && setOk(x.c) ? 'set' : pos, c: x.c })));
      return out;
    }
    const sOpts = summonOptions();
    function bestWithSummon(Vx) {
      let best = { score: plan(Vx).score, opt: null };
      if (Vx.mine.length < ZONES) sOpts.forEach(o => {
        const fv = fxView(o.c, o.c.atk), set = o.pos === 'set';
        const nm = Object.assign(fv, { slot: -1, id: o.c.id, a: o.c.atk, d: o.c.def, pos: set ? 'def' : o.pos, attacked: false, left: fv.dbl ? 2 : 1, flex: false }, set ? { protect: false, down: true } : {});
        const sv = set ? { V: Object.assign({}, Vx, { mine: Vx.mine.concat([nm]) }), bonus: 40 } : summonView(Object.assign({}, Vx, { mine: Vx.mine.concat([nm]) }), o.c);
        let sc = plan(sv.V).score + sv.bonus - cfg.handPen * monVal(o.c.atk, o.c.def);
        // v9: one or two walls hold the line; more only clog the zones (no attacker can be summoned later)
        if (isWall(o.c)) { const w = Vx.mine.filter(m => isWall(card(m.id))).length; sc -= w * 450 + (Vx.mine.length >= 3 ? 250 : 0); }
        if (sc > best.score) best = { score: sc, opt: o };
      });
      return best;
    }
    // the board right after this monster's "when summoned" effect
    function summonView(Vx, c) {
      const f = c.fx; let bonus = 0;
      if (!f || f.k.indexOf('s_') !== 0) return { V: Vx, bonus };
      const n = +f.n || 0, o = Object.assign({}, Vx);
      if (f.k === 's_draw') bonus += 250 * n;
      else if (f.k === 's_heal') o.myLife += n;
      else if (f.k === 's_burn') o.opLife -= n;
      else if (f.k === 's_break') { if (o.opTraps > 0) { o.opTraps--; bonus += 150; } }
      else if (f.k === 's_rally') o.mine = o.mine.map(m => m.slot === -1 ? m : Object.assign({}, m, { a: m.a + n }));
      else if (f.k === 's_destroy') {
        let bj = -1; o.ops.forEach((x, j) => { if (!x.hidden && x.a <= n && (bj < 0 || x.a > o.ops[bj].a)) bj = j; });
        if (bj >= 0) { o.myLife -= o.ops[bj].dLP || 0; bonus -= o.ops[bj].dV || 0; o.ops = o.ops.filter((_, j) => j !== bj); }
      }
      return { V: o, bonus };
    }
    // 0. lethal burn
    const burns = byEff('burn').concat(byEff('drain'));
    const lethal = burns.find(a => H(a.uid).param >= V.opLife);
    if (lethal) return lethal;
    // 1. set traps (they only work face-down on the field)
    const set = legal.find(a => a.type === 'set');
    if (set && (L >= 20 || rnd() > slip)) return set;
    // 2. draw when the deck can afford it
    const dr = byEff('draw').find(a => me.deck.length > H(a.uid).param + 4);
    if (dr) return dr;
    const base = bestWithSummon(V);
    // 3. heal when low (or a careless early heal)
    const heal = byEff('heal')[0];
    if (heal) {
      const t = oppResponse(V.mine.map(m => ({ a: m.a, d: m.d, val: monVal(m.a, m.d), pos: m.pos })), V.ops, V, cfg);
      if (me.life <= s.life0 * 0.45 || (L >= 50 && t.dmg >= me.life * 0.8) || (me.life < s.life0 && rnd() < slip)) return heal;
    }
    // 4. storm the opponent's set cards before attacking
    const storm = byEff('storm')[0];
    if (storm && V.opTraps > 0 && (V.mine.length || sOpts.length) && V.canAttack) return storm;
    // 5. wipe only when the board is clearly losing
    const wipe = byEff('wipe')[0];
    if (wipe && V.ops.length) {
      const sc = bestWithSummon(withV({ mine: [], ops: [] })).score - 300;
      if (sc > base.score + 200) return wipe;
    }
    // 6. removal on the target that helps most (not wasted on weak monsters)
    const destAll = byEff('destroy');
    const dest = destAll.filter(a => !s.players[1 - pi].mon[a.target].down); // face-up targets (known ATK)
    const destDown = destAll.filter(a => s.players[1 - pi].mon[a.target].down); // v12: face-down — flips it, destroys only if weak enough
    if (dest.length) {
      let bestA = null, bestG = 0;
      let myMax = 0; V.mine.forEach(m => { if (m.a > myMax) myMax = m.a; });
      // a threat: beats one of ours, walls our best attacker, or hits us directly
      const threat = o => !V.mine.length || V.mine.some(m => o.a > (m.pos === 'atk' ? m.a : m.d)) || (o.pos === 'def' && o.d >= myMax);
      dest.forEach(a => {
        const t = s.players[1 - pi].mon[a.target];
        const cost = 250 + Math.min(H(a.uid).param, 2500) * 0.3; // stronger removal is worth keeping for a bigger target
        const g = bestWithSummon(withV({ ops: V.ops.filter(o => o.slot !== a.target) })).score - cost - base.score;
        if (g < 5e5 && L >= 40 && !threat(V.ops.find(o => o.slot === a.target))) return;
        if (g > bestG || (g === bestG && bestA && effAtk(t) > effAtk(s.players[1 - pi].mon[bestA.target]))) { bestG = g; bestA = a; }
      });
      if (!bestA && rnd() < slip) { dest.sort((a, b) => effAtk(s.players[1 - pi].mon[b.target]) - effAtk(s.players[1 - pi].mon[a.target])); bestA = dest[0]; }
      if (bestA) return bestA;
    }
    // v12: no good face-up target — a destroy spell may gamble on a face-down monster when the odds look decent.
    // The odds come from public info only (hiddenChance); the hidden card itself is never read.
    if (destDown.length && V.mine.length) {
      let bestA = null, bestE = 0;
      destDown.forEach(a => {
        const prm = H(a.uid).param, p = hiddenChance(s, pi, prm);
        if (p < 0.45) return;
        const cost = 250 + Math.min(prm, 2500) * 0.3;
        const g = bestWithSummon(withV({ ops: V.ops.filter(o => o.slot !== a.target) })).score - base.score;
        const e = p * Math.min(g, 5000) + 80 - cost; // +80: even a miss shows what the card is
        if (e > bestE) { bestE = e; bestA = a; }
      });
      if (bestA) return bestA;
    }
    // 7. revive a strong monster
    const rev = byEff('revive');
    if (rev.length && V.mine.length < ZONES) {
      let bestA = null, bestG = 0;
      const seenR = {};
      rev.forEach(a => {
        const id = me.grave[a.target]; if (seenR[id]) return; seenR[id] = 1;
        const c = card(id);
        const nm = { slot: -1, id, a: c.atk, d: c.def, pos: 'atk', attacked: false, flex: false };
        const g = bestWithSummon(withV({ mine: V.mine.concat([nm]) })).score - 250 - base.score;
        if (g > bestG) { bestG = g; bestA = a; }
      });
      if (bestA) return bestA;
    }
    // 8. summon: strongest useful monster, position chosen by the threat it faces
    if (sOpts.length) {
      if (rnd() < slip) { // careless: a random monster, position by the simple rule (still no attack-position suicide)
        const o = sOpts[Math.floor(rnd() * sOpts.length)];
        let maxA = 0; V.ops.forEach(x => { if (x.a > maxA) maxA = x.a; });
        return { type: 'summon', uid: o.uid, pos: o.c.atk > maxA || (V.ops.length === 0) ? 'atk' : 'def' };
      }
      if (base.opt) return { type: 'summon', uid: base.opt.uid, pos: base.opt.pos };
    }
    // 8b. v8 magic: continuous field, hand disruption, burn, life per monster, swap / shift on a key target
    const cf = byEff('cfield')[0];
    if (cf && (V.mine.length || me.hand.length >= 5)) return cf;
    const disc = byEff('discard')[0];
    if (disc && V.opHand >= 1 && !cfg.noDisc) return disc;
    if (burns.length && !cfg.burnLate && (L >= 30 || rnd() > slip)) return burns[0];
    const lpp = byEff('lpper')[0];
    if (lpp) { const n = V.mine.length + V.ops.length; if (n * H(lpp.uid).param >= 900 || (me.life < s.life0 * 0.5 && n)) return lpp; }
    for (const e of ['swap', 'shift']) {
      const xs = byEff(e);
      if (!xs.length) continue;
      const cur = plan(V).score;
      let bestA = null, bestG = 150;
      xs.forEach(a => {
        const ops = V.ops.map(o => o.slot !== a.target ? o : (e === 'swap' ? Object.assign({}, o, { a: o.d, d: o.a }) : Object.assign({}, o, { pos: o.pos === 'atk' ? 'def' : 'atk' })));
        const g = plan(withV({ ops })).score - cur;
        if (g > bestG) { bestG = g; bestA = a; }
      });
      if (bestA) return bestA;
    }
    // 9. buffs: when they turn a fight / enable lethal / clearly improve the board (equips too)
    const ups = byEff('atkup').concat(byEff('equip'));
    if (ups.length && V.mine.length) {
      const cur = plan(V).score;
      let bestA = null, bestG = 0;
      ups.forEach(a => {
        const p = H(a.uid).param;
        const g = plan(withV({ mine: V.mine.map(m => m.slot === a.target ? Object.assign({}, m, { a: m.a + p }) : m) })).score - cur - (0.65 * p + 100);
        if (g > bestG) { bestG = g; bestA = a; }
      });
      if (!bestA && me.hand.length >= 6) { // hand clogged: buff the best monster
        const t = ups.slice().sort((a, b) => effAtk(me.mon[b.target]) - effAtk(me.mon[a.target]))[0];
        if (t) bestA = t;
      }
      if (bestA) return bestA;
    }
    // 10. attacks (lethal first, best order, trap-aware)
    const pl = plan(V);
    if (pl.seq.length && !(pl.score < 5e5 && rnd() < slip * 0.6)) {
      const st = pl.seq[0];
      if (st.flip) return { type: 'position', slot: st.slot };
      return { type: 'attack', slot: st.slot, target: st.tslot };
    }
    // 11. end-of-turn stance: defense when outclassed, attack when dominating
    let maxA = 0; V.ops.forEach(o => { if (o.a > maxA) maxA = o.a; });
    const { fin } = bestStance(V, V.mine, V.ops, cfg, maxA);
    for (const m of fin) {
      if (!m.flex) continue;
      const cur = s.players[pi].mon[m.slot].pos;
      if (m.pos !== cur && !(rnd() < slip * 0.5)) return { type: 'position', slot: m.slot };
    }
    if (burns.length && cfg.burnLate) return burns[0];
    // 12. lock the opponent's attacks when their reply would hurt
    const lk = byEff('lock')[0];
    if (lk && V.ops.length) {
      const t = oppResponse(fin, V.ops, V, cfg);
      if (t.dmg + t.lost > 700 || me.hand.length >= 6) return lk;
    }
    return { type: 'end' };
  }
  function cpuPlanDebug(s, level) { const L = aiLevel(level); return bestAttackPlan(aiView(s), { L, w: 0.35 + 0.5 * L / 100, trapRisk: 0, noise: 0, rnd: Math.random }); }
  function canBeatSomething(m, opMons, he) {
    const a = effAtk(m);
    return opMons.some(x => (x.m.pos === 'atk' ? effAtk(x.m) : x.m.down && he ? he.d : effDef(x.m)) < a);
  }

  // run a whole turn for CPU; returns list of {action, state} steps
  function cpuTurn(s, level, maxSteps) {
    const steps = [];
    let cur = s;
    const me = s.active;
    for (let i = 0; i < (maxSteps || 60); i++) {
      if (cur.winner !== null || actor(cur) !== me) break;
      const a = cpuAction(cur, level);
      const r = apply(cur, a);
      if (!r.ok) throw new Error('CPU illegal action ' + JSON.stringify(a));
      steps.push({ action: a, state: r.state, ev: r.ev });
      cur = r.state;
      if (a.type === 'end') break;
    }
    if (cur.winner === null && cur.active === me && !cur.pendingTrap) { // forced end
      const r = apply(cur, { type: 'end' });
      steps.push({ action: { type: 'end' }, state: r.state, ev: r.ev });
    }
    return steps;
  }

  // ---------- simulation ----------
  function simulate(opt) {
    const settings = mergeSettings(opt.settings);
    const days = opt.days || 30, pts = opt.ptsPerDay || 10, allClear = opt.allClear !== false;
    const rnd = mulberry(opt.seed || 12345);
    let cumulative = 0, gauge = 0, packs = 0, earned = 0, opened = 0, streak = 0;
    const owned = {};
    starterDeck().forEach(id => { owned[id] = (owned[id] || 0) + 1; });
    const unlockDay = {};
    const rarity = { N: 0, R: 0, SR: 0, UR: 0 };
    const timeline = [];
    const step = Math.max(1, Math.floor(days / 10));
    for (let d = 1; d <= days; d++) {
      cumulative += pts; gauge += pts;
      while (gauge >= settings.gaugeMax) { gauge -= settings.gaugeMax; packs++; earned++; }
      if (allClear) {
        streak++;
        if (settings.allClearBonus) { packs += settings.allClearPacks; earned += settings.allClearPacks; }
      } else streak = 0;
      const un = unlockedSeries(settings, cumulative);
      un.forEach(sr => { if (!unlockDay[sr]) unlockDay[sr] = d; });
      const latest = un[un.length - 1];
      let n = Math.min(packs, settings.openPerDay);
      for (let k = 0; k < n; k++) {
        drawPack(settings, latest, rnd, streak).forEach(id => { owned[id] = (owned[id] || 0) + 1; rarity[card(id).rarity]++; });
        packs--; opened++;
      }
      if (d % step === 0 || d === days) timeline.push({ day: d, cumulative, latest, packsOpened: opened, stock: packs, deckAtk: deckStrength(owned, settings) });
    }
    return {
      days, ptsPerDay: pts, cumulative, packsEarned: earned, packsOpened: opened, packsStock: packs,
      unlocked: unlockedSeries(settings, cumulative), unlockDay,
      distinct: Object.keys(owned).length, total: Object.values(owned).reduce((a, b) => a + b, 0),
      rarity, deckAtk: deckStrength(owned, settings), timeline,
    };
  }
  // average ATK of the best 20 monster copies one could put in a deck
  function deckStrength(owned, settings) {
    const list = [];
    Object.keys(owned).forEach(id => {
      const c = card(id);
      if (c && c.type === 'monster') for (let i = 0; i < Math.min(owned[id], (settings && settings.maxCopies) || 3); i++) list.push(c.atk);
    });
    list.sort((a, b) => b - a);
    const top = list.slice(0, 20);
    return top.length ? Math.round(top.reduce((a, b) => a + b, 0) / top.length) : 0;
  }
  function winCardFor(n) { // nth milestone (1-based)
    const id = 'w-' + String(n).padStart(2, '0');
    return BY_ID[id] ? id : null;
  }

  // ---------------- family: roles, players, approval rules, mom-as-player (v6) ----------------
  const ROLES = ['son', 'dad', 'mom'];
  // players come from the profiles doc: son + dad always; mom only when profiles.mom.player === true
  function playersOf(profiles) {
    const out = ['son', 'dad'];
    if (profiles && profiles.mom && profiles.mom.player === true) out.push('mom');
    return out;
  }
  // nobody approves their own task; son's → dad/mom, dad's → son/mom, mom's → dad/son
  function canApprove(approver, player) {
    if (!approver || !player || approver === player) return false;
    return ROLES.includes(approver) && ROLES.includes(player);
  }
  // who may edit a player's task list (editor = the parent signed into the parent menu)
  function canEditTasks(editor, player) {
    if (player === 'son') return editor === 'dad' || editor === 'mom';
    if (player === 'dad') return editor === 'dad';
    if (player === 'mom') return editor === 'mom';
    return false;
  }
  function newPlayerState() {
    const cards = {};
    starterDeck().forEach(id => { cards[id] = (cards[id] || 0) + 1; });
    return {
      cards, deck: starterDeck(), gauge: 0, packs: 0, cumulative: 0, used: 0, usedLog: [],
      streak: 0, lastAllClear: null, bonusDates: [], cpuWins: 0, cpuLosses: 0, cpuToday: { date: '', count: 0 },
      openedToday: { date: '', count: 0 }, stage: 1, cleared: [], online: { w: 0, l: 0 }, days: {}, notices: [], winCards: [],
      rewardBlock: { wins: 0, score: 0 }, rewardLog: [],
    };
  }
  function fixPlayerState(st) { const d = newPlayerState(); st = st || d; Object.keys(d).forEach(k => { if (st[k] === undefined) st[k] = d[k]; }); return st; }
  function defaultTasks(p) {
    if (p === 'son') return { list: [
      { id: 't1', name: '{宿題|しゅくだい}', pts: 3, repeat: 'daily', days: [], deadline: '', active: true },
      { id: 't2', name: 'からての れんしゅう', pts: 3, repeat: 'daily', days: [], deadline: '', active: true },
      { id: 't3', name: 'かたづけ', pts: 2, repeat: 'daily', days: [], deadline: '', active: true },
      { id: 't4', name: 'はみがき', pts: 1, repeat: 'daily', days: [], deadline: '', active: true },
      { id: 't5', name: 'あしたの じゅんび', pts: 1, repeat: 'daily', days: [], deadline: '', active: true },
    ] };
    if (p === 'mom') return { list: [
      { id: 't1', name: 'ストレッチ', pts: 2, repeat: 'daily', days: [], deadline: '', active: true },
      { id: 't2', name: 'よみきかせ', pts: 2, repeat: 'daily', days: [], deadline: '', active: true },
    ] };
    return { list: [
      { id: 't1', name: 'しょっきあらい', pts: 2, repeat: 'daily', days: [], deadline: '', active: true },
      { id: 't2', name: 'うんどう', pts: 2, repeat: 'daily', days: [], deadline: '', active: true },
    ] };
  }
  // Turn mom's player role on/off on a store ({get, put, mutate}). Non-destructive both ways:
  // ON creates state:mom / tasks:mom only if missing; OFF only flips the flag (her data stays).
  async function setMomPlayer(store, on) {
    const r = await store.mutate('profiles', pr => {
      pr = pr || {}; pr.mom = pr.mom || {};
      pr.mom.player = !!on;
      if (on && !pr.mom.playerSince) pr.mom.playerSince = new Date().toISOString();
      return pr;
    }, {});
    if (!r.ok) return r;
    if (on) {
      if (!store.get('state:mom')) await store.put('state:mom', newPlayerState());
      if (!store.get('tasks:mom')) await store.put('tasks:mom', defaultTasks('mom'));
    }
    return { ok: true };
  }

  // ---------------- starting LP (v8) ----------------
  const LIFE_OPTIONS = [4000, 6000, 8000, 10000, 16000];
  // CPU stage idx (0-based) → starting LP for both sides; falls back to settings.life
  function stageLife(settings, idx) {
    const v = settings && Array.isArray(settings.stageLife) ? Math.round(+settings.stageLife[idx]) : NaN;
    if (isFinite(v) && v > 0) return v;
    return Math.round(+(settings && settings.life) || 4000);
  }
  // online: the LP the invited player picked (sanitized); default settings.onlineLife
  function onlineLife(settings, picked) {
    const v = Math.round(+picked);
    if (isFinite(v) && v >= 100 && v <= 99999) return v;
    const d = Math.round(+(settings && settings.onlineLife));
    return isFinite(d) && d > 0 ? d : 8000;
  }

  // ---------------- CPU reward rarity (v6) ----------------
  function stageWeight(settings, idx) {
    const w = settings && Array.isArray(settings.stageWeights) ? +settings.stageWeights[idx] : NaN;
    return isFinite(w) && w >= 0 ? w : idx + 1;
  }
  function rewardBand(settings, avg) {
    const bands = ((settings && settings.rewardBands) || DEFAULT_SETTINGS.rewardBands).slice().sort((a, b) => (+a.min || 0) - (+b.min || 0));
    let b = bands[0];
    bands.forEach(x => { if ((avg || 0) >= (+x.min || 0)) b = x; });
    return b;
  }
  // odds in percent (normalized to 100) for a block average
  function rewardOdds(settings, avg) {
    const b = rewardBand(settings, avg), tot = RAR.reduce((a, r) => a + Math.max(0, +b[r] || 0), 0) || 1;
    const o = {}; RAR.forEach(r => { o[r] = Math.max(0, +b[r] || 0) / tot * 100; }); return o;
  }
  function blockOf(st) { const b = st.rewardBlock || {}; return { wins: +b.wins || 0, score: +b.score || 0 }; }
  function blockAvg(st) { const b = blockOf(st); return b.wins ? b.score / b.wins : 0; }
  // reward pool for a rarity: unowned win-series cards first, then unlocked-series cards (unowned first),
  // then any win/unlocked card (duplicates); if a rarity has no card at all, step down (then up).
  function pickRewardCard(settings, rarity, owned, cumulative, rnd) {
    rnd = rnd || Math.random; owned = owned || {};
    // v10: ごほうびの弾カードは「解禁済みの最新弾」だけから
    const nums = unlockedSeries(settings, cumulative).filter(x => typeof x === 'number' && x > 0);
    const un = nums.length ? [Math.max.apply(null, nums)] : [];
    const pick = l => l[Math.floor(rnd() * l.length)];
    const tryR = r => {
      const win = CARDS.filter(c => c.series === 'win' && c.rarity === r && inPool(c));
      const ser = CARDS.filter(c => un.includes(c.series) && c.rarity === r && inPool(c));
      const tiers = [win.filter(c => !owned[c.id]), ser.filter(c => !owned[c.id]), win.concat(ser)];
      for (const t of tiers) if (t.length) return pick(t).id;
      return null;
    };
    const i = RAR.indexOf(rarity);
    for (let k = i; k >= 0; k--) { const id = tryR(RAR[k]); if (id) return id; }
    for (let k = i + 1; k < RAR.length; k++) { const id = tryR(RAR[k]); if (id) return id; }
    return null;
  }
  // apply one CPU win to a player state (mutates st). Returns what happened for UI + logs.
  function cpuWin(st, settings, cpuIdx, rnd) {
    rnd = rnd || Math.random;
    const S = settings, gained = stageWeight(S, cpuIdx);
    const b = blockOf(st);
    b.wins++; b.score += gained;
    st.cpuWins = (st.cpuWins || 0) + 1;
    const every = Math.max(1, +S.winEvery || 10);
    const out = { gained, block: { wins: b.wins, score: b.score }, avg: b.score / b.wins, award: null };
    if (st.cpuWins % every === 0) {
      const avg = b.score / b.wins, odds = rewardOdds(S, avg);
      const rolled = rollRarity(odds, rnd);
      const id = pickRewardCard(S, rolled, st.cards, st.cumulative, rnd);
      out.reward = { rolled, avg: Math.round(avg * 100) / 100, score: b.score, wins: b.wins, odds };
      if (id) {
        out.award = id; out.reward.card = id; out.reward.rarity = card(id).rarity;
        st.cards[id] = (st.cards[id] || 0) + 1;
        st.winCards = st.winCards || []; st.winCards.push(id);
      }
      st.rewardLog = st.rewardLog || [];
      st.rewardLog.push({ ts: new Date().toISOString(), card: id, rarity: id ? card(id).rarity : null, rolled, score: b.score, wins: b.wins, avg: out.reward.avg, cpuWins: st.cpuWins });
      if (st.rewardLog.length > 200) st.rewardLog.splice(0, st.rewardLog.length - 200);
      b.wins = 0; b.score = 0; // new block
    }
    st.rewardBlock = b;
    return out;
  }

  return {
    setCards, card, allCards, inPool, isRetired, collectionCount, protectors, isWall, mulberry, shuffle, STARTER, starterDeck, DEFAULT_SETTINGS, DEFAULT_CPUS,
    defaultSettings, mergeSettings, V7_DECKS, V8_DECKS, packPool, effectiveRates, streakMult, drawPack, unlockedSeries, SERIES, RAR,
    validateDeck, newDuel, legalActions, isLegal, apply, actor, aiTrapChoice, hiddenEst, hiddenChance, publicView, PROTO, surrender, cpuAction, cpuActionBasic, cpuTurn, aiLevel, cpuPlanDebug, AI_TUNE, effAtk, effDef,
    hasFx, fxOf, refresh, FX_KINDS, fxLabel, LIFE_OPTIONS, stageLife, onlineLife,
    simulate, deckStrength, winCardFor, clone, awardPoints, addDaysYMD, rerateOpen, canRerate, rerate, entryBase,
    stageWeight, rewardBand, rewardOdds, blockAvg, pickRewardCard, cpuWin, rollRarity,
    ROLES, playersOf, canApprove, canEditTasks, newPlayerState, fixPlayerState, defaultTasks, setMomPlayer,
  };
});
