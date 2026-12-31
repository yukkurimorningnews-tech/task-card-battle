/* タスクカードバトル — duel UI (CPU + online) */
(function () {
  'use strict';
  const E = window.Engine, A = window.A;
  const { fu, esc, $, $$, sleep, today, nameOf, others, uid, clone, isPlayer, ICON } = A.util;
  let D = null; // current duel context
  A.getDuel = () => D;
  A.duelAct = a => act(a);

  // ---------------- CPU stage select ----------------
  A.V.cpu = function () {
    const p = A.me;
    if (!isPlayer(p)) return A.go('home');
    const st = A.getState(p), S = A.settings, cpus = S.cpus || [];
    const used = st.cpuToday.date === today() ? st.cpuToday.count : 0;
    const left = A.test ? '∞' : Math.max(0, S.cpuPerDay - used);
    const every = S.winEvery || 10;
    const blk = st.rewardBlock || { wins: 0, score: 0 }, avg = E.blockAvg(st), odds = E.rewardOdds(S, avg);
    const maxW = Math.max(1, ...cpus.map((c, i) => E.stageWeight(S, i)));
    const toNext = every - st.cpuWins % every;
    $('#app').innerHTML = '<h2>⚔️ ' + fu('CPUと デュエル') + '</h2>' +
      '<div class="panel row"><span class="grow">' + fu('きょう あと') + ' <b class="gold" style="font-size:22px">' + left + '</b> ' + fu('かい') + '</span>' +
      '<span>' + fu('かった かず') + ' <b>' + st.cpuWins + '</b></span>' +
      '</div>' +
      '<div class="panel goldline rwpanel" id="rwPanel"><div class="row"><b class="grow">🎁 ' + fu('つぎの ごほうびカード まで') + ' <span class="nw">' + fu('あと') + ' <span class="gold" style="font-size:20px">' + toNext + '</span> ' + fu('かち') + '</span></b></div>' +
      '<div class="small">' + fu('いまの つよさ') + ' <b class="gold">☆' + fmt(avg) + '</b>（' + fu('ためた つよさポイント') + ' ' + fmt(blk.score) + ' / ' + blk.wins + fu('かち') + '）</div>' +
      '<div class="smeter" title="avg"><i style="width:' + Math.min(100, avg / maxW * 100) + '%"></i></div>' +
      '<div class="small" style="margin-top:6px">' + fu('いまの チャンス') + '</div><div class="odds">' + ['N', 'R', 'SR', 'UR'].map(r => '<div class="orow o-' + r + '"><b>' + r + '</b><span class="obar"><i style="width:' + Math.max(odds[r] > 0 ? 2 : 0, odds[r]) + '%"></i></span><span class="opct">' + pct(odds[r]) + '</span></div>').join('') + '</div>' +
      '<div class="hint">💡 ' + fu('つよい あいてに かつほど いい カードが でやすい！') + '</div></div>' +
      cpus.map((c, i) => {
        const open = A.test || i < st.stage;
        const cleared = (st.cleared || []).includes(c.id);
        const top = (c.deck || []).slice().sort((a, b) => ((E.card(b) || {}).atk || 0) - ((E.card(a) || {}).atk || 0))[0];
        return '<div class="stage ' + (open ? '' : 'locked') + '"><div class="no">' + (i + 1) + '</div>' + (top && open ? A.cardHTML(top, { style: '--cw:54px' }) : '<div style="width:54px;text-align:center;font-size:28px">🔒</div>') +
          '<div class="nm">' + (open ? fu(c.name) : '？？？') + (cleared ? ' <span class="gold">★</span>' : '') +
          '<div class="tsuyosa">' + fu('つよさ') + ' <b>' + fmt(E.stageWeight(S, i)) + '</b> <span class="tstars">' + '★'.repeat(Math.max(1, Math.min(5, Math.ceil(E.stageWeight(S, i) / maxW * 5)))) + '</span></div>' +
          '<div class="slife" data-life="' + E.stageLife(S, i) + '">❤️ ' + fu('ライフ') + ' <b>' + E.stageLife(S, i) + '</b></div></div>' +
          (open ? '<button class="btn gold" data-cpu="' + i + '">' + fu('たたかう') + '</button>' : '') + '</div>';
      }).join('') +
      '<button class="btn" data-go="home">' + fu('もどる') + '</button>';
    $$('[data-cpu]').forEach(b => b.onclick = () => startCpu(+b.dataset.cpu));
  };

  const fmt = n => String(Math.round((+n || 0) * 10) / 10);
  const pct = n => (n > 0 && n < 1 ? (Math.round(n * 10) / 10) : Math.round(n)) + '%';
  async function startCpu(i) {
    const p = A.me, S = A.settings, cpu = S.cpus[i];
    const st = A.getState(p);
    const owned = A.ownedCards(p);
    const errs = E.validateDeck(st.deck, owned, S, A.test && A.testAllCards);
    if (errs.length) { A.toast(fu('デッキを なおしてね') + '（' + st.deck.length + fu('まい') + '）'); return A.go('deck'); }
    const badCpu = (cpu.deck || []).filter(id => !E.card(id));
    if (badCpu.length || !(cpu.deck || []).length) { A.toast('CPUデッキの設定エラー: ' + esc(badCpu.join(','))); return; }
    if (!A.test) {
      const r = await A.store.mutate('state:' + p, s => {
        s = A.fixState(s);
        if (s.cpuToday.date !== today()) s.cpuToday = { date: today(), count: 0 };
        if (s.cpuToday.count >= S.cpuPerDay) return false;
        s.cpuToday.count++;
        return s;
      }, A.newState());
      if (!r.ok) { Snd.play('ng'); return A.toast(fu('きょうの CPUデュエルは おしまい。また あした！')); }
    }
    const seed = (Math.random() * 2 ** 31) >>> 0;
    D = {
      mode: 'cpu', me: 0, cpuIdx: i, cpu, recorded: false,
      s: E.newDuel({ names: [nameOf(p), cpu.name], decks: [st.deck.slice(), cpu.deck.slice()], life: E.stageLife(S, i), hand: S.handStart, seed, first: seed % 2, manual: [!S.trapAuto, false] }),
    };
    A.go('duel');
    if (E.actor(D.s) !== D.me) runCpu();
  }

  // ---------------- duel view ----------------
  A.V.duel = function () {
    if (!D) return A.go('home');
    A.leaveGuard = view => {
      if (view === 'duel' || !D || !D.s || D.s.winner !== null) return true;
      A.confirm(fu('こうさん して デュエルを やめる？'), fu('こうさん'), fu('つづける')).then(ok => { if (ok) { surrender(); } });
      return false;
    };
    renderDuel();
  };
  function slotId(p, z, i) { return 'z-' + p + '-' + z + '-' + i; }
  function lpBar(s, p) {
    const pl = s.players[p], pct = Math.max(0, Math.min(100, pl.life / s.life0 * 100));
    return '<div class="pbar" id="pb-' + p + '"><span class="pn">' + fu(pl.name) + '</span><div class="lp" id="lp-' + p + '"><i class="' + (pct < 30 ? 'low' : '') + '" style="width:' + pct + '%"></i><b>LP ' + pl.life + '</b></div>' +
      '<span class="dk">' + fu('やまふだ') + ' ' + pl.deck.length + '<br>' + fu('ぼち') + ' ' + pl.grave.length + '</span></div>';
  }
  // field stat chips: ATK (red) and DEF (blue), same size; the stat for the current position is emphasized
  function fieldStats(m) {
    const c = E.card(m.id), atk = E.effAtk(m), b = atk - c.atk;
    return '<span class="fst p-' + m.pos + '"><b class="sa' + (b > 0 ? ' up' : b < 0 ? ' down' : '') + '">ATK ' + atk + '</b><b class="sd">DEF ' + E.effDef(m) + '</b></span>';
  }
  function monSlot(s, p, i, cls) {
    const m = s.players[p].mon[i];
    let inner = '';
    if (m && m.down && p !== D.me) {
      // v11: the opponent's face-down monster — card back only, nothing about the card
      inner = '<div class="cardback def fdback"></div><span class="fpos p-def">' + fu('うら') + '</span><span class="fdq">？</span>';
    } else if (m) {
      const atk = E.effAtk(m);
      inner = A.cardHTML(m.id, { cls: 'def' === m.pos ? 'def' + (m.down ? ' fdown' : '') : '', atk, pos: m.pos }) +
        '<span class="fpos p-' + m.pos + '">' + (m.down ? fu('ふせ') : m.pos === 'def' ? fu('しゅび') : fu('こうげき')) + '</span>' + (m.down ? '<span class="fdmark">🂠</span>' : '') + fieldStats(m);
    }
    return '<div class="slot' + (m ? ' has p-' + m.pos + (m.down ? ' down' : '') : '') + ' ' + (cls || '') + (m && m.attacked && p === s.active ? ' used' : '') + '" id="' + slotId(p, 'm', i) + '" data-p="' + p + '" data-z="m" data-i="' + i + '">' + inner + '</div>';
  }
  function stSlot(s, p, i, me) {
    const t = s.players[p].st[i];
    const up = t && t.up; // v8: face-up equip / continuous cards are visible to both players
    const tag = up ? '<span class="uptag">' + fu(t.eq !== undefined ? 'そうび' : 'ずっと') + '</span>' : '';
    return '<div class="slot' + (up ? ' up' : '') + '" id="' + slotId(p, 's', i) + '" data-p="' + p + '" data-z="s" data-i="' + i + '">' + (t ? (p === me || up ? A.cardHTML(t.id) + tag : '<div class="cardback"></div>') : '') + '</div>';
  }
  // v8: one-line duel log of effects (who did what), newest last
  function evMsg(e) {
    const me = D.me, nm = id => '「' + ((E.card(id) || {}).name || '') + '」';
    switch (e.t) {
      case 'fx': return nm(e.id) + 'の こうか！ ' + E.fxLabel(e);
      case 'trap': return (e.p === me ? 'あなたの' : 'あいての') + ' わな ' + nm(e.id) + '！';
      case 'magic': return (e.p === me ? 'あなたの' : 'あいての') + ' まほう ' + nm(e.id) + '！';
      case 'counter': return e.p === me ? 'まほう ' + nm(e.id) + ' を ふうじた！' : 'まほう ' + nm(e.id) + ' が ふうじられた！';
      case 'discard': return e.p === me ? 'てふだの ' + nm(e.id) + ' を すてさせられた…' : 'あいての てふだ ' + nm(e.id) + ' を すてさせた！';
      case 'swap': return 'こうげき と しゅび が いれかわった！';
      case 'lock': return e.p === me ? 'つぎの ターン こうげき できない…' : 'あいては つぎの ターン こうげき できない！';
      case 'locked': return e.p === me ? 'この ターンは こうげき できない…' : '';
      case 'equip': return nm(e.id) + ' を そうび した！';
      case 'trapnot': return e.p === me ? nm(e.id) + ' は ATK ' + e.param + ' いかの モンスターにしか きかない…（あいては ATK ' + e.atk + '）' : '';
      case 'nodestroy': return nm(e.id) + ' は つよくて はかい できなかった！';
      case 'flip': return (e.p === me ? 'あなたの' : 'あいての') + ' うらがえしの モンスターは ' + nm(e.id) + ' だった！';
      case 'summon': return e.down ? (e.p === me ? 'モンスターを うらがえしで ふせた' : 'あいては モンスターを うらがえしで ふせた…') : '';
      case 'trapskip': return e.p === me ? 'わなは つかわなかった' : '';
    }
    return '';
  }
  function renderDuel() {
    if (!D) return;
    A.lock = true;
    const app = $('#app');
    if (!D.s) { app.innerHTML = '<div class="packstage"><h2>' + fu('じゅんび ちゅう…') + '</h2><div class="dim">' + fu('あいてを まっています') + '</div><button class="btn" id="dq">' + fu('やめる') + '</button></div>'; $('#dq').onclick = () => { leaveOnline(); D = null; A.leaveGuard = null; A.lock = false; A.go('home'); }; return; }
    const s = D.s, me = D.me, op = 1 - me;
    const pend = s.winner === null ? s.pendingTrap : null;
    const myTurn = s.active === me && s.winner === null && !D.busy && !pend;
    const legal = myTurn ? E.legalActions(s) : [];
    const sel = D.sel;
    const atkSlots = new Set(legal.filter(a => a.type === 'attack').map(a => a.slot));
    let tgtOpp = new Set(), tgtMe = new Set();
    if (sel && sel.kind === 'attack') legal.filter(a => a.type === 'attack' && a.slot === sel.slot && a.target >= 0).forEach(a => tgtOpp.add(a.target));
    if (sel && sel.kind === 'magic') legal.filter(a => a.type === 'magic' && a.uid === sel.uid).forEach(a => (sel.side === 'op' ? tgtOpp : tgtMe).add(a.target));
    const playable = new Set(legal.filter(a => a.uid).map(a => a.uid));
    let msg = '';
    if (s.winner !== null) msg = '';
    else if (pend) msg = pend.p === me ? fu('わなを つかう？') : '<span class="thinking">' + fu('あいてが かんがえちゅう…') + '</span>';
    else if (sel && sel.kind === 'attack') msg = legal.some(a => a.type === 'attack' && a.slot === sel.slot && a.target === -1) ? '' : fu('こうげき する あいてを タップ！');
    else if (sel && sel.kind === 'magic') msg = fu('どれに つかう？ タップしてね');
    else if (s.active === me) msg = s.turn === 1 ? fu('さいしょの ターンは こうげき できないよ') : s.players[me].lockT === s.turn ? fu('この ターンは こうげき できない…') : fu('あなたの ターン');
    else msg = fu(s.players[op].name + ' の ターン…');
    const direct = sel && sel.kind === 'attack' && legal.find(a => a.type === 'attack' && a.slot === sel.slot && a.target === -1);
    app.innerHTML = '<div class="duel">' + lpBar(s, op) +
      '<div class="oppHand">' + s.players[op].hand.map(() => '<div class="cardback"></div>').join('') + '</div>' +
      '<div class="zone st">' + [0, 1, 2, 3, 4].map(i => stSlot(s, op, i, me)).join('') + '</div>' +
      '<div class="zone">' + [0, 1, 2, 3, 4].map(i => monSlot(s, op, i, tgtOpp.has(i) ? 'target' : '')).join('') + '</div>' +
      '<div class="mid"><span class="turn">' + fu('ターン') + ' ' + s.turn + '</span><span class="msg" id="dmsg">' + msg + '</span></div>' +
      '<div class="dlog" id="dlog">' + ((D.log || []).length ? fu(D.log[D.log.length - 1]) : '') + '</div>' +
      (sel ? '<div class="row" style="justify-content:center">' +
        (direct ? '<button class="btn red big" id="directBtn">' + fu('ちょくせつ こうげき！') + '</button>' : '') +
        '<button class="btn" id="cancelSel">' + fu('やめる') + '</button></div>' : '') +
      '<div class="zone">' + [0, 1, 2, 3, 4].map(i => {
        const m = s.players[me].mon[i];
        let cls = tgtMe.has(i) ? 'target' : (sel && sel.kind === 'attack' && sel.slot === i ? 'sel' : (myTurn && !sel && m && (atkSlots.has(i) || legal.some(a => a.type === 'position' && a.slot === i)) ? 'can' : ''));
        return monSlot(s, me, i, cls);
      }).join('') + '</div>' +
      '<div class="zone st">' + [0, 1, 2, 3, 4].map(i => stSlot(s, me, i, me)).join('') + '</div>' +
      lpBar(s, me) +
      '<div class="hand" id="hand">' + s.players[me].hand.map(h => { const hc = E.card(h.id) || {}; return '<div class="hc">' + A.cardHTML(h.id, { uid: h.uid, cls: playable.has(h.uid) ? 'playable' : '' }) + (hc.type === 'monster' ? '<span class="fst hst"><b class="sa">ATK ' + hc.atk + '</b><b class="sd">DEF ' + hc.def + '</b></span>' : '<span class="hl">' + fu(hc.type === 'magic' ? 'まほう' : 'わな') + '</span>') + '</div>'; }).join('') + '</div>' +
      '<div class="dbtns"><button class="btn red sm" id="surBtn" ' + (s.winner !== null ? 'disabled' : '') + '>' + fu('こうさん') + '</button>' +
      '<button class="btn gold big" id="endBtn" ' + (myTurn ? '' : 'disabled') + '>' + fu('ターン おわり') + '</button></div></div>';
    // handlers
    $$('#hand .card').forEach(el => el.onclick = () => handTap(+el.dataset.uid));
    $$('.slot[data-z="m"]').forEach(el => el.onclick = () => slotTap(+el.dataset.p, +el.dataset.i));
    $$('.slot[data-z="s"]').forEach(el => el.onclick = () => { const t = s.players[+el.dataset.p].st[+el.dataset.i]; if (t && (+el.dataset.p === me || t.up)) A.showCardModal(t.id); });
    $('#endBtn').onclick = () => { D.sel = null; act({ type: 'end' }); };
    $('#surBtn').onclick = () => A.confirm(fu('こうさん する？'), fu('こうさん'), fu('つづける')).then(ok => ok && surrender());
    if (direct) $('#directBtn').onclick = () => { D.sel = null; act(direct); };
    if (sel) $('#cancelSel').onclick = () => { D.sel = null; renderDuel(); };
    trapPrompt();
  }

  // ---------------- v11: trap decision prompt ----------------
  const trapSecs = () => A.trapSecs || 20; // online: no answer within this many seconds = しない (A.trapSecs: test override)
  // returns [headline, detail] (plain text; each goes through fu() for furigana)
  function trapAskText(s, P) {
    const nm = id => '「' + ((E.card(id) || {}).name || '') + '」', src = P.src || {};
    if (P.trigger === 'attack') {
      const t = src.target >= 0 ? s.players[P.p].mon[src.target] : null;
      return ['あいての ' + nm(src.id) + ' が こうげき してきた！', t ? 'ねらわれたのは あなたの ' + nm(t.id) : 'ちょくせつ こうげき！'];
    }
    if (P.trigger === 'summon') {
      const atk = (E.card(src.id) || {}).atk;
      return [src.how === 'flip' ? 'あいてが ' + nm(src.id) + ' を おもてに した！' : 'あいてが ' + nm(src.id) + ' を ' + (src.how === 'revive' ? 'ふっかつ させた！' : 'だした！'), 'ATK ' + atk];
    }
    if (P.trigger === 'magic') return ['あいてが まほう ' + nm(src.id) + ' を つかった！', ''];
    return ['わなを つかえるよ！', ''];
  }
  function trapPrompt() {
    const s = D && D.s, P = s && s.winner === null ? s.pendingTrap : null;
    if (!P || P.p !== D.me || D.busy) { clearInterval(D && D.tpT); return; }
    if (D.tpN === P.n && $('#modal .trapq')) return;
    const first = D.tpN !== P.n;
    D.tpN = P.n;
    if (first) { D.tpEnd = Date.now() + trapSecs() * 1000; Snd.play('trap'); }
    const online = D.mode === 'online';
    const box = A.modal('<div class="trapq"><div class="tqh">⚠️ ' + fu(trapAskText(s, P)[0]) + (trapAskText(s, P)[1] ? '<br><small>' + fu(trapAskText(s, P)[1]) + '</small>' : '') + '</div>' +
      '<div class="tqq">' + fu('わなを はつどう する？') + '</div>' +
      (online ? '<div class="tqtime"><i id="tqBar"></i><span id="tqSec"></span></div>' : '') +
      '<div class="tqlist">' + P.opts.map(o => '<div class="tqopt">' + A.cardHTML(o.id, { style: '--cw:76px' }) +
        '<div class="tqbody"><b class="tqnm">' + fu((E.card(o.id) || {}).name || '') + '</b><div class="tqtx">' + fu((E.card(o.id) || {}).text || '') + '</div>' +
        '<button class="btn gold big tqgo" data-tu="' + o.uid + '">' + fu('はつどう する') + '</button></div></div>').join('') + '</div>' +
      '<button class="btn big tqno" id="tqNo">' + fu('しない') + '</button>' +
      '<div class="small dim tqnote">' + fu('しない と わなは ふせた まま のこるよ') + '</div></div>', { sticky: true, cls: 'tqbox' });
    const answer = uid => { clearInterval(D.tpT); A.closeModal(); Snd.play('tap'); act({ type: 'trap', uid }); };
    $$('[data-tu]', box).forEach(b => b.onclick = () => answer(+b.dataset.tu));
    $('#tqNo', box).onclick = () => answer(null);
    clearInterval(D.tpT);
    // v12: tell the host this device is showing the prompt (an old app that can't show it never sends this)
    if (first && online && !D.host && D.ch) D.ch.send({ t: 'tpshow', n: P.n });
    // v12: a watcher in every mode: if a card-detail popup (a tap on a card) replaced the prompt, bring the prompt back
    // as soon as that popup closes. The countdown (auto しない) is online only — CPU duels wait as long as needed.
    const tick = () => {
      if (!D || !D.s || !D.s.pendingTrap || D.s.pendingTrap.n !== P.n || D.s.winner !== null) return clearInterval(D && D.tpT);
      if (online) {
        const left = Math.max(0, D.tpEnd - Date.now());
        const bar = $('#tqBar'), sec = $('#tqSec');
        if (bar) bar.style.width = (left / (trapSecs() * 1000) * 100) + '%';
        if (sec) sec.innerHTML = fu('あと') + ' ' + Math.ceil(left / 1000) + fu('びょう');
        if (left <= 0) return answer(null);
      }
      if (!$('#modal')) trapPrompt(); // something closed it: show it again
    };
    tick(); D.tpT = setInterval(tick, 250);
  }
  A.trapPrompt = () => trapPrompt();
  function handTap(u) {
    const s = D.s, me = D.me;
    const h = s.players[me].hand.find(x => x.uid === u);
    if (!h) return;
    const c = E.card(h.id);
    const myTurn = s.active === me && s.winner === null && !D.busy && !s.pendingTrap;
    const legal = myTurn ? E.legalActions(s).filter(a => a.uid === u) : [];
    let btns = '';
    if (c.type === 'monster') {
      if (legal.some(a => a.pos === 'atk')) btns += '<button class="btn gold big" data-a="atk">⚔ ' + fu('こうげき ひょうじで だす') + '</button>';
      if (legal.some(a => a.pos === 'set')) btns += '<button class="btn blue big" data-a="set" id="setBtn">🂠 ' + fu('うらがえし で まもる（セット）') + '</button>' +
        '<div class="why">' + fu('あいてには カードが みえない！ こうげき されたら おもてに なるよ') + (c.fx && /^s_/.test(c.fx.k) ? '<br>' + fu('（セット だと 【だした とき】の こうかは でないよ）') : '') + '</div>';
      if (legal.some(a => a.pos === 'def')) btns += '<button class="btn" data-a="def">🛡 ' + fu('おもての しゅび ひょうじで だす') + '</button>';
    } else if (c.type === 'trap') {
      if (legal.length) btns += '<button class="btn gold big" data-a="set">' + fu('ふせる') + '</button>';
    } else if (legal.length) {
      btns += '<button class="btn gold big" data-a="magic">' + fu('はつどう！') + '</button>';
    }
    let why = '';
    if (!legal.length) {
      if (!myTurn) why = 'いまは あいての ターン';
      else if (c.type === 'monster') why = s.summoned ? 'モンスターは 1ターンに 1かい だけ だせるよ' : 'モンスターの ばしょが いっぱい';
      else if (c.type === 'trap') why = 'わなの ばしょが いっぱい';
      else why = 'いまは つかえないよ';
    }
    const box = A.modal('<div class="center"><div style="display:flex;justify-content:center">' + A.cardHTML(h.id, { style: '--cw:min(56vw,240px)' }) + '</div>' +
      (why ? '<p class="dim">' + fu(why) + '</p>' : '') + '<div class="col" style="margin-top:12px">' + btns + '<button class="btn" onclick="A.closeModal()">' + fu('とじる') + '</button></div></div>');
    $$('[data-a]', box).forEach(b => b.onclick = () => {
      A.closeModal();
      const k = b.dataset.a;
      if (k === 'atk' || k === 'def') return act(legal.find(a => a.pos === k));
      if (k === 'set') return act(c.type === 'monster' ? legal.find(a => a.pos === 'set') : legal[0]);
      // magic
      const needs = legal[0].target !== undefined;
      if (!needs) return act(legal[0]);
      if (c.effect === 'revive') return pickGrave(legal);
      D.sel = { kind: 'magic', uid: u, side: ['destroy', 'swap', 'shift'].includes(c.effect) ? 'op' : 'me' };
      renderDuel();
    });
  }
  function pickGrave(legal) {
    const g = D.s.players[D.me].grave;
    const box = A.modal('<h3>' + fu('ぼちから もどす モンスター') + '</h3><div class="cardgrid">' + legal.map(a => A.cardHTML(g[a.target], { uid: 'g' + a.target })).join('') + '</div><div style="margin-top:12px"><button class="btn" onclick="A.closeModal()">' + fu('やめる') + '</button></div>', { cls: 'wide' });
    $$('.card', box).forEach(el => el.onclick = () => { A.closeModal(); act(legal.find(a => 'g' + a.target === el.dataset.uid)); });
  }
  function slotTap(p, i) {
    const s = D.s, me = D.me, sel = D.sel;
    const m = s.players[p].mon[i];
    const legal = s.active === me && s.winner === null && !D.busy && !s.pendingTrap ? E.legalActions(s) : [];
    if (sel && sel.kind === 'attack' && p !== me) {
      const a = legal.find(x => x.type === 'attack' && x.slot === sel.slot && x.target === i);
      if (a) { D.sel = null; return act(a); }
      if (m && E.protectors(s.players[p]).length && legal.some(x => x.type === 'attack' && x.slot === sel.slot)) return A.toast(fu('しゅびの まもりが いるから その モンスターしか こうげき できない！'));
    }
    if (sel && sel.kind === 'magic') {
      const want = sel.side === 'op' ? 1 - me : me;
      if (p === want) { const a = legal.find(x => x.type === 'magic' && x.uid === sel.uid && x.target === i); if (a) { D.sel = null; return act(a); } }
    }
    if (p === me && m && s.active === me && s.winner === null && !D.busy && !s.pendingTrap) { Snd.play('tap'); return monMenu(i); }
    if (m && m.down && p !== me) return A.modal('<div class="center"><div style="display:flex;justify-content:center"><div class="cardback" style="--cw:min(40vw,160px)"></div></div><h3>' + fu('うらがえしの モンスター') + '</h3><p>' + fu('なにが いるかは わからない…！ こうげき するか、はかいの まほうを つかうと おもてに なるよ') + '</p><button class="btn" onclick="A.closeModal()">' + fu('とじる') + '</button></div>');
    if (m && m.down) return A.showCardModal(m.id, '<div class="dim">' + fu('うらがえしで ふせて いる（あいてには みえない）') + '</div>' + A.statChips(m.id, E.effAtk(m), 'def'));
    if (m) A.showCardModal(m.id, '<div class="dim">' + fu(m.pos === 'def' ? 'しゅび ひょうじ' : 'こうげき ひょうじ') + '</div>' + A.statChips(m.id, E.effAtk(m), m.pos));
  }
  // why a monster can't attack / change position (same rule as engine.legalActions, for both players)
  function atkWhy(s, m) {
    if (s.turn === 1) return 'さいしょの ターンは こうげき できないよ';
    if (s.players[s.active].lockT === s.turn) return 'この ターンは こうげき できない（おどされた！）';
    if (m.attacked) return 'もう こうげき したよ';
    if (m.pos !== 'atk') return 'しゅび ひょうじ では こうげき できないよ';
    return 'いまは こうげき できないよ';
  }
  function posWhy(s, m) {
    if (m.attacked) return 'こうげき した あとは かえられないよ';
    if (m.summonedTurn === s.turn) return 'だした ターンは かえられないよ';
    if (m.changed) return 'ひょうじは 1ターンに 1かい だけ';
    return 'いまは かえられないよ';
  }
  A.duelWhy = { atkWhy, posWhy };
  // own monster tapped on my turn: small action menu (attack / position change / look)
  function monMenu(i) {
    const s = D.s, me = D.me, m = s.players[me].mon[i];
    const legal = E.legalActions(s);
    const atks = legal.filter(a => a.type === 'attack' && a.slot === i);
    const posA = legal.find(a => a.type === 'position' && a.slot === i);
    const toDef = m.pos === 'atk';
    const posLabel = m.down ? 'おもてに して こうげき{表示|ひょうじ}に' : toDef ? 'しゅび{表示|ひょうじ}に' : 'こうげき{表示|ひょうじ}に';
    const direct = atks.find(a => a.target === -1);
    const atkBtn = atks.length
      ? '<button class="btn red big" id="mAtk">' + fu(direct ? 'ちょくせつ こうげき！' : 'こうげき する') + '</button>'
      : '<button class="btn big" id="mAtk" disabled>' + fu('こうげき する') + '</button><div class="why">' + fu(atkWhy(s, m)) + '</div>';
    const posBtn = '<button class="btn big ' + (toDef ? 'blue' : 'red') + '" id="mPos" ' + (posA ? '' : 'disabled') + '>' + (toDef ? '🛡 ' : '⚔ ') + fu(posLabel) + '</button>' +
      (posA ? '' : '<div class="why">' + fu(posWhy(s, m)) + '</div>');
    const box = A.modal('<div class="center monmenu"><div class="mmtop">' + A.cardHTML(m.id, { cls: toDef ? '' : 'def', style: '--cw:92px', atk: E.effAtk(m), pos: m.pos }) +
      '<div class="mmside"><div class="mmpos p-' + m.pos + '">' + fu(m.down ? 'いまは うらがえしで ふせてる' : toDef ? 'いまは こうげき ひょうじ' : 'いまは しゅび ひょうじ') + '</div>' + A.statChips(m.id, E.effAtk(m), m.pos) + '</div></div>' +
      '<div class="col">' + atkBtn + posBtn +
      '<div class="row" style="justify-content:center"><button class="btn" id="mLook">' + fu('カードを みる') + '</button><button class="btn" id="mClose">' + fu('とじる') + '</button></div></div></div>');
    box.classList.add('mm');
    const b1 = $('#mAtk', box);
    if (atks.length) b1.onclick = () => {
      A.closeModal();
      if (direct) { D.sel = null; return act(direct); }
      D.sel = { kind: 'attack', slot: i }; renderDuel();
    };
    if (posA) $('#mPos', box).onclick = () => { A.closeModal(); D.sel = null; Snd.play('summon'); act(posA); };
    if (m.down) $('#mPos', box).id = 'mFlip';
    $('#mLook', box).onclick = () => A.showCardModal(m.id, A.statChips(m.id, E.effAtk(m), m.pos));
    $('#mClose', box).onclick = () => A.closeModal();
  }

  // ---------------- applying actions + animation ----------------
  function center(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function pop(text, x, y, cls) { const d = document.createElement('div'); d.className = 'pop ' + cls; d.textContent = text; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 1200); }
  function boom(x, y) { const d = document.createElement('div'); d.className = 'boom'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 700); }
  async function showcase(id, label, ms) {
    const d = document.createElement('div'); d.className = 'showcase';
    d.innerHTML = '<div class="lbl">' + fu(label) + '</div>' + A.cardHTML(id);
    document.body.appendChild(d);
    await sleep(ms || 1000); d.remove();
  }
  async function fxPop(id, label) {
    const d = document.createElement('div'); d.className = 'fxpop';
    d.innerHTML = A.cardHTML(id) + '<div class="fl">' + label + '</div>';
    document.body.appendChild(d);
    await sleep(950); d.remove();
  }
  // v11: dramatic reveal of a face-down monster (card back spins over to the card)
  async function flipShow(e) {
    const d = document.createElement('div'); d.className = 'flipshow';
    const head = e.why === 'flipsum' ? (e.p === D.me ? 'おもてに した！' : 'あいてが おもてに した！') : e.why === 'shift' ? 'ひっくりかえった！' : 'うらがえしの モンスターは…';
    d.innerHTML = '<div class="lbl">' + fu(head) + '</div><div class="flip fsflip" style="--cw:min(46vw,200px)"><div class="cardback"></div>' + A.cardHTML(e.id) + '</div><div class="lbl2"></div>';
    document.body.appendChild(d);
    Snd.play('flip');
    await sleep(A.fastAnim ? 30 : 450);
    const fl = d.querySelector('.fsflip'); if (fl) fl.classList.add('open');
    Snd.play((E.card(e.id) || {}).rarity === 'UR' || (E.card(e.id) || {}).rarity === 'SR' ? 'rare' : 'summon');
    await sleep(A.fastAnim ? 60 : 650);
    const l2 = d.querySelector('.lbl2'); if (l2) l2.innerHTML = fu('「' + ((E.card(e.id) || {}).name || '') + '」 だった！') + '<small>ATK ' + (E.card(e.id) || {}).atk + ' / DEF ' + (E.card(e.id) || {}).def + '</small>';
    await sleep(A.fastAnim ? 60 : 900);
    d.remove();
  }
  A.flipShow = e => flipShow(e);
  async function animate(ev) {
    const fast = A.fastAnim;
    D.log = D.log || [];
    ev.forEach(e => { const m = evMsg(e); if (m) D.log.push(m); });
    if (D.log.length > 30) D.log.splice(0, D.log.length - 30);
    const pre = [], post = [];
    let rendered = false;
    for (const e of ev) {
      if (!rendered && ['attack', 'trap', 'magic', 'negate', 'flip', 'trapskip', 'trapask'].includes(e.t)) pre.push(e); else { rendered = true; post.push(e); }
    }
    for (const e of pre) {
      if (fast) continue;
      if (e.t === 'attack') {
        const el = document.getElementById(slotId(e.p, 'm', e.slot));
        if (el) { el.classList.add('lunge'); if (e.p === D.me) el.classList.add('up'); }
        Snd.play('attack'); await sleep(380);
      } else if (e.t === 'trap') { Snd.play('trap'); await showcase(e.id, 'わな はつどう！', 1100); }
      else if (e.t === 'magic') { Snd.play('magic'); await showcase(e.id, 'まほう はつどう！', 1000); }
      else if (e.t === 'negate') { A.toast(fu('こうげきを ふせいだ！')); await sleep(400); }
      else if (e.t === 'flip') await flipShow(e);
    }
    renderDuel();
    for (const e of post) {
      if (fast) continue;
      if (e.t === 'trap') { Snd.play('trap'); await showcase(e.id, 'わな はつどう！', 1000); renderDuel(); continue; }
      if (e.t === 'negate') { A.toast(fu('こうげきを ふせいだ！')); continue; }
      if (e.t === 'flip') { await flipShow(e); renderDuel(); continue; }
      if (e.t === 'summon' && e.down && e.p !== D.me) { Snd.play('summon'); A.toast(fu(evMsg(e))); await sleep(250); continue; }
      if (e.t === 'fx') { Snd.play('magic'); await fxPop(e.id, fu('こうか はつどう！') + '<br>' + fu(E.fxLabel(e))); continue; }
      if (e.t === 'trapnot') { if (e.p === D.me) { A.toast(fu(evMsg(e)), 3200); await sleep(300); } continue; }
      if (e.t === 'nodestroy') { A.toast(fu(evMsg(e))); await sleep(400); continue; }
      if (e.t === 'counter') { A.toast(fu(evMsg(e))); await sleep(300); continue; }
      if (e.t === 'discard' || e.t === 'lock' || e.t === 'swap') { A.toast(fu(evMsg(e))); await sleep(350); continue; }
      if (e.t === 'destroy' || e.t === 'stdestroy') { const el = document.getElementById(slotId(e.p, e.t === 'destroy' ? 'm' : 's', e.slot)); if (el) { const c = center(el); boom(c.x, c.y); } Snd.play('destroy'); await sleep(220); }
      else if (e.t === 'damage') { const el = document.getElementById('lp-' + e.p); if (el) { const c = center(el); pop('-' + e.n, c.x, c.y - 10, 'dmg'); } Snd.play('damage'); await sleep(260); }
      else if (e.t === 'heal') { const el = document.getElementById('lp-' + e.p); if (el) { const c = center(el); pop('+' + e.n, c.x, c.y - 10, 'heal'); } Snd.play('heal'); await sleep(200); }
      else if (e.t === 'atk') { const el = document.getElementById(slotId(e.p, 'm', e.slot)); if (el) { const c = center(el); pop((e.delta > 0 ? '+' : '') + e.delta, c.x, c.y, e.delta > 0 ? 'heal' : 'dmg'); } await sleep(200); }
      else if (e.t === 'summon') { Snd.play('summon'); await sleep(150); }
      else if (e.t === 'turn' && e.p === D.me && D.s.winner === null) { const m = $('#dmsg'); if (m) m.innerHTML = fu('あなたの ターン！'); }
    }
  }
  async function act(a) {
    if (!D || !a) return;
    if (a.type === 'trap') { clearInterval(D.tpT); if ($('#modal .trapq')) A.closeModal(); }
    if (D.mode === 'online' && !D.host) { D.busy = true; renderDuel(); D.ch.send({ t: 'act', a, from: A.me }); return; }
    await applyLocal(a);
    if (D && D.mode === 'cpu' && D.s.winner === null && E.actor(D.s) !== D.me) runCpu();
  }
  async function applyLocal(a) {
    const r = E.apply(D.s, a);
    if (!r.ok) { A.toast(fu('それは できないよ')); renderDuel(); return false; }
    D.s = r.state;
    if (D.mode === 'online' && D.host) {
      D.ch.send({ t: 'state', s: D.s, ev: r.ev });
      // v11: the guest decides its trap on its own device; if no answer arrives (closed app etc.) the host declines for it
      const P = D.s.pendingTrap;
      if (P && P.p !== D.me) {
        clearTimeout(D.tgT); clearTimeout(D.tgA);
        const still = () => D && D.s && D.s.pendingTrap && D.s.pendingTrap.n === P.n && D.s.winner === null;
        // v12: the guest's device never said it is showing the prompt (old app / not loaded) → the old automatic rule
        D.tgA = setTimeout(() => { if (still() && D.tpAck !== P.n) { clearTimeout(D.tgT); applyLocal(E.aiTrapChoice(D.s)); } }, A.trapAckMs || 8000);
        D.tgT = setTimeout(() => { if (still()) applyLocal({ type: 'trap', uid: null }); }, (trapSecs() + 6) * 1000);
      }
    }
    await animate(r.ev);
    if (D && D.s.winner !== null) finish(); // D may be gone if the duel was closed during the animation
    return true;
  }
  async function runCpu() {
    if (!D || D.cpuRunning) return;
    D.cpuRunning = true; D.busy = true; renderDuel();
    try {
      let guard = 0;
      while (D && D.mode === 'cpu' && D.s.winner === null && E.actor(D.s) !== D.me && guard++ < 80) {
        await sleep(A.fastAnim ? 5 : 650);
        if (!D) break;
        const a = E.cpuAction(clone(D.s), D.cpu.ai);
        if (!(await applyLocal(a))) await applyLocal(D.s.pendingTrap ? { type: 'trap', uid: null } : { type: 'end' });
      }
    } finally { if (D) { D.cpuRunning = false; D.busy = false; if (D.s.winner === null) renderDuel(); } }
  }
  function surrender() {
    if (!D || !D.s) return;
    if (D.mode === 'online') {
      if (D.host) { D.s = E.surrender(D.s, D.me); D.ch.send({ t: 'state', s: D.s, ev: D.s.ev }); }
      else { D.ch.send({ t: 'surrender', from: A.me }); D.s = E.surrender(D.s, D.me); }
    } else D.s = E.surrender(D.s, D.me);
    renderDuel(); finish();
  }

  A.duelFinish = () => finish(); // used by tests to end a duel instantly
  async function finish() {
    if (!D || D.recorded) return;
    D.recorded = true;
    clearInterval(D.tpT); clearTimeout(D.tgT); clearTimeout(D.tgA);
    if ($('#modal .trapq')) A.closeModal();
    const s = D.s, won = s.winner === D.me, p = A.me, S = A.settings;
    let award = null, stageUp = false, wi = null;
    if (D.mode === 'cpu') {
      await A.store.mutate('state:' + p, st => {
        st = A.fixState(st); award = null; stageUp = false; wi = null;
        if (won) {
          if (!st.cleared.includes(D.cpu.id)) st.cleared.push(D.cpu.id);
          if (D.cpuIdx + 1 >= st.stage && st.stage < S.cpus.length) { st.stage = D.cpuIdx + 2; stageUp = true; }
          wi = E.cpuWin(st, S, D.cpuIdx); // win count + strength score; reward rarity rolled every winEvery wins
          award = wi.award;
        } else st.cpuLosses++;
        return st;
      }, A.newState());
      A.store.log(won ? 'cpu_win' : 'cpu_lose', p, { cpu: D.cpu.id, stage: D.cpuIdx + 1, turn: s.turn, reason: s.reason, award, gained: wi ? wi.gained : 0 });
      if (wi && wi.reward) A.store.log('cpu_reward', p, { card: wi.award, rarity: wi.reward.rarity || null, rolled: wi.reward.rolled, score: wi.reward.score, wins: wi.reward.wins, avg: wi.reward.avg });
    } else {
      await A.store.mutate('state:' + p, st => { st = A.fixState(st); if (won) st.online.w++; else st.online.l++; return st; }, A.newState());
      if (D.host) {
        A.store.log('duel', p, { id: D.id, players: D.players, winner: D.players[s.winner], turn: s.turn, reason: s.reason });
        A.store.put('duel:' + D.id, { id: D.id, players: D.players, winner: D.players[s.winner], turn: s.turn, reason: s.reason, at: new Date().toISOString() });
      }
    }
    await sleep(A.fastAnim ? 0 : 500);
    Snd.play(won ? 'win' : 'lose');
    const ov = document.createElement('div');
    ov.className = 'result';
    ov.innerHTML = '<div class="big ' + (won ? 'win' : 'lose') + '">' + (won ? 'WIN!' : 'LOSE…') + '</div><div style="font-size:22px;font-weight:900">' + fu(won ? 'かった！' : 'まけちゃった… つぎは がんばろう！') + '</div>' +
      (s.reason === 'deckout' ? '<div class="dim">' + fu('やまふだが なくなった') + '</div>' : '') +
      (stageUp ? '<div class="gold" style="font-size:20px;font-weight:900">' + fu('つぎの あいてが でてきた！') + '</div>' : '') +
      (wi && !award ? '<div class="spop" id="strPop">' + fu('+' + fmt(wi.gained) + ' つよさポイント！') + '<small>' + fu('いい カードが でやすく なった') + '</small></div>' : '') +
      (award ? '<div class="spop" id="strPop">' + fu('+' + fmt(wi.gained) + ' つよさポイント！') + '</div><div class="gold" style="font-size:22px;font-weight:900">' + fu('ごほうびカード ゲット！') + '</div>' +
        '<div class="small">' + fu('こんかいの つよさ') + ' ☆' + fmt(wi.reward.avg) + '</div>' +
        '<div id="awardCard" class="reveal"><div class="flip glow' + E.card(award).rarity + '" id="awardFlip" style="--cw:min(46vw,200px)"><div class="cardback"></div>' + A.cardHTML(award) + '</div></div>' +
        '<div id="awardLbl" class="hidden">' + A.rarityLabel(award) + '</div><div class="small dim" id="awardTap">' + fu('タップして めくろう！') + '</div>' : '') +
      '<div class="row" style="justify-content:center">' + (D.mode === 'cpu' ? '<button class="btn gold big" id="rAgain">' + fu('ステージ えらび') + '</button>' : '<button class="btn gold big" id="rAgain">' + fu('ロビー') + '</button>') + '<button class="btn big" id="rHome">' + fu('ホーム') + '</button></div>';
    document.body.appendChild(ov);
    if (award) {
      Snd.play('fanfare');
      const fl = $('#awardFlip', ov), r = E.card(award).rarity;
      const flipIt = () => {
        if (fl.classList.contains('open')) return A.showCardModal(award);
        fl.classList.add('open'); $('#awardLbl', ov).classList.remove('hidden'); $('#awardTap', ov).classList.add('hidden');
        if (r === 'UR') { Snd.play('ur'); const f = document.createElement('div'); f.className = 'flash ur top'; document.body.appendChild(f); setTimeout(() => f.remove(), 1100); }
        else Snd.play(r === 'SR' ? 'rare' : 'flip');
        A.revealFx(fl, r, true);
      };
      fl.onclick = flipIt;
      setTimeout(() => { if (ov.isConnected && !fl.classList.contains('open')) flipIt(); }, A.fastAnim ? 50 : 2500);
    }
    const close = v => { ov.remove(); const mode = D && D.mode; if (mode === 'online') leaveOnline(); D = null; A.leaveGuard = null; A.lock = false; A.go(v || (mode === 'cpu' ? 'cpu' : 'online')); };
    $('#rAgain', ov).onclick = () => close();
    $('#rHome', ov).onclick = () => close('home');
  }

  // ---------------- online: lobby & duel ----------------
  A.presence = {};
  let lobby = null, pingT = null, waitingId = null;
  A.lobbyStart = function () {
    if (lobby || !isPlayer(A.me)) return;
    lobby = A.store.channel('lobby', onLobby);
    const ping = () => lobby && lobby.send({ t: 'hello', who: A.me, ts: Date.now(), inDuel: !!(D && D.mode === 'online') });
    ping(); pingT = setInterval(ping, 5000);
  };
  A.lobbyClose = function () { if (lobby) lobby.close(); lobby = null; clearInterval(pingT); };
  function onLobby(m) {
    if (!m || !m.t) return;
    if (m.t === 'hello') { const was = A.presence[m.who]; A.presence[m.who] = Date.now(); if (!was && A.view === 'online') A.render(); if (m.reply !== false && m.who !== A.me && !was) lobby.send({ t: 'hello', who: A.me, ts: Date.now(), reply: false }); return; }
    if (m.to !== A.me) return;
    if (m.t === 'challenge') {
      if (D && D.s && D.s.winner === null) { lobby.send({ t: 'decline', id: m.id, to: m.from, busy: true }); return; }
      if (m.proto !== E.PROTO) { lobby.send({ t: 'decline', id: m.id, to: m.from, ver: E.PROTO }); return versionWarn(m.from, m.proto); }
      Snd.play('fanfare');
      // v8: the invited player picks the starting LP (both sides)
      let life = E.onlineLife(A.settings);
      const opts = E.LIFE_OPTIONS.includes(life) ? E.LIFE_OPTIONS : E.LIFE_OPTIONS.concat([life]).sort((a, b) => a - b);
      const box = A.modal('<div class="center"><h2>📡 ' + fu(nameOf(m.from) + ' から たいせんの もうしこみ！') + '</h2>' +
        '<div class="lpick"><div class="small">❤️ ' + fu('はじめの ライフを えらんでね（ふたり とも おなじ）') + '</div><div class="lpbtns">' +
        opts.map(v => '<button class="btn lpb' + (v === life ? ' on' : '') + '" data-lp="' + v + '">' + v + '</button>').join('') + '</div></div>' +
        '<div class="row" style="justify-content:center"><button class="btn gold big" id="cAcc">' + fu('うける') + '</button><button class="btn big" id="cDec">' + fu('ことわる') + '</button></div></div>', { sticky: true });
      $$('[data-lp]', box).forEach(b => b.onclick = () => { life = +b.dataset.lp; $$('[data-lp]', box).forEach(x => x.classList.toggle('on', x === b)); Snd.play('tap'); });
      $('#cAcc', box).onclick = () => { A.closeModal(); acceptChallenge(m, life); };
      $('#cDec', box).onclick = () => { A.closeModal(); lobby.send({ t: 'decline', id: m.id, to: m.from }); };
    } else if (m.t === 'accept' && m.id === waitingId) {
      waitingId = null; A.closeModal();
      if (m.proto !== E.PROTO) return versionWarn(m.from, m.proto);
      hostStart(m);
    } else if (m.t === 'decline' && m.id === waitingId) {
      waitingId = null; A.closeModal();
      if (m.ver !== undefined && m.ver !== E.PROTO) return versionWarn(m.from, m.ver);
      A.toast(fu(m.busy ? 'あいては いま デュエル ちゅう' : 'ことわられちゃった'));
    } else if (m.t === 'cancel') { if ($('#modal #cAcc')) A.closeModal(); } // only the invitation popup (never a trap prompt)
  }
  // v12: the two devices run different versions of the app — the older one must reload before an online duel
  function versionWarn(who, theirs) {
    const mineNewer = !(theirs > E.PROTO);
    Snd.play('ng');
    const box = A.modal('<div class="center"><h3>🔄 ' + fu('アプリの バージョンが ちがうよ') + '</h3><p>' + fu(mineNewer
      ? nameOf(who) + ' の がめんを いちど とじて ひらきなおしてね（さいしんに なるよ）'
      : 'この がめんを さいしんに するよ') + '</p>' +
      (mineNewer ? '' : '<button class="btn gold big" id="vReload">' + fu('さいしんに する') + '</button>') +
      '<button class="btn" onclick="A.closeModal()">' + fu('とじる') + '</button></div>');
    const r = $('#vReload', box); if (r) r.onclick = () => location.reload();
  }
  A.V.online = function () {
    const p = A.me;
    if (!isPlayer(p)) return A.go('home');
    A.lobbyStart();
    const st = A.getState(p);
    const isOn = o => A.presence[o] && Date.now() - A.presence[o] < 15000;
    $('#app').innerHTML = '<h2>📡 ' + fu('つうしん たいせん') + '</h2>' +
      (A.store.mode === 'local' ? '<p class="dim small parent">ローカルモード：同じブラウザの別タブ同士で対戦テストできます。</p>' : '') +
      others(p).map(o => '<div class="panel goldline row opp"><span style="font-size:30px">' + ICON[o] + '</span><b class="grow" style="font-size:20px">' + esc(nameOf(o)) + '</b>' +
      '<span class="' + (isOn(o) ? 'gold' : 'dim') + '">' + fu(isOn(o) ? 'オンライン' : 'オフライン？') + '</span>' +
      '<button class="btn gold big" data-ch="' + o + '"' + (o === others(p)[0] ? ' id="chBtn"' : '') + '>' + fu('たいせんを もうしこむ') + '</button></div>').join('') +
      '<div class="panel">' + fu('つうしん せんせき') + '： ' + st.online.w + fu('かち') + ' / ' + st.online.l + fu('まけ') + '</div>' +
      '<p class="small dim">' + fu('おたがいに この がめんを ひらいてね。じぶんの デッキで たたかうよ。') + '</p>' +
      '<button class="btn" data-go="home">' + fu('もどる') + '</button>';
    $$('[data-ch]').forEach(b => b.onclick = () => {
      const o = b.dataset.ch;
      const errs = E.validateDeck(st.deck, A.ownedCards(p), A.settings, A.test && A.testAllCards);
      if (errs.length) { A.toast(fu('デッキを なおしてね')); return A.go('deck'); }
      waitingId = uid();
      lobby.send({ t: 'challenge', id: waitingId, from: p, to: o, proto: E.PROTO });
      const id = waitingId;
      const box = A.modal('<div class="center"><h3>' + fu('へんじを まってるよ…') + '</h3><button class="btn" id="wCancel">' + fu('やめる') + '</button></div>', { sticky: true });
      $('#wCancel', box).onclick = () => { lobby.send({ t: 'cancel', id, to: o }); waitingId = null; A.closeModal(); };
    });
  };
  function acceptChallenge(m, life) {
    const p = A.me, st = A.getState(p);
    const errs = E.validateDeck(st.deck, A.ownedCards(p), A.settings, A.test && A.testAllCards);
    if (errs.length) { lobby.send({ t: 'decline', id: m.id, to: m.from }); A.toast(fu('デッキを なおしてね')); return A.go('deck'); }
    D = { mode: 'online', host: false, me: 1, id: m.id, s: null, players: [m.from, p], recorded: false };
    D.ch = A.store.channel('duel-' + m.id, onDuelMsg);
    lobby.send({ t: 'accept', id: m.id, from: p, to: m.from, deck: st.deck, life: E.onlineLife(A.settings, life), proto: E.PROTO });
    D.syncT = setInterval(() => { if (D && !D.s && D.ch) D.ch.send({ t: 'sync' }); else if (D) clearInterval(D.syncT); }, 1200);
    A.go('duel');
  }
  function hostStart(m) {
    const p = A.me, S = A.settings, st = A.getState(p);
    const seed = (Math.random() * 2 ** 31) >>> 0;
    D = { mode: 'online', host: true, me: 0, id: m.id, players: [p, m.from], recorded: false,
      s: E.newDuel({ names: [nameOf(p), nameOf(m.from)], decks: [st.deck.slice(), (m.deck || []).filter(id => E.card(id))], life: E.onlineLife(S, m.life), hand: S.handStart, seed, first: seed % 2, manual: [!S.trapAuto, !S.trapAuto] }) };
    A.toast(fu(nameOf(m.from) + ' が ライフ ' + D.s.life0 + ' を えらんだよ！'));
    D.ch = A.store.channel('duel-' + m.id, onDuelMsg);
    setTimeout(() => D && D.ch && D.ch.send({ t: 'state', s: D.s, ev: [] }), 600);
    A.go('duel');
  }
  async function onDuelMsg(m) {
    if (!D || D.mode !== 'online' || !m) return;
    if (D.host) {
      if (m.t === 'sync') D.ch.send({ t: 'state', s: D.s, ev: [] });
      else if (m.t === 'tpshow') D.tpAck = m.n;
      else if (m.t === 'act' && E.actor(D.s) === 1 && D.s.winner === null) {
        if (!(await applyLocal(m.a))) D.ch.send({ t: 'state', s: D.s, ev: [] });
      } else if (m.t === 'surrender' && D.s.winner === null) { D.s = E.surrender(D.s, 1); D.ch.send({ t: 'state', s: D.s, ev: D.s.ev }); renderDuel(); finish(); }
      else if (m.t === 'bye' && D.s.winner === null) { D.s = E.surrender(D.s, 1); renderDuel(); finish(); }
    } else {
      if (m.t === 'state') {
        const first = !D.s;
        D.s = m.s; D.busy = false;
        if (first) { renderDuel(); return; }
        await animate(m.ev || []);
        if (D && D.s.winner !== null) finish();
      } else if (m.t === 'bye' && D.s && D.s.winner === null) { D.s = E.surrender(D.s, 0); renderDuel(); finish(); }
    }
  }
  function leaveOnline() {
    if (!D || D.mode !== 'online') return;
    if (D.ch) { const ch = D.ch; if (D.s && D.s.winner === null) ch.send({ t: 'bye' }); setTimeout(() => ch.close(), 400); }
    clearInterval(D.syncT);
  }
})();
