/* タスクカードバトル — main UI */
(function () {
  'use strict';
  const E = window.Engine, F = window.Furi;
  const fu = F.fu, esc = F.esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const ROLES = E.ROLES;
  // players are derived from the profiles doc (mom joins only when 「ママもプレイヤー」 is ON)
  const players = () => E.playersOf(A.store && A.store.get('profiles'));
  const isPlayer = who => !!who && players().includes(who);
  const ICON = { son: '🧒', dad: '🧔', mom: '👩' };
  const DEFAULT_NAMES = { son: 'こども', dad: 'パパ', mom: 'ママ' };
  const A = window.A = {
    store: null, test: false, me: null, view: 'boot', params: {}, settings: E.defaultSettings(),
    lock: false, dayOffset: 0, parentAs: null,
  };

  // ---------------- utils ----------------
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const nowD = () => new Date(Date.now() + A.dayOffset * 86400000);
  const today = () => ymd(nowD());
  function addDays(ds, n) { const [y, m, d] = ds.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); }
  const dow = ds => { const [y, m, d] = ds.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clone = o => JSON.parse(JSON.stringify(o));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const nameOf = who => { const p = A.store && A.store.get('profiles'); return (p && p[who] && p[who].name) || DEFAULT_NAMES[who]; };
  const others = p => players().filter(q => q !== p);
  A.util = { fu, esc, $, $$, today, addDays, uid, sleep, nameOf, others, clone, players, isPlayer, ICON };
  A.players = players; A.isPlayer = isPlayer;

  function toast(html, ms) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.innerHTML = html; t.style.opacity = 1;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.style.opacity = 0; }, ms || 2400);
  }
  A.toast = toast;
  function modal(html, opt) {
    closeModal();
    const m = document.createElement('div');
    m.id = 'modal';
    m.innerHTML = '<div class="box ' + ((opt && opt.cls) || '') + '">' + html + '</div>';
    if (!opt || !opt.sticky) m.addEventListener('click', e => { if (e.target === m) closeModal(); });
    document.body.appendChild(m);
    return m.firstChild;
  }
  function closeModal() { const m = $('#modal'); if (m) m.remove(); }
  A.modal = modal; A.closeModal = closeModal;
  function confirmBox(html, okLabel, cancelLabel) {
    return new Promise(res => {
      const b = modal('<div>' + html + '</div><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-x>' + (cancelLabel || fu('やめる')) + '</button><button class="btn gold" data-ok>' + (okLabel || 'OK') + '</button></div>', { sticky: true });
      b.querySelector('[data-x]').onclick = () => { closeModal(); res(false); };
      b.querySelector('[data-ok]').onclick = () => { closeModal(); res(true); };
    });
  }
  A.confirm = confirmBox;
  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  A.download = download;

  // ---------------- sha256 ----------------
  async function sha256(str) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256js(str);
  }
  function sha256js(ascii) { // fallback for non-secure contexts
    const rr = (v, n) => (v >>> n) | (v << (32 - n));
    const K = [], H = [];
    let primeCounter = 0; const isComposite = {};
    for (let c = 2; primeCounter < 64; c++) {
      if (!isComposite[c]) {
        for (let i = 0; i < 313; i += c) isComposite[i] = c;
        H[primeCounter] = (Math.pow(c, .5) * 4294967296) | 0;
        K[primeCounter++] = (Math.pow(c, 1 / 3) * 4294967296) | 0;
      }
    }
    const bytes = Array.from(new TextEncoder().encode(ascii));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 255);
    let hash = H.slice(0, 8);
    for (let j = 0; j < bytes.length; j += 64) {
      const w = [];
      for (let i = 0; i < 16; i++) w[i] = (bytes[j + i * 4] << 24) | (bytes[j + i * 4 + 1] << 16) | (bytes[j + i * 4 + 2] << 8) | bytes[j + i * 4 + 3];
      const old = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        if (i >= 16) w[i] = (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0;
        const t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ (~e & hash[6])) + K[i] + w[i];
        const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(t1 + t2) | 0].concat(hash); hash[4] = (hash[4] + t1) | 0; hash.length = 8;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
    }
    return hash.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }
  async function makeCred(pw) { const salt = uid() + uid(); return { salt, hash: await sha256(salt + pw) }; }
  async function checkPw(who, pw) {
    const p = A.store.get('profiles');
    if (!p || !p[who]) return false;
    return (await sha256(p[who].salt + pw)) === p[who].hash;
  }

  // ---------------- data model ----------------
  const newState = () => E.newPlayerState();
  const fixState = st => E.fixPlayerState(st);
  const getState = p => fixState(A.store.get('state:' + p));
  A.getState = getState; A.newState = newState; A.fixState = fixState;
  const defaultTasks = p => E.defaultTasks(p);
  A.defaultTasks = defaultTasks;
  const tasksDoc = p => A.store.get('tasks:' + p) || { list: [] };
  function tasksOn(p, date) {
    const d = dow(date);
    return tasksDoc(p).list.filter(t => t.active !== false && (t.special ? t.date === date
      : t.repeat === 'daily' || (t.repeat === 'weekly' && (t.days || []).includes(d)) || (t.repeat === 'once' && t.date === date)));
  }
  A.tasksOn = tasksOn;
  const pendingItems = () => (A.store.get('pending') || { items: [] }).items || [];
  function statusOf(p, t, date) {
    const st = getState(p);
    if ((st.days[date] || []).some(e => e.taskId === t.id)) return 'ok';
    if (pendingItems().some(i => i.player === p && i.taskId === t.id && i.date === date)) return 'wait';
    return 'todo';
  }
  // approver must be someone else; items of a player who is currently switched off (mom) are held, not shown
  function canApprove(approver, item) { return E.canApprove(approver, item.player) && isPlayer(item.player); }
  A.canApprove = canApprove;
  function curStreak(st) {
    if (!st.lastAllClear) return 0;
    return (st.lastAllClear === today() || st.lastAllClear === addDays(today(), -1)) ? st.streak : 0;
  }
  A.curStreak = curStreak;

  // ---------------- actions ----------------
  async function pressDone(p, t) {
    const date = today();
    let late = false;
    if (t.deadline) { const n = nowD(); late = (pad(n.getHours()) + ':' + pad(n.getMinutes())) > t.deadline; }
    const r = await A.store.mutate('pending', doc => {
      doc.items = doc.items || [];
      if (doc.items.some(i => i.player === p && i.taskId === t.id && i.date === date)) return false;
      doc.items.push({ id: uid(), player: p, taskId: t.id, name: t.name, pts: +t.pts || 0, special: !!t.special, date, ts: new Date().toISOString(), late });
      return doc;
    }, { items: [] });
    if (r.ok) { A.store.log('task_done', p, { taskId: t.id, name: t.name, date, late }); Snd.play('ok'); toast(fu('できた！ しょうにん まってね')); }
    render();
  }
  async function approve(item, approver, adj) {
    if (!canApprove(approver, item)) { toast('この人は承認できません'); return; }
    const S = A.settings;
    const aw = E.awardPoints(item.pts, item.late, S, adj || 0);
    const pts = aw.pts;
    let info = { packs: 0, allClear: false, dup: false };
    const r = await A.store.mutate('state:' + item.player, st => {
      st = fixState(st);
      info = { packs: 0, allClear: false, dup: false };
      const day = st.days[item.date] = st.days[item.date] || [];
      if (day.some(e => e.taskId === item.taskId)) { info.dup = true; return false; }
      day.push({ taskId: item.taskId, name: item.name, pts, base: aw.base, adj: aw.adj, adjPts: aw.delta, approver, ts: new Date().toISOString(), special: !!item.special, late: !!item.late });
      if (aw.adj > 0) st.notices.push({ id: uid(), ts: new Date().toISOString(), cls: 'good', text: '🌟「' + item.name + '」 とくに がんばった！ ＋' + aw.delta + 'pt', by: approver });
      else if (aw.adj < 0) st.notices.push({ id: uid(), ts: new Date().toISOString(), cls: 'soft', text: '「' + item.name + '」 つぎは ていねいに（' + (aw.delta ? '−' + (-aw.delta) + 'pt' : '±0') + '）', by: approver });
      st.cumulative += pts; st.gauge += pts;
      const gm = Math.max(1, +S.gaugeMax || 10);
      while (st.gauge >= gm) { st.gauge -= gm; st.packs++; info.packs++; }
      const normal = tasksOn(item.player, item.date).filter(t => !t.special);
      if (normal.length && normal.every(t => day.some(e => e.taskId === t.id)) && !st.bonusDates.includes(item.date)) {
        st.bonusDates.push(item.date);
        info.allClear = true;
        if (S.allClearBonus) { st.packs += +S.allClearPacks || 0; info.packs += +S.allClearPacks || 0; }
        st.streak = st.lastAllClear === addDays(item.date, -1) ? st.streak + 1 : (st.lastAllClear === item.date ? st.streak : 1);
        if (!st.lastAllClear || item.date >= st.lastAllClear) st.lastAllClear = item.date;
      }
      return st;
    }, newState());
    await A.store.mutate('pending', doc => { doc.items = (doc.items || []).filter(i => i.id !== item.id); return doc; }, { items: [] });
    if (r.ok) {
      A.store.log('approve', item.player, { taskId: item.taskId, name: item.name, pts, base: aw.base, adj: aw.adj, adjPts: aw.delta, approver, date: item.date, allClear: info.allClear });
      Snd.play(info.allClear ? 'fanfare' : 'ok');
      toast(esc(nameOf(item.player)) + ' +' + pts + 'pt' + (aw.adj > 0 ? '（' + fu('がんばった') + ' ＋' + aw.delta + '）' : aw.adj < 0 ? '（' + fu('てきとう') + ' ' + (aw.delta ? '−' + (-aw.delta) : '±0') + '）' : '') + (info.packs ? ' / パック+' + info.packs : '') + (info.allClear ? ' / ぜんぶクリア！' : ''));
    }
    render();
  }
  async function reject(item, approver, reason) {
    await A.store.mutate('pending', doc => { doc.items = (doc.items || []).filter(i => i.id !== item.id); return doc; }, { items: [] });
    await A.store.mutate('state:' + item.player, st => {
      st = fixState(st);
      st.notices.push({ id: uid(), ts: new Date().toISOString(), text: '「' + item.name + '」は やりなおし' + (reason ? '：' + reason : ''), by: approver });
      return st;
    }, newState());
    A.store.log('reject', item.player, { taskId: item.taskId, name: item.name, approver, reason, date: item.date });
    Snd.play('ng');
    render();
  }

  // ---------------- re-rating (v7): change an approved task's がんばり調整 until the end of the next day ----------------
  const ADJ_LBL = { '-1': 'てきとう', '0': 'OK', '1': 'とくに がんばった' };
  const sgn = n => (n > 0 ? '＋' + n : n < 0 ? '−' + (-n) : '±0');
  async function rerateTask(player, date, taskId, adj, by) {
    let res = null;
    const r = await A.store.mutate('state:' + player, st => {
      st = fixState(st);
      res = E.rerate(st, { player, date, taskId, adj, by, today: today(), ts: new Date().toISOString() }, A.settings);
      if (!res.ok) return false;
      const nm = res.entry.name;
      st.notices.push({ id: uid(), ts: new Date().toISOString(), cls: res.delta > 0 ? 'good' : res.delta < 0 ? 'soft' : '', text: '『' + nm + '』の ひょうか が かわったよ（' + sgn(res.delta) + 'pt）', by });
      return st;
    }, newState());
    if (!r.ok || !res || !res.ok) {
      toast(fu(res && res.reason === 'locked' ? 'へんこう きげん すぎ' : res && res.reason === 'same' ? 'おなじ ひょうか だよ' : 'かえられなかったよ'));
      render(); return res;
    }
    A.store.log('rerate', player, { taskId, name: res.entry.name, date, from: res.from, to: res.to, base: res.base, oldPts: res.oldPts, pts: res.newPts, delta: res.delta, packs: res.packs, by });
    Snd.play(res.delta > 0 ? 'ok' : 'tap');
    toast(esc(nameOf(player)) + '：' + fu(res.entry.name) + ' ' + fu(ADJ_LBL[res.from]) + ' → ' + fu(ADJ_LBL[res.to]) + '<span class="nw">（' + sgn(res.delta) + 'pt）</span>' + (res.packs ? ' / パック+' + res.packs : ''));
    render();
    return res;
  }
  A.rerateTask = rerateTask;
  // button / lock for one approved entry e ({date, player, taskId, ...}); '' when this viewer may not change it
  function rerateCtl(p, e, changer) {
    if (A.settings.adjOn === false || !changer || !isPlayer(p) || !E.canApprove(changer, p)) return '';
    if (!E.rerateOpen(e.date, today())) return ' <span class="rlock">🔒 ' + fu('へんこう きげん すぎ') + '</span>';
    return ' <button class="btn sm rrb" data-rr="' + esc(p + '|' + e.date + '|' + e.taskId) + '" data-by="' + esc(changer) + '">✏️ ' + fu('ひょうか を かえる') + '</button>';
  }
  A.rerateCtl = rerateCtl;
  function bindRerate(root) { $$('[data-rr]', root).forEach(b => b.onclick = () => { const [p, d, t] = b.dataset.rr.split('|'); openRerate(p, d, t, b.dataset.by); }); }
  A.bindRerate = bindRerate;
  function openRerate(player, date, taskId, by) {
    const e = (getState(player).days[date] || []).find(x => x.taskId === taskId);
    if (!e) return;
    if (!E.canRerate(by, player, date, today())) { toast(fu('へんこう きげん すぎ')); return; }
    const S = A.settings, base = E.entryBase(e), cur = +e.adj || 0;
    const pv = d => E.awardPoints(base, false, S, d).pts;
    const b = (d, cls, label) => {
      const np = pv(d), dl = np - e.pts;
      return '<button class="btn ' + cls + (d === cur ? ' cur' : '') + '" data-ra="' + d + '"' + (d === cur ? ' disabled' : '') + '>' + label + '<small>' + np + 'pt' + (d === cur ? '（' + fu('いま') + '）' : '（' + sgn(dl) + '）') + '</small></button>';
    };
    const box = modal('<h3>✏️ ' + fu('ひょうか を かえる') + '</h3><p>' + esc(nameOf(player)) + '：' + fu(e.name) + ' <span class="small dim">' + esc(date) + '</span></p>' +
      '<p class="small dim">' + fu('いまの ひょうか') + '：' + fu(ADJ_LBL[cur]) + '（' + e.pts + 'pt）' + ((e.adjHistory || []).length ? ' / ' + fu('かえた かいすう') + ' ' + e.adjHistory.length : '') + '</p>' +
      '<div class="abtns" id="rrPick">' +
      b(-1, 'adjm', fu('てきとう') + ' <span class="nw">−' + (+S.adjMinus || 0) + '</span>') + b(0, 'green', 'OK') +
      b(1, 'adjp', fu('とくに がんばった') + ' <span class="nw">＋' + (+S.adjPlus || 0) + '</span>') + '</div>' +
      '<p class="small dim">' + fu('あしたの おわり まで かえられるよ') + '</p>' +
      '<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" onclick="A.closeModal()">' + fu('やめる') + '</button></div>');
    $$('[data-ra]', box).forEach(x => x.onclick = () => { $$('[data-ra]', box).forEach(y => { y.disabled = true; }); closeModal(); rerateTask(player, date, taskId, +x.dataset.ra, by); });
  }
  A.openRerate = openRerate;

  // ---------------- card rendering ----------------
  const ATTR_ICON = { magic: '魔', trap: '罠' };
  function cardHTML(id, o) {
    o = o || {};
    const c = E.card(id);
    if (!c) return '';
    const cls = ['card', c.type === 'monster' ? 'mon' : c.type, 'r-' + c.rarity];
    if (c.series === 'win') cls.push('s-win'); else if (c.series === 6) cls.push('s-6');
    if (o.sil) cls.push('sil');
    if (o.cls) cls.push(o.cls);
    const attr = c.type === 'monster' ? c.attr : ATTR_ICON[c.type];
    const name = o.sil ? '？？？' : c.name;
    let mid;
    const rb = '<span class="rb">' + (c.series === 'win' ? '🏆' : c.series === 6 ? '👑' : '') + c.rarity + '</span>';
    if (c.type === 'monster') mid = '<div class="c-row2">' + rb + '<div class="c-lv">' + '★'.repeat(Math.min(12, c.level || 1)) + '</div></div>';
    else mid = '<div class="c-row2">' + rb + '<div class="c-kind">' + fu(c.type === 'magic' ? '【まほうカード】' : '【わなカード】') + '</div></div>';
    const text = o.sil ? '' : (c.type === 'monster' ? (c.fx ? c.text : (c.flavor || (c.attr + 'ぞくせい の モンスター'))) : c.text);
    const fxb = !o.sil && c.fx ? '<span class="fxb">' + fu('こうか') + '</span>' : '';
    const atk = c.type === 'monster' ? (o.atk !== undefined ? o.atk : c.atk) : '';
    return '<div class="' + cls.join(' ') + '" data-id="' + esc(id) + '"' + (o.uid ? ' data-uid="' + o.uid + '"' : '') + (o.style ? ' style="' + o.style + '"' : '') + '>' +
      '<div class="c-in"><div class="c-name"><span class="nm">' + fu(name) + '</span><span class="attr a-' + esc(attr) + '">' + fu(attr) + '</span></div>' + mid +
      '<div class="c-art"><div class="ph">' + (c.type === 'monster' ? '⚔' : c.type === 'magic' ? '✦' : '⛓') + '</div>' +
      (o.sil && !o.showArt ? '' : '<img src="art/' + esc(id) + '.webp" alt="" loading="lazy" onerror="this.remove()">') + '<div class="holo"></div>' + fxb + '</div>' +
      '<div class="c-text">' + fu(text) + '</div>' +
      (c.type === 'monster' ? '<div class="c-stats' + (o.pos ? ' p-' + o.pos : '') + '"><span class="sa' + (atk > c.atk ? ' up' : atk < c.atk ? ' down' : '') + '">ATK ' + atk + '</span><span class="sd">DEF ' + c.def + '</span></div>' : '') +
      '</div>' + (o.count !== undefined ? '<span class="cnt">×' + o.count + '</span>' : '') + (o.isNew ? '<span class="newb">NEW</span>' : '') + '</div>';
  }
  A.cardHTML = cardHTML;
  // rarity: N=gray/silver, R=blue, SR=gold, UR=rainbow
  const RAR = { N: ['ノーマル', 1], R: ['レア', 2], SR: ['スーパーレア', 3], UR: ['ウルトラレア', 4] };
  function rarityLabel(id) {
    const c = E.card(id); if (!c) return '';
    const r = RAR[c.rarity] || [c.rarity, 1];
    const tag = (c.series === 'win' ? '<span class="nw">🏆 ' + fu('しょうり カード') + '</span>' : c.series === 6 ? '<span class="nw">👑 ' + fu('でんせつの 第6弾') + '</span>' : '') +
      (E.isRetired(id) ? '<span class="nw">📦 ' + fu('いまは パックから でない カード') + '</span>' : '');
    return '<div class="rlabel r-' + c.rarity + '"><span class="nw"><b>' + c.rarity + '</b> ' + r[0] + ' <span class="rstar">' + '◆'.repeat(r[1]) + '</span></span>' + tag + '</div>';
  }
  // big ATK/DEF chips (child-readable). atk: current (buffed) atk, pos: 'atk'|'def' to emphasize the active stat
  function statChips(id, atk, pos) {
    const c = E.card(id); if (!c || c.type !== 'monster') return '';
    if (atk === undefined) atk = c.atk;
    return '<div class="schips' + (pos ? ' p-' + pos : '') + '"><span class="sa' + (atk > c.atk ? ' up' : atk < c.atk ? ' down' : '') + '"><small>こうげき</small>' + atk + '</span>' +
      '<span class="sd"><small>しゅび</small>' + c.def + '</span></div>';
  }
  A.rarityLabel = rarityLabel; A.statChips = statChips;
  // v8: the card's effect in big readable text (with furigana) for the detail view
  function fxBox(id) {
    const c = E.card(id); if (!c || !c.text) return '';
    const kind = c.type === 'monster' ? 'こうか モンスター' : c.type === 'magic' ? 'まほう の こうか' : 'わな の こうか';
    return '<div class="fxbox t-' + c.type + '"><div class="fxh">✦ ' + fu(kind) + '</div><div class="fxt">' + fu(c.text) + '</div></div>';
  }
  A.fxBox = fxBox;
  function showCardModal(id, extra) {
    modal('<div class="center"><div style="display:flex;justify-content:center">' + cardHTML(id, { style: '--cw:min(64vw,280px)' }) + '</div>' + rarityLabel(id) + fxBox(id) + (extra !== undefined && extra !== '' ? extra : statChips(id)) +
      '<div style="margin-top:14px"><button class="btn" onclick="A.closeModal()">' + fu('とじる') + '</button></div></div>');
  }
  A.showCardModal = showCardModal;

  // ---------------- top bar ----------------
  function myApprovals() { return A.me ? pendingItems().filter(i => canApprove(A.me, i)) : []; }
  function openTradesForMe() { const t = A.store.get('trades'); return isPlayer(A.me) ? ((t && t.items) || []).filter(x => x.status === 'open' && x.to === A.me && isPlayer(x.from)) : []; }
  function renderBar() {
    const bar = $('#bar');
    if (!bar) return;
    const n = myApprovals().length;
    bar.innerHTML = '<div class="brand"><button class="logo" data-go="home">タスクカードバトル</button>' +
      (A.me ? '<span class="who">' + esc(nameOf(A.me)) + '</span>' : '') + '</div><span class="sp"></span>' +
      (A.me ? '<button class="ibtn" data-go="approve" title="承認">✅' + (n ? '<span class="badge">' + n + '</span>' : '') + '</button>' : '') +
      '<button class="ibtn" id="sndBtn" title="サウンド">' + (Snd.on ? '🎵' : '🔇') + '</button>' +
      (A.me ? '<button class="ibtn" data-go="parent" title="おやメニュー">⚙</button><button class="ibtn" data-act="switch" title="きりかえ">👤</button>' : '');
    $('#testBanner').classList.toggle('hidden', !A.test);
    if (A.test) $('#testBanner').textContent = 'テストモード（本番データとは別）' + (A.dayOffset ? ' / ' + today() : '');
  }

  // ---------------- routing ----------------
  const V = {};
  A.V = V;
  function go(view, params) {
    if (A.leaveGuard && !A.leaveGuard(view)) return;
    A.leaveGuard = null;
    A.view = view; A.params = params || {}; A.lock = false;
    window.scrollTo(0, 0);
    render();
  }
  A.go = go;
  let rTimer = null;
  function render() {
    renderBar();
    if (A.lock) return;
    const fn = V[A.view] || V.home;
    try { fn(A.params); } catch (e) { console.error(e); $('#app').innerHTML = '<div class="panel">エラー: ' + esc(e.message) + '</div>'; }
  }
  A.render = render;
  function renderSoon() { clearTimeout(rTimer); rTimer = setTimeout(render, 120); }
  const app = () => $('#app');

  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    if (g) { Snd.play('tap'); go(g.dataset.go, g.dataset.p ? JSON.parse(g.dataset.p) : {}); return; }
    const a = e.target.closest('[data-act]');
    if (a && a.dataset.act === 'switch') { Snd.play('tap'); logout(); }
    if (e.target.closest('#sndBtn')) { const on = Snd.toggle(); Snd.unlock(); if (on) Snd.bgm(true); renderBar(); }
  });
  document.addEventListener('pointerdown', () => Snd.unlock(), { once: true });

  // ---------------- setup ----------------
  V.setup = function () {
    app().innerHTML = '<div class="panel goldline"><h2 class="gold">はじめの せってい</h2>' +
      '<p class="dim small">この端末で一度だけ行います（他の端末ではログインだけ）。パスワードはハッシュ化して保存します。</p>' +
      '<div class="field"><label>こどもの名前</label><input class="inp" id="nSon" value="' + DEFAULT_NAMES.son + '"></div>' +
      '<div class="field"><label>こどもの4桁PIN</label><input class="inp" id="pSon" inputmode="numeric" maxlength="4" pattern="[0-9]*" placeholder="1234"></div>' +
      '<div class="field"><label>父の名前</label><input class="inp" id="nDad" value="' + DEFAULT_NAMES.dad + '"></div>' +
      '<div class="field"><label>父のパスワード（4文字以上）</label><input class="inp" id="pDad" type="password"></div>' +
      '<div class="field"><label>母の名前</label><input class="inp" id="nMom" value="' + DEFAULT_NAMES.mom + '"></div>' +
      '<div class="field"><label>母のパスワード（4文字以上）</label><input class="inp" id="pMom" type="password"></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn gold big" id="doSetup">はじめる</button></div>' +
      '<p class="dim small">' + (A.store.mode === 'local' ? 'ローカルモード（Supabase未設定）：データはこの端末のブラウザだけに保存されます。' : 'オンラインモード：Supabase に保存します。') + '</p></div>';
    $('#doSetup').onclick = async () => {
      const pS = $('#pSon').value.trim(), pD = $('#pDad').value, pM = $('#pMom').value;
      if (!/^\d{4}$/.test(pS)) return toast('PINは数字4桁');
      if (pD.length < 4 || pM.length < 4) return toast('パスワードは4文字以上');
      const prof = { setup: true,
        son: Object.assign({ name: $('#nSon').value.trim() || DEFAULT_NAMES.son, pin: true }, await makeCred(pS)),
        dad: Object.assign({ name: $('#nDad').value.trim() || DEFAULT_NAMES.dad }, await makeCred(pD)),
        mom: Object.assign({ name: $('#nMom').value.trim() || DEFAULT_NAMES.mom }, await makeCred(pM)) };
      await A.store.put('profiles', prof);
      if (!A.store.get('settings')) await A.store.put('settings', E.defaultSettings());
      for (const p of players()) {
        if (!A.store.get('tasks:' + p)) await A.store.put('tasks:' + p, defaultTasks(p));
        if (!A.store.get('state:' + p)) await A.store.put('state:' + p, newState());
      }
      if (!A.store.get('pending')) await A.store.put('pending', { items: [] });
      A.settings = E.mergeSettings(A.store.get('settings'));
      go('who');
    };
  };

  // ---------------- who / login ----------------
  const meKey = () => A.store.prefix + 'me';
  function logout() { localStorage.removeItem(meKey()); sessionStorage.removeItem(meKey()); A.me = null; A.parentAs = null; A.lobbyClose && A.lobbyClose(); go('who'); }
  V.who = function () {
    app().innerHTML = '<div class="panel goldline center"><h2 class="gold">' + fu('この たんまつは だれ？') + '</h2><div class="tiles" style="margin-top:14px">' +
      ROLES.map(r => '<button class="tile" data-who="' + r + '"><span class="ico">' + ICON[r] + '</span>' + esc(nameOf(r)) +
        '<span class="small dim rolelbl">' + (isPlayer(r) ? 'プレイヤー' : fu('しょうにん')) + '</span></button>').join('') + '</div></div>';
    $$('[data-who]').forEach(b => b.onclick = () => askPassword(b.dataset.who, () => { const mv = JSON.stringify({ who: b.dataset.who, ts: Date.now() }); localStorage.setItem(meKey(), mv); sessionStorage.setItem(meKey(), mv); A.me = b.dataset.who; afterLogin(); go('home'); }));
  };
  function askPassword(who, ok, title) {
    const prof = A.store.get('profiles') || {};
    const isPin = who === 'son' || (prof[who] && prof[who].pin);
    if (isPin) {
      let v = '';
      const box = modal('<div class="center"><h3>' + esc(title || nameOf(who)) + '</h3><div class="pindots">' + '<i></i>'.repeat(4) + '</div><div class="pinpad">' +
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '←'].map(k => '<button data-k="' + k + '">' + k + '</button>').join('') + '</div><button class="btn" onclick="A.closeModal()">' + fu('やめる') + '</button></div>');
      const dots = () => $$('.pindots i', box).forEach((d, i) => d.classList.toggle('on', i < v.length));
      $$('[data-k]', box).forEach(b => b.onclick = async () => {
        Snd.play('tap');
        const k = b.dataset.k;
        if (k === 'C') v = ''; else if (k === '←') v = v.slice(0, -1); else if (v.length < 4) v += k;
        dots();
        if (v.length === 4) {
          if (await checkPw(who, v)) { closeModal(); ok(); }
          else { Snd.play('ng'); v = ''; dots(); toast(fu('ちがうよ')); }
        }
      });
    } else {
      const box = modal('<h3>' + esc(title || nameOf(who)) + ' のパスワード</h3><input class="inp" type="password" id="pwIn" autocomplete="current-password"><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="A.closeModal()">やめる</button><button class="btn gold" id="pwOk">OK</button></div>');
      const go2 = async () => { if (await checkPw(who, $('#pwIn', box).value)) { closeModal(); ok(); } else { Snd.play('ng'); toast('パスワードがちがいます'); } };
      $('#pwOk', box).onclick = go2;
      $('#pwIn', box).onkeydown = e => { if (e.key === 'Enter') go2(); };
      setTimeout(() => $('#pwIn', box).focus(), 50);
    }
  }
  A.askPassword = askPassword;
  function afterLogin() { if (A.lobbyStart) A.lobbyStart(); }

  // ---------------- home ----------------
  V.home = function () {
    if (!A.me) return go('who');
    if (!isPlayer(A.me)) return V.momHome();
    const p = A.me, st = getState(p), S = A.settings;
    const date = today();
    const ts = tasksOn(p, date);
    const specials = ts.filter(t => t.special), normals = ts.filter(t => !t.special);
    const appr = myApprovals();
    const trades = openTradesForMe();
    const streak = curStreak(st);
    const taskRow = t => {
      const s = statusOf(p, t, date);
      return '<div class="task ' + (t.special ? 'special ' : '') + (s === 'ok' ? 'done' : '') + '"><div class="nm">' + (t.special ? '🌟 ' : '') + fu(t.name) +
        (t.deadline ? ' <span class="small dim">〜' + esc(t.deadline) + '</span>' : '') + '</div><span class="pt">' + t.pts + 'pt</span>' +
        (s === 'ok' ? '<span class="status ok">✔ OK</span>' : s === 'wait' ? '<span class="status wait">' + fu('まってるよ') + '</span>' :
          '<button class="btn gold" data-done="' + esc(t.id) + '">' + fu('できた！') + '</button>') + '</div>';
    };
    app().innerHTML =
      (st.notices.length ? st.notices.map(n => '<div class="notice row' + (n.cls ? ' ' + n.cls : '') + '"><span class="grow">' + fu(n.text) + '</span><button class="btn sm" data-dn="' + n.id + '">OK</button></div>').join('') : '') +
      (appr.length ? '<button class="panel goldline row" data-go="approve" style="width:100%;text-align:left"><span style="font-size:28px">✅</span><span class="grow" style="font-size:18px;font-weight:900">' + fu('しょうにん まち') + ' ' + appr.length + '</span><span class="btn sm gold">' + fu('みる') + '</span></button>' : '') +
      (trades.length ? '<button class="panel goldline row" data-go="trade" style="width:100%;text-align:left"><span style="font-size:28px">🔄</span><span class="grow" style="font-size:18px;font-weight:900">' + fu('こうかんの もうしこみ が きてるよ') + '</span></button>' : '') +
      '<div class="panel goldline"><div class="stats">' +
      '<div class="stat"><div class="k">' + fu('るいけい ポイント') + '</div><div class="v gold">' + st.cumulative + '</div></div>' +
      '<div class="stat"><div class="k">' + fu('パックゲージ') + ' ' + st.gauge + '/' + S.gaugeMax + '</div><div class="gauge"><i style="width:' + Math.min(100, st.gauge / S.gaugeMax * 100) + '%"></i></div></div>' +
      '<div class="stat"><div class="k">' + fu('みかいふう パック') + '</div><div class="v">' + st.packs + '</div></div>' +
      '<div class="stat"><div class="k">' + fu('れんぞく ぜんぶクリア') + '</div><div class="v">' + (streak ? '🔥' : '') + streak + '<span class="small"> ' + fu('にち') + '</span></div></div>' +
      '</div></div>' +
      (specials.length ? '<h2 class="gold">🌟 ' + fu('スペシャルミッション') + '</h2>' + specials.map(taskRow).join('') : '') +
      '<h2>' + fu('きょうの タスク') + '</h2>' + (normals.length ? normals.map(taskRow).join('') : '<p class="dim">' + fu('きょうの タスクは ないよ') + '</p>') +
      '<div class="tiles" style="margin-top:16px">' +
      tile('pack', '🎴', 'パック', st.packs) + tile('collection', '📖', 'ずかん') + tile('deck', '🃏', 'デッキ') +
      tile('cpu', '⚔️', 'CPUと デュエル') + tile('online', '📡', 'つうしん たいせん') + tile('trade', '🔄', 'こうかん', trades.length) + tile('records', '📅', 'きろく') +
      (p === 'mom' ? tile('parent', '⚙', 'おやメニュー') : '') +
      '</div>' + (p === 'mom' ? familyPanel() : '');
    $$('[data-done]').forEach(b => b.onclick = () => { const t = ts.find(x => x.id === b.dataset.done); if (t) { b.disabled = true; pressDone(p, t); } });
    $$('[data-dn]').forEach(b => b.onclick = () => A.store.mutate('state:' + p, s => { s = fixState(s); s.notices = s.notices.filter(n => n.id !== b.dataset.dn); return s; }, newState()).then(render));
  };
  function tile(go, ico, label, badge) {
    return '<button class="tile" data-go="' + go + '"><span class="ico">' + ico + '</span><span>' + fu(label) + '</span>' + (badge ? '<span class="badge">' + badge + '</span>' : '') + '</button>';
  }
  function familyPanel() {
    return '<div class="panel parent">' + players().map(p => { const s = getState(p); return '<div class="row"><b class="grow">' + esc(nameOf(p)) + '</b><span>累計 ' + s.cumulative + 'pt</span><span>残高 ' + (s.cumulative - s.used) + 'pt</span><span>パック ' + s.packs + '</span></div>'; }).join('<hr style="border-color:#2c3548">') + '</div>';
  }
  V.momHome = function () {
    const appr = myApprovals();
    app().innerHTML = '<div class="panel goldline"><h2>' + esc(nameOf('mom')) + '</h2><p class="dim">承認と設定のメニュー</p></div>' +
      '<div class="tiles">' + tile('approve', '✅', 'しょうにん', appr.length) + tile('records', '📅', 'きろく') + tile('parent', '⚙', 'おやメニュー') + '</div>' +
      familyPanel();
  };

  // ---------------- approvals ----------------
  V.approve = function () {
    const items = myApprovals();
    const S = A.settings;
    const all = pendingItems();
    app().innerHTML = '<h2>✅ ' + fu('しょうにん') + '</h2>' +
      (items.length ? items.map(i => {
        const pv = d => E.awardPoints(i.pts, i.late, S, d).pts + 'pt';
        const btns = S.adjOn === false
          ? '<button class="btn green" data-ap="' + i.id + '" data-adj="0">OK<small>' + pv(0) + '</small></button>'
          : '<button class="btn adjm" data-ap="' + i.id + '" data-adj="-1">' + fu('てきとう') + ' <span class="nw">−' + (+S.adjMinus || 0) + '</span><small>' + pv(-1) + '</small></button>' +
            '<button class="btn green" data-ap="' + i.id + '" data-adj="0">OK<small>' + pv(0) + '</small></button>' +
            '<button class="btn adjp" data-ap="' + i.id + '" data-adj="1">' + fu('とくに がんばった') + ' <span class="nw">＋' + (+S.adjPlus || 0) + '</span><small>' + pv(1) + '</small></button>';
        return '<div class="task appr' + (i.special ? ' special' : '') + '"><div class="atop"><div class="nm">' + esc(nameOf(i.player)) + '：' + fu(i.name) +
          '<div class="small dim">' + esc(i.date) + (i.late ? ' ⏰' + fu('しめきり すぎ') : '') + '</div></div><span class="pt">' + i.pts + 'pt</span></div>' +
          '<div class="abtns' + (S.adjOn === false ? ' one' : '') + '">' + btns + '</div>' +
          '<div class="arow"><button class="btn red sm" data-ng="' + i.id + '">' + fu('やりなおし') + '</button></div></div>';
      }).join('')
        : '<p class="dim">' + fu('しょうにん まちは ないよ') + '</p>') +
      (all.length > items.length ? '<p class="small dim">' + fu('じぶんの タスクは ほかの ひとが しょうにん するよ') + '（' + (all.length - items.length) + '）</p>' : '') +
      recentApprovedHTML() +
      '<button class="btn" data-go="home">' + fu('もどる') + '</button>';
    bindRerate(app());
    $$('[data-ap]').forEach(b => b.onclick = () => {
      $$('[data-ap="' + b.dataset.ap + '"]').forEach(x => { x.disabled = true; });
      const it = items.find(i => i.id === b.dataset.ap); approve(it, A.me, +b.dataset.adj || 0);
    });
    $$('[data-ng]').forEach(b => b.onclick = () => {
      const it = items.find(i => i.id === b.dataset.ng);
      const box = modal('<h3>' + fu('やりなおし') + '：' + fu(it.name) + '</h3><input class="inp" id="rsn" placeholder="りゆう（なくてもOK）"><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="A.closeModal()">' + fu('やめる') + '</button><button class="btn red" id="rsOk">' + fu('やりなおし') + '</button></div>');
      $('#rsOk', box).onclick = () => { const r = $('#rsn', box).value; closeModal(); reject(it, A.me, r); };
    });
  };

  // approved entries (today + yesterday) of players this person may rate: the place to change a rating
  function recentApprovedHTML() {
    if (!A.me || A.settings.adjOn === false) return '';
    const t = today(), y = addDays(t, -1), rows = [];
    players().filter(p => E.canApprove(A.me, p)).forEach(p => {
      const st = getState(p);
      [t, y].forEach(d => (st.days[d] || []).forEach(e => rows.push(Object.assign({ date: d, player: p }, e))));
    });
    if (!rows.length) return '';
    rows.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
    return '<div class="panel" id="rrHist"><h3>' + fu('しょうにん した もの') + '<span class="small dim">（' + fu('きのう・きょう') + '）</span></h3><table class="tbl hist rr">' +
      rows.map(e => '<tr><td class="small dim">' + esc(e.date.slice(5)) + '</td><td>' + esc(nameOf(e.player)) + '：' + fu(e.name) + adjBadge(e) + (e.rerated ? ' <span class="small dim">✏️</span>' : '') +
        '<div>' + rerateCtl(e.player, e, A.me) + '</div></td><td>' + e.pts + 'pt</td></tr>').join('') + '</table></div>';
  }

  // ---------------- packs ----------------
  V.pack = function () {
    const p = A.me;
    if (!isPlayer(p)) return go('home');
    const st = getState(p), S = A.settings;
    const openedToday = st.openedToday.date === today() ? st.openedToday.count : 0;
    const left = A.test ? 99 : Math.max(0, S.openPerDay - openedToday);
    const un = E.unlockedSeries(S, st.cumulative);
    const streak = curStreak(st), mult = E.streakMult(S, streak);
    app().innerHTML = '<h2>🎴 ' + fu('パック') + '</h2><div class="panel row"><span class="grow">' + fu('みかいふう') + ' <b class="gold" style="font-size:24px">' + st.packs + '</b></span><span>' + fu('きょう あと') + ' <b>' + (A.test ? '∞' : left) + '</b> ' + fu('こ あけられる') + '</span>' +
      (mult > 1 ? '<span class="gold">🔥 ' + fu('レアりつ') + ' ×' + mult + '</span>' : '') + '</div>' +
      '<div class="packpick">' + E.SERIES.map(s => {
        const ok = un.includes(s);
        return '<div class="col center"><div class="pack ' + (ok ? '' : 'locked') + '" data-s="' + s + '"><div class="plabel">' + fu('第' + s + '弾') + '</div></div>' +
          (ok ? '' : '<div class="small dim">' + fu('るいけい') + ' ' + S.unlock[s] + 'pt ' + fu('で かいきん') + '</div>') + '</div>';
      }).join('') + '</div>' +
      '<div style="margin-top:16px"><button class="btn" data-go="home">' + fu('もどる') + '</button></div>';
    $$('.pack[data-s]').forEach(el => el.onclick = () => {
      if (st.packs < 1) { Snd.play('ng'); return toast(fu('パックが ないよ。タスクを クリアして ゲージを ためよう！')); }
      if (left < 1) { Snd.play('ng'); return toast(fu('きょうは もう あけられないよ。あした また あけよう！')); }
      openPack(+el.dataset.s);
    });
  };
  async function openPack(series) {
    const p = A.me, S = A.settings;
    let drawn = null, isNew = [];
    const r = await A.store.mutate('state:' + p, st => {
      st = fixState(st);
      if (st.packs < 1) return false;
      const d = today();
      if (st.openedToday.date !== d) st.openedToday = { date: d, count: 0 };
      if (!A.test && st.openedToday.count >= S.openPerDay) return false;
      if (!E.unlockedSeries(S, st.cumulative).includes(series)) return false;
      drawn = E.drawPack(S, series, Math.random, curStreak(st));
      isNew = drawn.map(() => false);
      drawn.forEach((id, i) => { if (!st.cards[id]) isNew[i] = true; st.cards[id] = (st.cards[id] || 0) + 1; });
      st.packs--; st.openedToday.count++;
      return st;
    }, newState());
    if (!r.ok || !drawn) { toast(fu('あけられなかったよ')); return render(); }
    A.store.log('pack_open', p, { series, cards: drawn });
    packAnimation(series, drawn, isNew);
  }
  // stronger reveal for higher rarity: R = blue ring, SR = gold burst + label, UR = rainbow burst + shake + label
  function revealFx(el, r, top) {
    el.classList.add('rv-' + r);
    if (r === 'N') return;
    const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const d = document.createElement('div'); d.className = 'burst b-' + r + (top ? ' top' : ''); d.style.left = x + 'px'; d.style.top = y + 'px';
    document.body.appendChild(d); setTimeout(() => d.remove(), r === 'UR' ? 1600 : 1100);
    if (r === 'SR' || r === 'UR') {
      const t = document.createElement('div'); t.className = 'rpop b-' + r + (top ? ' top' : ''); t.textContent = r === 'UR' ? 'ウルトラレア！！' : 'スーパーレア！';
      t.style.left = x + 'px'; t.style.top = Math.max(30, b.top) + 'px';
      document.body.appendChild(t); setTimeout(() => t.remove(), 1500);
    }
    if (r === 'UR') { const st = $('.packstage'); if (st) { st.classList.remove('quake'); void st.offsetWidth; st.classList.add('quake'); } }
  }
  A.revealFx = revealFx;

  function packAnimation(series, drawn, isNew) {
    A.lock = true;
    app().innerHTML = '<div class="packstage"><div class="dim">' + fu('タップして パックを やぶろう！') + '</div><div class="pack shake" id="thePack"><div class="ptop"></div><div class="plabel">' + fu('第' + series + '弾') + '</div></div></div>';
    const pk = $('#thePack');
    let torn = false;
    pk.onclick = async () => {
      if (torn) return; torn = true;
      Snd.play('tear'); pk.classList.remove('shake'); pk.classList.add('tear');
      await sleep(550); pk.classList.add('gone'); await sleep(450);
      const ranks = drawn.map(id => E.card(id).rarity);
      app().innerHTML = '<div class="packstage"><div class="reveal" id="rv">' + drawn.map((id, i) =>
        '<div class="flip glow' + ranks[i] + '" data-i="' + i + '"><div class="cardback"></div>' + cardHTML(id, { isNew: isNew[i] }) + '</div>').join('') +
        '</div><div class="row"><button class="btn" id="allBtn">' + fu('ぜんぶ めくる') + '</button></div><div class="row hidden" id="afterBtns">' +
        '<button class="btn gold" id="againBtn">' + fu('つぎの パック') + '</button><button class="btn" id="backBtn">' + fu('もどる') + '</button></div></div>';
      let opened = 0;
      const flip = el => {
        if (el.classList.contains('open')) return;
        el.classList.add('open'); opened++;
        const r = ranks[+el.dataset.i];
        if (r === 'UR') { Snd.play('ur'); const f = document.createElement('div'); f.className = 'flash ur'; document.body.appendChild(f); setTimeout(() => f.remove(), 1100); }
        else if (r === 'SR') Snd.play('rare'); else Snd.play('flip');
        revealFx(el, r);
        if (opened === drawn.length) { $('#afterBtns').classList.remove('hidden'); $('#allBtn').classList.add('hidden'); }
      };
      $$('.flip').forEach(el => el.onclick = () => { if (el.classList.contains('open')) showCardModal(drawn[+el.dataset.i]); else flip(el); });
      $('#allBtn').onclick = async () => { for (const el of $$('.flip')) { flip(el); await sleep(260); } };
      $('#againBtn').onclick = () => { A.lock = false; go('pack'); };
      $('#backBtn').onclick = () => { A.lock = false; go('home'); };
    };
  }

  // ---------------- collection ----------------
  const SER_LABEL = s => (s === 0 ? 'しょきデッキ' : s === 'win' ? 'しょうり' : '第' + s + '弾');
  const ALL_SERIES = [0, 1, 2, 3, 4, 5, 6, 'win'];
  function ownedCards(p) { if (A.test && A.testAllCards) { const o = {}; E.allCards().forEach(c => { o[c.id] = 3; }); return o; } return getState(p).cards; }
  A.ownedCards = ownedCards;
  V.collection = function (prm) {
    const p = isPlayer(A.me) ? A.me : 'son';
    const owned = ownedCards(p);
    const ser = prm.s !== undefined ? prm.s : 1;
    const series = ALL_SERIES.filter(s => E.allCards().some(c => c.series === s));
    // v9: retired cards (pool:false) show only when owned; completion = obtainable cards + owned retired ones
    const list = E.collectionCount(owned, ser).list;
    const all = E.collectionCount(owned);
    app().innerHTML = '<h2>📖 ' + fu('ずかん') + ' <span class="small dim">' + all.have + ' / ' + all.total + '</span></h2>' +
      '<div class="tabs">' + series.map(s => { const k = E.collectionCount(owned, s); return '<button class="' + (s === ser ? 'on' : '') + '" data-s="' + s + '">' + fu(SER_LABEL(s)) + ' ' + k.have + '/' + k.total + '</button>'; }).join('') + '</div>' +
      '<div class="cardgrid">' + list.map(c => cardHTML(c.id, owned[c.id] ? { count: owned[c.id] } : { sil: true })).join('') + '</div>' +
      '<div style="margin-top:16px"><button class="btn" data-go="home">' + fu('もどる') + '</button></div>';
    $$('.tabs [data-s]').forEach(b => b.onclick = () => go('collection', { s: b.dataset.s === 'win' ? 'win' : +b.dataset.s }));
    $$('.cardgrid .card').forEach(el => el.onclick = () => { if (!el.classList.contains('sil')) showCardModal(el.dataset.id); else toast(fu('まだ もっていない カード')); });
  };

  // ---------------- deck editor ----------------
  V.deck = function () {
    const p = A.me;
    if (!isPlayer(p)) return go('home');
    const S = A.settings;
    const ed = A.deckEdit && A.deckEdit.p === p ? A.deckEdit : (A.deckEdit = { p, deck: getState(p).deck.slice(), f: { type: 'all', s: 'all', r: 'all', sort: 'atk' } });
    const owned = ownedCards(p);
    const inDeck = {}; ed.deck.forEach(id => { inDeck[id] = (inDeck[id] || 0) + 1; });
    const byName = {}; ed.deck.forEach(id => { const n = E.card(id).name; byName[n] = (byName[n] || 0) + 1; });
    const f = ed.f;
    let list = E.allCards().filter(c => owned[c.id] > 0 && (f.type === 'all' || c.type === f.type) && (f.s === 'all' || String(c.series) === f.s) && (f.r === 'all' || c.rarity === f.r));
    const rv = { N: 0, R: 1, SR: 2, UR: 3 };
    list.sort((a, b) => f.sort === 'atk' ? ((b.atk || 0) - (a.atk || 0)) : f.sort === 'rar' ? (rv[b.rarity] - rv[a.rarity]) : a.id.localeCompare(b.id));
    const errs = E.validateDeck(ed.deck, owned, S, A.test && A.testAllCards);
    const ok = !errs.length;
    const chip = (k, v, l) => '<button class="' + (f[k] === v ? 'on' : '') + '" data-f="' + k + '" data-v="' + v + '">' + fu(l) + '</button>';
    const deckSorted = ed.deck.slice().sort((a, b) => (E.card(b).atk || 0) - (E.card(a).atk || 0));
    A.lock = false;
    app().innerHTML = '<h2>🃏 ' + fu('デッキ へんしゅう') + '</h2>' +
      '<div class="deckbar"><div class="row"><b style="font-size:20px" class="' + (ok ? 'gold' : '') + '">' + ed.deck.length + ' ' + fu('まい') + '</b><span class="small dim">（' + S.deckMin + '〜' + S.deckMax + fu('まい') + '、' + fu('おなじ カードは') + ' ' + S.maxCopies + fu('まいまで') + '）</span><span class="grow"></span>' +
      '<button class="btn gold" id="saveDeck" ' + (ok ? '' : 'disabled') + '>' + fu('ほぞん') + '</button></div>' +
      '<div class="decklist">' + deckSorted.map((id, i) => cardHTML(id, { uid: 'd' + i })).join('') + '</div><div class="small dim">' + fu('タップで デッキから はずす') + '</div></div>' +
      '<div class="panel"><div class="chips">' + chip('type', 'all', 'ぜんぶ') + chip('type', 'monster', 'モンスター') + chip('type', 'magic', 'まほう') + chip('type', 'trap', 'わな') + '</div>' +
      '<div class="chips" style="margin-top:6px">' + chip('s', 'all', 'ぜんぶの だん') + ALL_SERIES.map(s => chip('s', String(s), SER_LABEL(s))).join('') + '</div>' +
      '<div class="chips" style="margin-top:6px">' + ['all', 'N', 'R', 'SR', 'UR'].map(r => chip('r', r, r === 'all' ? 'ぜんぶの レア' : r)).join('') + chip('sort', 'atk', 'こうげきりょく じゅん') + chip('sort', 'rar', 'レア じゅん') + chip('sort', 'id', 'ばんごう じゅん') + '</div></div>' +
      '<div class="cardgrid">' + list.map(c => cardHTML(c.id, { count: (owned[c.id] - (inDeck[c.id] || 0)) + '/' + owned[c.id], cls: (owned[c.id] - (inDeck[c.id] || 0)) > 0 && (byName[c.name] || 0) < S.maxCopies ? '' : 'sil' })).join('') + '</div>' +
      '<div class="row" style="margin-top:16px"><button class="btn" id="deckBack">' + fu('もどる') + '</button><button class="btn sm" id="deckReset">' + fu('ほぞんした デッキに もどす') + '</button></div>';
    $$('.deckbar .card').forEach(el => el.onclick = () => { const i = ed.deck.indexOf(el.dataset.id); if (i >= 0) ed.deck.splice(i, 1); Snd.play('tap'); V.deck(); });
    $$('.cardgrid .card').forEach(el => el.onclick = () => {
      const id = el.dataset.id, c = E.card(id);
      if ((inDeck[id] || 0) >= owned[id]) return toast(fu('もう ぜんぶ デッキに はいってるよ'));
      if ((byName[c.name] || 0) >= S.maxCopies) return toast(fu('おなじ カードは') + S.maxCopies + fu('まいまで'));
      if (ed.deck.length >= S.deckMax) return toast(fu('デッキが いっぱい'));
      ed.deck.push(id); Snd.play('tap'); V.deck();
    });
    $$('[data-f]').forEach(b => b.onclick = () => { f[b.dataset.f] = b.dataset.v; V.deck(); });
    $('#saveDeck').onclick = async () => {
      const r = await A.store.mutate('state:' + p, st => { st = fixState(st); st.deck = ed.deck.slice(); return st; }, newState());
      if (r.ok) { Snd.play('ok'); toast(fu('デッキを ほぞんしたよ')); }
    };
    $('#deckBack').onclick = () => { A.deckEdit = null; go('home'); };
    $('#deckReset').onclick = () => { A.deckEdit = null; V.deck(); };
  };

  // ---------------- records ----------------
  function allEntries(p) {
    const st = getState(p), out = [];
    Object.keys(st.days).sort().forEach(d => st.days[d].forEach(e => out.push(Object.assign({ date: d, player: p }, e))));
    return out;
  }
  A.allEntries = allEntries;
  function adjBadge(e) {
    if (!e.adj) return '';
    const d = e.adjPts !== undefined ? e.adjPts : e.pts - (e.base || 0);
    return e.adj > 0 ? ' <span class="adjb good">＋' + d + ' ' + fu('がんばった') + '</span>'
      : ' <span class="adjb soft">' + (d ? '−' + (-d) : '±0') + ' ' + fu('てきとう') + '</span>';
  }
  A.adjBadge = adjBadge;
  function csvFor(players, from, to) {
    const rows = [['date', 'player', 'task', 'points', 'base_points', 'adjustment', 'adj_points', 'approver', 'special', 'late', 'approved_at', 'rerated']];
    players.forEach(p => allEntries(p).forEach(e => {
      if ((from && e.date < from) || (to && e.date > to)) return;
      const base = e.base !== undefined ? e.base : e.pts, adj = e.adj || 0;
      rows.push([e.date, nameOf(p), e.name.replace(/\{([^|}]+)\|[^}]+\}/g, '$1'), e.pts, base, adj > 0 ? '+1' : adj < 0 ? '-1' : '0', e.pts - base, nameOf(e.approver), e.special ? 1 : 0, e.late ? 1 : 0, e.ts, (e.adjHistory || []).length || e.rerated ? 1 : 0]);
    }));
    return '\ufeff' + rows.map(r => r.map(v => { v = String(v === undefined ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n');
  }
  A.csvFor = csvFor;
  V.records = function (prm) {
    const p = prm.p || (isPlayer(A.me) ? A.me : 'son');
    const st = getState(p);
    const month = prm.m || today().slice(0, 7);
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
    let cal = ['にち', 'げつ', 'か', 'すい', 'もく', 'きん', 'ど'].map(w => '<div class="h">' + w + '</div>').join('');
    for (let i = 0; i < first.getDay(); i++) cal += '<div class="h"></div>';
    for (let d = 1; d <= days; d++) {
      const ds = month + '-' + pad(d), list = st.days[ds] || [];
      const pts = list.reduce((a, e) => a + e.pts, 0);
      cal += '<div class="' + (list.length ? 'has ' : '') + (st.bonusDates.includes(ds) ? 'clear ' : '') + (ds === today() ? 'today' : '') + '" data-d="' + ds + '">' + d + (pts ? '<div class="p">' + pts + '</div>' : '') + '</div>';
    }
    const ent = allEntries(p);
    const byTask = {}, byAppr = {};
    ent.forEach(e => { const k = e.name; byTask[k] = (byTask[k] || 0) + 1; byAppr[e.approver] = (byAppr[e.approver] || 0) + 1; });
    const prevM = ymd(new Date(y, m - 2, 1)).slice(0, 7), nextM = ymd(new Date(y, m, 1)).slice(0, 7);
    app().innerHTML = '<h2>📅 ' + fu('きろく') + '</h2><div class="tabs">' + players().map(q => '<button class="' + (q === p ? 'on' : '') + '" data-p="' + q + '">' + esc(nameOf(q)) + '</button>').join('') + '</div>' +
      '<div class="panel stats"><div class="stat"><div class="k">' + fu('るいけい') + '</div><div class="v gold">' + st.cumulative + '</div></div>' +
      '<div class="stat"><div class="k">' + fu('つかった') + '</div><div class="v">' + st.used + '</div></div>' +
      '<div class="stat"><div class="k">' + fu('のこり') + '</div><div class="v">' + (st.cumulative - st.used) + '</div></div>' +
      '<div class="stat"><div class="k">' + fu('れんぞく') + '</div><div class="v">' + curStreak(st) + '</div></div>' +
      '<div class="stat"><div class="k">CPU ' + fu('かち/まけ') + '</div><div class="v">' + st.cpuWins + '/' + st.cpuLosses + '</div></div>' +
      '<div class="stat"><div class="k">' + fu('つうしん かち/まけ') + '</div><div class="v">' + st.online.w + '/' + st.online.l + '</div></div></div>' +
      '<div class="panel"><div class="row"><button class="btn sm" data-m="' + prevM + '">◀</button><b class="grow center" style="font-size:20px">' + y + ' / ' + m + '</b><button class="btn sm" data-m="' + nextM + '">▶</button></div><div class="cal" style="margin-top:8px">' + cal + '</div><div class="small dim" style="margin-top:6px">' + fu('みどりの わく ＝ ぜんぶクリア') + '</div></div>' +
      '<div class="panel"><h3>' + fu('るいけい ポイントの グラフ') + '</h3><canvas class="chart" id="chart"></canvas></div>' +
      '<div class="panel"><h3>' + fu('タスクべつ の かいすう') + '</h3><table class="tbl">' + Object.keys(byTask).sort((a, b) => byTask[b] - byTask[a]).map(k => '<tr><td>' + fu(k) + '</td><td>' + byTask[k] + '</td></tr>').join('') + '</table>' +
      '<h3>' + fu('しょうにん した ひと') + '</h3><table class="tbl">' + Object.keys(byAppr).map(k => '<tr><td>' + esc(nameOf(k)) + '</td><td>' + byAppr[k] + '</td></tr>').join('') + '</table></div>' +
      ((st.rewardLog || []).length ? '<div class="panel" id="rwLog"><h3>🎁 ' + fu('ごほうびカード の きろく') + '</h3><table class="tbl hist">' + st.rewardLog.slice(-10).reverse().map(r => '<tr><td class="small dim">' + esc((r.ts || '').slice(5, 10)) + '</td><td><span class="rtag r-' + esc(r.rarity || 'N') + '">' + esc(r.rarity || '-') + '</span> ' + (r.card && E.card(r.card) ? fu(E.card(r.card).name) : '') + '</td><td class="small">☆' + (Math.round((r.avg || 0) * 10) / 10) + '</td></tr>').join('') + '</table></div>' : '') +
      '<div class="panel"><h3>' + fu('さいきんの きろく') + '</h3>' + (ent.length ? '<table class="tbl hist">' + ent.slice(-12).reverse().map(e => '<tr><td class="small dim">' + esc(e.date.slice(5)) + '</td><td>' + fu(e.name) + adjBadge(e) + (e.rerated ? ' <span class="small dim">✏️</span>' : '') + '<div>' + rerateCtl(p, e, A.me) + '</div></td><td>' + e.pts + 'pt</td></tr>').join('') + '</table>' : '<p class="dim">' + fu('なし') + '</p>') + '</div>' +
      '<div class="panel"><h3>CSV</h3><div class="row"><input class="inp" type="date" id="cf" style="max-width:180px"><span>〜</span><input class="inp" type="date" id="ct" style="max-width:180px"><button class="btn" id="csvBtn">CSV</button></div></div>' +
      '<button class="btn" data-go="home">' + fu('もどる') + '</button>';
    $$('[data-p]').forEach(b => b.onclick = () => go('records', { p: b.dataset.p, m: month }));
    $$('[data-m]').forEach(b => b.onclick = () => go('records', { p, m: b.dataset.m }));
    $$('.cal [data-d]').forEach(c => c.onclick = () => {
      const list = st.days[c.dataset.d] || [];
      const box = modal('<h3>' + esc(c.dataset.d) + '</h3>' + (list.length ? '<table class="tbl">' + list.map(e => '<tr><td>' + fu(e.name) + adjBadge(e) + (e.rerated ? ' <span class="small dim">✏️</span>' : '') + '<div>' + rerateCtl(p, Object.assign({ date: c.dataset.d }, e), A.me) + '</div></td><td>' + e.pts + 'pt</td><td>' + esc(nameOf(e.approver)) + '</td></tr>').join('') + '</table>' : '<p class="dim">' + fu('なし') + '</p>') + '<div style="margin-top:12px"><button class="btn" onclick="A.closeModal()">' + fu('とじる') + '</button></div>');
      $$('[data-rr]', box).forEach(b => b.onclick = () => { const [pp, d, t] = b.dataset.rr.split('|'); closeModal(); openRerate(pp, d, t, b.dataset.by); });
    });
    bindRerate(app());
    $('#csvBtn').onclick = () => download('task-records-' + today() + '.csv', csvFor([p], $('#cf').value, $('#ct').value), 'text/csv');
    drawChart($('#chart'), ent);
  };
  function drawChart(cv, ent) {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 600, h = cv.clientHeight || 220;
    cv.width = w * dpr; cv.height = h * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const byDay = {}; ent.forEach(e => { byDay[e.date] = (byDay[e.date] || 0) + e.pts; });
    const ds = Object.keys(byDay).sort();
    g.fillStyle = '#9aa0ad'; g.font = '12px sans-serif';
    if (!ds.length) { g.fillText('データなし', 20, 30); return; }
    let acc = 0; const pts = ds.map(d => (acc += byDay[d]));
    const t0 = new Date(ds[0]).getTime(), t1 = Math.max(t0 + 86400000, new Date(ds[ds.length - 1]).getTime());
    const max = pts[pts.length - 1] || 1, L = 40, R = 10, T = 10, B = 24;
    g.strokeStyle = '#2c3548'; g.beginPath(); g.moveTo(L, T); g.lineTo(L, h - B); g.lineTo(w - R, h - B); g.stroke();
    g.fillText(String(max), 4, T + 10); g.fillText('0', 4, h - B);
    g.fillText(ds[0], L, h - 6); g.textAlign = 'right'; g.fillText(ds[ds.length - 1], w - R, h - 6);
    g.strokeStyle = '#f5dc8a'; g.lineWidth = 2.5; g.beginPath();
    ds.forEach((d, i) => { const x = L + (new Date(d).getTime() - t0) / (t1 - t0) * (w - L - R), y = h - B - pts[i] / max * (h - T - B); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
  }

  // ---------------- trade ----------------
  V.trade = function () {
    const p = A.me;
    if (!isPlayer(p)) return go('home');
    const partners = others(p);
    const trades = ((A.store.get('trades') || {}).items || []);
    const live = t => t.status === 'open' && isPlayer(t.from) && isPlayer(t.to);
    const incoming = trades.filter(t => live(t) && t.to === p);
    const outgoing = trades.filter(t => live(t) && t.from === p);
    let tr = A.tradeDraft && A.tradeDraft.p === p && partners.includes(A.tradeDraft.o) ? A.tradeDraft : null;
    if (!tr) tr = A.tradeDraft = { p, o: partners[0], give: {}, get: {}, side: 'get' };
    const o = tr.o;
    const mine = getState(p).cards, theirs = getState(o).cards;
    const sumList = m => Object.keys(m).filter(k => m[k] > 0).map(k => cardHTML(k, { count: m[k], style: '--cw:80px' })).join('') || '<span class="dim">' + fu('なし') + '</span>';
    const tradeView = t => '<div class="panel goldline"><div class="row"><b class="grow">' + esc(nameOf(t.from)) + ' → ' + esc(nameOf(t.to)) + '</b></div>' +
      '<div class="small dim">' + fu(esc(nameOf(t.from)) + ' が あげる') + '</div><div class="row">' + sumList(t.give) + '</div>' +
      '<div class="small dim">' + fu(esc(nameOf(t.from)) + ' が もらう') + '</div><div class="row">' + sumList(t.get) + '</div>' +
      '<div class="row" style="margin-top:8px">' + (t.to === p ? '<button class="btn green" data-acc="' + t.id + '">' + fu('こうかん する') + '</button><button class="btn red" data-dec="' + t.id + '">' + fu('ことわる') + '</button>'
        : '<button class="btn red sm" data-can="' + t.id + '">' + fu('とりけす') + '</button>') + '</div></div>';
    A.lock = false;
    const pool = tr.side === 'get' ? theirs : mine, sel = tr.side === 'get' ? tr.get : tr.give;
    const ids = Object.keys(pool).filter(k => pool[k] > 0).sort((a, b) => (E.card(b).atk || 0) - (E.card(a).atk || 0));
    app().innerHTML = '<h2>🔄 ' + fu('こうかん') + '</h2>' + incoming.map(tradeView).join('') + outgoing.map(tradeView).join('') +
      '<div class="panel"><h3>' + fu('あたらしい こうかん') + '</h3>' +
      '<div class="small dim">' + fu('だれと こうかん する？') + '</div><div class="tabs partners">' + partners.map(q => '<button class="' + (q === o ? 'on' : '') + '" data-to="' + q + '">' + ICON[q] + ' ' + esc(nameOf(q)) + '</button>').join('') + '</div>' +
      '<div class="small dim">' + fu('もらう') + '</div><div class="row">' + sumList(tr.get) + '</div><div class="small dim">' + fu('あげる') + '</div><div class="row">' + sumList(tr.give) + '</div>' +
      '<div class="tabs"><button class="' + (tr.side === 'get' ? 'on' : '') + '" data-side="get">' + fu(esc(nameOf(o)) + ' の カード') + '</button><button class="' + (tr.side === 'give' ? 'on' : '') + '" data-side="give">' + fu('じぶんの カード') + '</button></div>' +
      '<div class="small dim">' + fu('タップで えらぶ／えらんだ カードを もういちど タップで へらす（ながおし）') + '</div>' +
      '<div class="cardgrid">' + ids.map(id => cardHTML(id, { count: (sel[id] || 0) + '/' + pool[id], cls: sel[id] ? '' : '' })).join('') + '</div>' +
      '<div class="row" style="margin-top:12px"><button class="btn gold" id="propose">' + fu('こうかんを もうしこむ') + '</button><button class="btn sm" id="clr">' + fu('クリア') + '</button></div></div>' +
      '<button class="btn" data-go="home">' + fu('もどる') + '</button>';
    $$('[data-side]').forEach(b => b.onclick = () => { tr.side = b.dataset.side; V.trade(); });
    $$('[data-to]').forEach(b => b.onclick = () => { if (b.dataset.to !== tr.o) { A.tradeDraft = { p, o: b.dataset.to, give: {}, get: {}, side: 'get' }; Snd.play('tap'); V.trade(); } });
    $$('.cardgrid .card').forEach(el => {
      let lp = null, long = false;
      el.onpointerdown = () => { long = false; lp = setTimeout(() => { long = true; const id = el.dataset.id; if (sel[id]) { sel[id]--; if (!sel[id]) delete sel[id]; } Snd.play('tap'); V.trade(); }, 500); };
      el.onpointerup = el.onpointerleave = () => clearTimeout(lp);
      el.onclick = () => { if (long) return; const id = el.dataset.id; if ((sel[id] || 0) < pool[id]) { sel[id] = (sel[id] || 0) + 1; Snd.play('tap'); } else { delete sel[id]; } V.trade(); };
    });
    $('#clr').onclick = () => { A.tradeDraft = null; V.trade(); };
    $('#propose').onclick = async () => {
      if (!Object.keys(tr.give).length && !Object.keys(tr.get).length) return toast(fu('カードを えらんでね'));
      const t = { id: uid(), from: p, to: o, give: tr.give, get: tr.get, status: 'open', ts: new Date().toISOString() };
      await A.store.mutate('trades', d => { d.items = (d.items || []).filter(x => x.status === 'open' || Date.now() - new Date(x.ts).getTime() < 30 * 86400000); d.items.push(t); return d; }, { items: [] });
      A.tradeDraft = null; Snd.play('ok'); toast(fu('もうしこんだよ')); V.trade();
    };
    $$('[data-acc]').forEach(b => b.onclick = () => acceptTrade(b.dataset.acc));
    $$('[data-dec]').forEach(b => b.onclick = () => setTrade(b.dataset.dec, 'declined'));
    $$('[data-can]').forEach(b => b.onclick = () => setTrade(b.dataset.can, 'cancelled'));
  };
  async function setTrade(id, status) {
    await A.store.mutate('trades', d => { (d.items || []).forEach(t => { if (t.id === id && t.status === 'open') t.status = status; }); return d; }, { items: [] });
    render();
  }
  function trimDeck(st) {
    const cnt = {};
    st.deck = st.deck.filter(id => { cnt[id] = (cnt[id] || 0) + 1; return cnt[id] <= (st.cards[id] || 0); });
  }
  async function acceptTrade(id) {
    const t = ((A.store.get('trades') || {}).items || []).find(x => x.id === id);
    if (!t || t.status !== 'open' || t.to !== A.me || !isPlayer(t.from)) return;
    const has = (st, m) => Object.keys(m).every(k => (st.cards[k] || 0) >= m[k]);
    // read both players' cards fresh (not the local cache) so a just-synced card is not mistaken as missing
    const fresh = async who => fixState((await A.store.mutate('state:' + who, () => false, newState())).data);
    const sf = await fresh(t.from), stt = await fresh(t.to);
    if (!has(sf, t.give) || !has(stt, t.get)) { toast(fu('カードが たりないので こうかん できないよ')); return setTrade(id, 'cancelled'); }
    const claim = await A.store.mutate('trades', d => { const x = (d.items || []).find(y => y.id === id); if (!x || x.status !== 'open') return false; x.status = 'done'; x.doneAt = new Date().toISOString(); return d; }, { items: [] });
    if (!claim.ok) return render();
    const moveCards = (st, minus, plus) => {
      Object.keys(minus).forEach(k => { st.cards[k] = (st.cards[k] || 0) - minus[k]; if (st.cards[k] <= 0) delete st.cards[k]; });
      Object.keys(plus).forEach(k => { st.cards[k] = (st.cards[k] || 0) + plus[k]; });
      trimDeck(st); return st;
    };
    await A.store.mutate('state:' + t.from, st => moveCards(fixState(st), t.give, t.get), newState());
    await A.store.mutate('state:' + t.to, st => moveCards(fixState(st), t.get, t.give), newState());
    A.store.log('trade', t.to, { from: t.from, to: t.to, give: t.give, get: t.get });
    Snd.play('fanfare'); toast(fu('こうかん せいりつ！'));
    render();
  }

  // ---------------- kanji audit (dev / smoke test) ----------------
  A.kanjiAudit = function (root) {
    const out = [];
    const walk = n => {
      if (n.nodeType === 3) { const m = n.nodeValue.match(/[\u4e00-\u9fff々]/g); if (m) out.push(n.nodeValue.trim()); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (tag === 'RUBY' || tag === 'RT' || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if (n.classList && (n.classList.contains('parent') || n.id === 'testBanner' || n.classList.contains('nofuri'))) return;
      n.childNodes.forEach(walk);
    };
    walk(root || document.body);
    return out;
  };

  // ---------------- boot ----------------
  async function boot() {
    const cards = await fetch('cards.json').then(r => r.json());
    E.setCards(cards);
    A.test = sessionStorage.getItem('tcb:test') === '1';
    A.dayOffset = A.test ? (+sessionStorage.getItem('tcb:dayOffset') || 0) : 0;
    A.testAllCards = A.test && sessionStorage.getItem('tcb:allCards') === '1';
    const cfg = window.TCB_CONFIG || {};
    const forceLocal = new URLSearchParams(location.search).has('local');
    const remote = !A.test && !forceLocal && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY ? { url: cfg.SUPABASE_URL, key: cfg.SUPABASE_ANON_KEY } : null;
    A.store = window.makeStore({ prefix: A.test ? 'tcb-test:' : (remote ? 'tcb:' : 'tcb-local:'), remote });
    await A.store.init();
    A.settings = E.mergeSettings(A.store.get('settings'));
    A.store.subscribe((id) => {
      if (id === 'settings') A.settings = E.mergeSettings(A.store.get('settings'));
      if (A.onDoc) A.onDoc(id);
      renderBar();
      if (!A.lock && !['parent', 'deck', 'trade', 'setup'].includes(A.view)) renderSoon();
      else if (A.view === 'trade' && id === 'trades') renderSoon();
    });
    const prof = A.store.get('profiles');
    if (!prof || !prof.setup) { A.view = 'setup'; return render(); }
    try { const m = JSON.parse(sessionStorage.getItem(meKey()) || localStorage.getItem(meKey()) || 'null'); if (m && ROLES.includes(m.who)) A.me = m.who; } catch (e) { /* ignore */ }
    if (!A.me) { A.view = 'who'; return render(); }
    afterLogin();
    A.view = 'home'; render();
    if (Snd.on) document.addEventListener('pointerdown', () => Snd.bgm(true), { once: true });
  }
  A.boot = boot;
  window.addEventListener('DOMContentLoaded', () => {
    boot().catch(e => { console.error(e); $('#app').innerHTML = '<div class="panel">起動エラー: ' + esc(e.message) + '</div>'; });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      // v12: pick up new versions on their own. An iPad home-screen app can stay open for days on old code
      // (an old app can't answer the trap prompt in online duels), so check on every return to the app and
      // reload once a new version is active — never in the middle of a duel (then right after it).
      const hadCtl = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js').then(reg => {
        const check = () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); };
        document.addEventListener('visibilitychange', check);
        setInterval(check, 30 * 60 * 1000);
      }).catch(() => {});
      let reloading = false;
      const reloadWhenIdle = () => {
        if (reloading) return;
        if (!['home', 'who', 'cpu', 'online', 'collection', 'records'].includes(A.view) || $('#modal') || (A.getDuel && A.getDuel())) return setTimeout(reloadWhenIdle, 3000);
        reloading = true; location.reload();
      };
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl) reloadWhenIdle(); });
    }
  });
})();
