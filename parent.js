/* タスクカードバトル — parent menu (tasks, balance, points, profiles, test mode, data) */
(function () {
  'use strict';
  const E = window.Engine, A = window.A;
  const { esc, $, $$, today, nameOf, uid, clone } = A.util;
  const players = () => A.players();
  const ROLE_JA = { son: '子ども', dad: '父', mom: '母' };
  const WD = ['日', '月', '火', '水', '木', '金', '土'];

  A.V.parent = function (prm) {
    if (!A.parentAs) {
      if (A.me === 'dad' || A.me === 'mom') A.parentAs = A.me;
      else {
        $('#app').innerHTML = '<div class="panel parent center"><h2>親メニュー</h2><p class="dim">父か母のパスワードで入ります</p><div class="row" style="justify-content:center">' +
          ['dad', 'mom'].map(w => '<button class="btn gold big" data-pw="' + w + '">' + esc(nameOf(w)) + '</button>').join('') + '</div><div style="margin-top:12px"><button class="btn" data-go="home">もどる</button></div></div>';
        $$('[data-pw]').forEach(b => b.onclick = () => A.askPassword(b.dataset.pw, () => { A.parentAs = b.dataset.pw; A.render(); }, nameOf(b.dataset.pw) + '（親メニュー）'));
        return;
      }
    }
    const tab = prm.tab || 'tasks';
    const tabs = [['tasks', 'タスク'], ['special', 'スペシャルミッション'], ['balance', 'バランス'], ['cpu', 'CPUデッキ'], ['points', 'ポイント使用'], ['rate', 'きろく・ひょうか'], ['profiles', 'プロフィール'], ['test', 'テスト/シミュレーション'], ['data', 'セーブ/CSV']];
    $('#app').innerHTML = '<div class="parent"><div class="row"><h2 class="grow">⚙ 親メニュー <span class="small dim">（' + esc(nameOf(A.parentAs)) + '）</span></h2><button class="btn sm" id="pOut">閉じる</button></div>' +
      '<div class="tabs scroll" id="pTabs">' + tabs.map(t => '<button class="' + (t[0] === tab ? 'on' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>').join('') + '</div><div id="pBody"></div></div>';
    $$('[data-tab]').forEach(b => b.onclick = () => A.go('parent', { tab: b.dataset.tab, p: prm.p }));
    { const tb = $('#pTabs'), on = tb && $('.on', tb); if (on && tb.scrollWidth > tb.clientWidth) tb.scrollLeft = Math.max(0, on.offsetLeft - tb.offsetLeft - (tb.clientWidth - on.offsetWidth) / 2); }
    $('#pOut').onclick = () => { if (A.me === 'son') A.parentAs = null; A.go('home'); };
    ({ tasks, special, balance, cpu, points, rate, profiles, test, data })[tab](prm);
  };
  const body = () => $('#pBody');
  function playerTabs(prm, tab) {
    const p = prm.p && players().includes(prm.p) ? prm.p : 'son';
    return { p, html: '<div class="tabs sub">' + players().map(q => '<button class="' + (q === p ? 'on' : '') + '" data-pp="' + q + '">' + esc(nameOf(q)) + '</button>').join('') + '</div>', bind: () => $$('[data-pp]').forEach(b => b.onclick = () => A.go('parent', { tab, p: b.dataset.pp })) };
  }
  function canEditTasks(p) { return E.canEditTasks(A.parentAs, p); }

  // ---- tasks ----
  function tasks(prm) {
    const pt = playerTabs(prm, 'tasks'), p = pt.p;
    const doc = A.store.get('tasks:' + p) || { list: [] };
    const list = doc.list.filter(t => !t.special);
    const editable = canEditTasks(p);
    const sel = (v, cur) => v.map(([k, l]) => '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + l + '</option>').join('');
    const late = +A.settings.lateMult || 1;
    const card = (t, i) => '<div class="tcard" data-i="' + i + '" data-rep="' + esc(t.repeat || 'daily') + '">' +
      '<div class="field"><label>名前</label><input class="inp" data-k="name" value="' + esc(t.name) + '"></div>' +
      '<div class="tgrid"><div class="field"><label>繰り返し</label><select class="inp" data-k="repeat">' + sel([['daily', '毎日'], ['weekly', '曜日指定'], ['once', '1回のみ']], t.repeat || 'daily') + '</select></div>' +
      '<div class="field"><label>ポイント</label><input class="inp" data-k="pts" type="number" inputmode="numeric" min="0" max="100" value="' + t.pts + '"></div></div>' +
      '<div class="field only-weekly"><label>曜日</label><div class="wdays">' + WD.map((w, d) => '<label class="wd"><input type="checkbox" data-d="' + d + '"' + ((t.days || []).includes(d) ? ' checked' : '') + '><span>' + w + '</span></label>').join('') + '</div></div>' +
      '<div class="field only-once"><label>日付（1回のみ）</label><input class="inp" type="date" data-k="date" value="' + esc(t.date || '') + '"></div>' +
      '<div class="tgrid"><div class="field"><label>締切（任意）</label><input class="inp" type="time" data-k="deadline" value="' + esc(t.deadline || '') + '"></div>' +
      '<div class="field"><label>締切すぎ</label><div class="late">pt ×' + late + '<span class="small dim">（バランスで変更）</span></div></div></div>' +
      '<div class="tfoot"><label class="sw"><input type="checkbox" data-k="active"' + (t.active !== false ? ' checked' : '') + '><i></i><span>有効</span></label>' +
      '<button class="btn red sm" data-del="' + i + '">削除</button></div></div>';
    body().innerHTML = pt.html + '<div class="panel">' + (editable ? '' : '<p class="notice">' + (p !== 'son' ? ROLE_JA[p] + 'のタスクは' + ROLE_JA[p] + '本人だけが編集できます。' : '') + '閲覧のみ</p>') +
      '<p class="small dim">名前に漢字を使うときは <code>{宿題|しゅくだい}</code> のように書くと子ども画面でふりがなが付きます（ひらがなのままでもOK）。ポイントは1〜10推奨。</p>' +
      '<div class="tlist" id="tt">' + list.map(card).join('') + (list.length ? '' : '<p class="dim">タスクがありません</p>') + '</div>' +
      (editable ? '<div class="row" style="margin-top:12px"><button class="btn" id="addT">＋ 追加</button><button class="btn gold" id="saveT">保存</button></div>' : '') + '</div>';
    $$('#tt [data-k=repeat]').forEach(x => x.onchange = () => { x.closest('.tcard').dataset.rep = x.value; });
    pt.bind();
    if (!editable) { $$('#tt input, #tt select, #tt button').forEach(x => { x.disabled = true; }); return; }
    const read = () => $$('#tt .tcard[data-i]').map(tr => {
      const i = +tr.dataset.i, t = clone(list[i]);
      t.name = $('[data-k=name]', tr).value.trim(); t.pts = Math.max(0, parseInt($('[data-k=pts]', tr).value, 10) || 0);
      t.repeat = $('[data-k=repeat]', tr).value; t.days = $$('[data-d]', tr).filter(c => c.checked).map(c => +c.dataset.d);
      t.date = $('[data-k=date]', tr).value; t.deadline = $('[data-k=deadline]', tr).value; t.active = $('[data-k=active]', tr).checked;
      return t;
    });
    $('#addT').onclick = () => { list.splice(0, list.length, ...read()); list.push({ id: 't' + uid(), name: 'あたらしい タスク', pts: 1, repeat: 'daily', days: [], deadline: '', active: true }); saveList(p, list).then(() => tasks(prm)); };
    $$('[data-del]').forEach(b => b.onclick = () => { const cur = read(); cur.splice(+b.dataset.del, 1); saveList(p, cur).then(() => tasks(prm)); });
    $('#saveT').onclick = () => {
      const cur = read(); if (cur.some(t => !t.name)) return A.toast('名前が空のタスクがあります');
      const miss = cur.map(t => window.Furi.missing ? window.Furi.missing(t.name).join('') : '').filter(Boolean);
      saveList(p, cur).then(() => { A.toast('保存しました' + (miss.length ? '（ふりがな未設定の漢字: ' + esc(miss.join(' ')) + ' → {漢字|かんじ} で書くと子ども画面に読みが付きます）' : ''), miss.length ? 5000 : 2400); tasks(prm); });
    };
  }
  async function saveList(p, normals) {
    await A.store.mutate('tasks:' + p, d => { d.list = normals.concat((d.list || []).filter(t => t.special)); return d; }, { list: [] });
  }

  // ---- v7: approved tasks of the last 3 days; change the rating until the end of the next day ----
  function rate() {
    const by = A.parentAs, t = today(), days = [t, A.util.addDays(t, -1), A.util.addDays(t, -2)];
    const rows = [];
    players().filter(p => E.canApprove(by, p)).forEach(p => {
      const st = A.getState(p);
      days.forEach(d => (st.days[d] || []).forEach(e => rows.push(Object.assign({ date: d, player: p }, e))));
    });
    rows.sort((a, b) => (b.date + b.ts).localeCompare(a.date + a.ts));
    body().innerHTML = '<div class="panel" id="rateList"><h3>承認したタスクの評価を変える</h3>' +
      '<p class="small dim">てきとう −' + (+A.settings.adjMinus || 0) + ' / OK ±0 / とくに がんばった ＋' + (+A.settings.adjPlus || 0) + '。タスクの日の<b>翌日の終わりまで</b>変更できます（それ以降は 🔒）。差分は累計・ゲージに反映（マイナスもあり）。もらったパックは減りません。自分のタスクは変更できません。</p>' +
      (A.settings.adjOn === false ? '<p class="notice">がんばり調整がOFFです（バランス設定）</p>' : '') +
      (rows.length ? '<table class="tbl hist rr">' + rows.map(e => '<tr><td class="small dim">' + esc(e.date.slice(5)) + '</td><td>' + esc(nameOf(e.player)) + '：' + A.util.fu(e.name) + A.adjBadge(e) +
        ((e.adjHistory || []).length ? '<div class="small dim">変更 ' + e.adjHistory.map(h => esc(nameOf(h.by)) + ' ' + ({ '-1': '−', '0': '±0', '1': '＋' })[h.from] + '→' + ({ '-1': '−', '0': '±0', '1': '＋' })[h.to]).join(', ') + '</div>' : '') +
        '<div>' + A.rerateCtl(e.player, e, by) + '</div></td><td>' + e.pts + 'pt</td></tr>').join('') + '</table>' : '<p class="dim">最近3日の承認はありません</p>') + '</div>';
    A.bindRerate(body());
  }

  // ---- special missions ----
  function special(prm) {
    const pt = playerTabs(prm, 'special'), p = pt.p;
    const doc = A.store.get('tasks:' + p) || { list: [] };
    const sp = doc.list.filter(t => t.special).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const editable = canEditTasks(p);
    body().innerHTML = pt.html + '<div class="panel"><h3>スペシャルミッション（その日だけの特別タスク）</h3>' +
      (editable ? '<div class="spform"><div class="field sp-name"><label>名前</label><input class="inp" id="spN" placeholder="例：{大会|たいかい}で さいごまで がんばる"></div>' +
        '<div class="field"><label>日付</label><input class="inp" type="date" id="spD" value="' + today() + '"></div><div class="field"><label>ポイント</label><input class="inp" type="number" inputmode="numeric" id="spP" value="5"></div>' +
        '<button class="btn gold" id="spAdd">作成</button></div>' : '<p class="notice">閲覧のみ</p>') +
      '<div class="tlist" style="margin-top:12px">' + (sp.length ? sp.map(t => '<div class="tcard sitem"><div class="smeta"><span class="dim">' + esc(t.date) + '</span><b class="gold">' + t.pts + 'pt</b></div><div class="sname">' + A.util.fu(t.name) + '</div>' +
        (editable ? '<div class="tfoot"><span></span><button class="btn red sm" data-sd="' + esc(t.id) + '">削除</button></div>' : '') + '</div>').join('') : '<p class="dim">まだありません</p>') + '</div></div>';
    pt.bind();
    if (!editable) return;
    $('#spAdd').onclick = async () => {
      const name = $('#spN').value.trim(), date = $('#spD').value, pts = Math.max(0, parseInt($('#spP').value, 10) || 0);
      if (!name || !date) return A.toast('日付と名前を入れてください');
      await A.store.mutate('tasks:' + p, d => { d.list = d.list || []; d.list.push({ id: 'sp' + uid(), name, pts, special: true, date, active: true }); return d; }, { list: [] });
      A.toast('作成しました'); special(prm);
    };
    $$('[data-sd]').forEach(b => b.onclick = async () => { await A.store.mutate('tasks:' + p, d => { d.list = (d.list || []).filter(t => t.id !== b.dataset.sd); return d; }, { list: [] }); special(prm); });
  }

  // ---- balance ----
  const NUM_FIELDS = [
    ['gaugeMax', 'パックゲージ満タン量 (pt)'], ['allClearPacks', '全クリアボーナスのパック数'], ['streak3Days', '連続ブースト1：日数'], ['streak3Mult', '連続ブースト1：レア率倍率'],
    ['streak7Days', '連続ブースト2：日数'], ['streak7Mult', '連続ブースト2：レア率倍率'], ['openPerDay', '1日のパック開封上限'], ['packSize', '1パックの枚数'],
    ['life', 'ライフ（ステージ指定がない時）'], ['onlineLife', '通信対戦：ライフの初期選択（受ける人が4000〜16000から選ぶ）'], ['deckMin', 'デッキ最小枚数'], ['deckMax', 'デッキ最大枚数'], ['maxCopies', '同名カード上限'], ['handStart', '初期手札'],
    ['cpuPerDay', 'CPU戦 1日の回数上限'], ['winEvery', 'ごほうびカード：何勝ごと'], ['lateMult', '締め切り超過時のポイント倍率'],
    ['adjMinus', '承認時「てきとう」のマイナス (pt)'], ['adjPlus', '承認時「とくに がんばった」のプラス (pt)'],
  ];
  function balance() {
    const S = A.settings;
    body().innerHTML = '<div class="panel"><div class="bgrid">' + NUM_FIELDS.map(([k, l]) => '<div class="field"><label>' + l + '</label><input class="inp" type="number" step="any" data-n="' + k + '" value="' + S[k] + '"></div>').join('') +
      '<div class="field"><label>全クリアボーナス</label><label class="sw"><input type="checkbox" id="acb"' + (S.allClearBonus ? ' checked' : '') + '><i></i><span>ON</span></label></div>' +
      '<div class="field"><label>承認時の がんばり調整（−/OK/＋）</label><label class="sw"><input type="checkbox" id="adjOn"' + (S.adjOn !== false ? ' checked' : '') + '><i></i><span>ON</span></label></div>' +
      '<div class="field"><label>デュエル：トラップを じどうで はつどう</label><label class="sw"><input type="checkbox" id="trapAuto"' + (S.trapAuto ? ' checked' : '') + '><i></i><span>ON</span></label></div></div>' +
      '<p class="small dim">トラップ：OFF（初期）だと、ふせた罠の条件がそろった時に「はつどう する／しない」を本人が選びます（通信対戦は20秒で「しない」）。ONで以前の自動発動（条件を満たす最初の1枚）。CPUはいつもAIが判断。</p>' +
      '<p class="small dim">がんばり調整：承認時に「てきとう」「OK」「とくに がんばった」を選び、そのタスクのpt（締切倍率のあと）に足し引きします。0pt未満にはならず、累計ポイントは減りません。OFFだと承認ボタンはOKだけ。</p>' +
      '<h3>弾の解禁ライン（累計pt）とレア率（%）</h3><p class="small dim">その弾に該当レアのカードがなければ下位（なければ上位）のレアになります。連続ブースト中は R/SR/UR に倍率がかかり、N が残りになります。</p>' +
      '<div class="rlist">' + E.SERIES.map(s => '<div class="rcard"><div class="rhead"><b>第' + s + '弾</b><span class="small dim">合計 <b class="sum" data-sum="' + s + '"></b>%</span></div><div class="rgrid">' +
        '<div class="field"><label>解禁pt</label><input class="inp" type="number" inputmode="numeric" data-u="' + s + '" value="' + S.unlock[s] + '"></div>' +
        ['N', 'R', 'SR', 'UR'].map(r => '<div class="field"><label>' + r + '</label><input class="inp" type="number" inputmode="decimal" step="any" data-r="' + s + ':' + r + '" value="' + ((S.rates[s] || {})[r] || 0) + '"></div>').join('') + '</div></div>').join('') + '</div>' +
      '<h3>CPU戦のはじめのライフ（ステージ別・両者同じ）</h3><p class="small dim">後半はカードが強く一撃で決まりやすいので、ステージが進むほどライフを多くしています。テストモードのCPU戦も同じ値です。</p>' +
      '<div class="rgrid slgrid">' + (S.cpus || []).map((c, i) => '<div class="field"><label>' + (i + 1) + '面</label><input class="inp" type="number" inputmode="numeric" data-sl="' + i + '" value="' + E.stageLife(S, i) + '"></div>').join('') + '</div>' +
      '<div class="row" style="margin:6px 0 10px"><button class="btn sm" id="slReset">ライフを初期値にもどす</button></div>' +
      '<h3>CPU戦のごほうびカード：レア度</h3><p class="small dim">' + S.winEvery + '勝ごとにごほうびカード1枚（回数は従来どおり）。勝つたびに倒したステージの「つよさ」が内部スコアにたまり、ごほうび時に <b>平均つよさ＝スコア÷そのブロックの勝利数</b> が届いている一番上の帯のレア率で抽選します（ごほうびでスコアはリセット）。カードは「未所持のしょうりカード → 解禁済みの最新弾のカード」から選び、尽きたら重複OK。</p>' +
      '<div class="field"><label>ステージごとのつよさ（1面から順にカンマ区切り）</label><input class="inp" id="sw" value="' + esc((S.stageWeights || []).join(', ')) + '"></div>' +
      '<div class="rlist">' + (S.rewardBands || []).map((b, k) => '<div class="rcard"><div class="rhead"><b>帯' + (k + 1) + '</b><span class="small dim">合計 <b class="sum" data-bsum="' + k + '"></b>%</span></div><div class="rgrid">' +
        '<div class="field"><label>平均つよさ≧</label><input class="inp" type="number" step="any" inputmode="decimal" data-bm="' + k + '" value="' + (+b.min || 0) + '"></div>' +
        ['N', 'R', 'SR', 'UR'].map(r => '<div class="field"><label>' + r + '</label><input class="inp" type="number" inputmode="decimal" step="any" data-b="' + k + ':' + r + '" value="' + (+b[r] || 0) + '"></div>').join('') + '</div></div>').join('') + '</div>' +
      '<div class="row" style="margin-top:12px"><button class="btn gold" id="bSave">保存（即反映）</button><button class="btn red" id="bReset">初期値にもどす</button></div></div>';
    const sums = () => E.SERIES.forEach(s => { const t = ['N', 'R', 'SR', 'UR'].reduce((a, r) => a + (+$('[data-r="' + s + ':' + r + '"]').value || 0), 0); const c = $('[data-sum="' + s + '"]'); c.textContent = Math.round(t * 100) / 100; c.style.color = Math.abs(t - 100) < 0.01 ? '' : '#ff7d7d'; });
    $$('[data-r]').forEach(i => i.oninput = sums); sums();
    const bsums = () => (S.rewardBands || []).forEach((b, k) => { const t = ['N', 'R', 'SR', 'UR'].reduce((a, r) => a + (+$('[data-b="' + k + ':' + r + '"]').value || 0), 0); const c = $('[data-bsum="' + k + '"]'); c.textContent = Math.round(t * 100) / 100; c.style.color = Math.abs(t - 100) < 0.01 ? '' : '#ff7d7d'; });
    $$('[data-b]').forEach(i => i.oninput = bsums); bsums();
    $('#slReset').onclick = () => { const d = E.DEFAULT_SETTINGS.stageLife; $$('[data-sl]').forEach((x, i) => { x.value = d[i] !== undefined ? d[i] : A.settings.life; }); A.toast('初期値を入れました（保存で反映）'); };
    $('#bSave').onclick = async () => {
      const ns = clone(A.settings);
      for (const [k] of NUM_FIELDS) { const v = parseFloat($('[data-n="' + k + '"]').value); if (!isFinite(v) || v < 0) return A.toast(k + ' が不正です'); ns[k] = v; }
      ['gaugeMax', 'allClearPacks', 'openPerDay', 'packSize', 'life', 'onlineLife', 'deckMin', 'deckMax', 'maxCopies', 'handStart', 'cpuPerDay', 'winEvery', 'streak3Days', 'streak7Days', 'adjMinus', 'adjPlus'].forEach(k => { ns[k] = Math.round(ns[k]); });
      if (ns.gaugeMax < 1 || ns.packSize < 1 || ns.life < 1 || ns.winEvery < 1) return A.toast('ゲージ・枚数・ライフ・勝利数は1以上');
      if (ns.deckMin > ns.deckMax) return A.toast('デッキ最小 > 最大 になっています');
      ns.allClearBonus = $('#acb').checked;
      ns.adjOn = $('#adjOn').checked;
      ns.trapAuto = $('#trapAuto').checked;
      const sw = $('#sw').value.split(/[,、\s]+/).filter(Boolean).map(Number);
      if (!sw.length || sw.some(x => !isFinite(x) || x < 0)) return A.toast('ステージのつよさは0以上の数字をカンマ区切りで');
      ns.stageWeights = sw;
      const sl = $$('[data-sl]').map(x => Math.round(parseFloat(x.value)));
      if (sl.some(x => !isFinite(x) || x < 100)) return A.toast('ステージのライフは100以上の数字で');
      ns.stageLife = sl;
      ns.rewardBands = (S.rewardBands || []).map((b, k) => { const o = { min: Math.max(0, parseFloat($('[data-bm="' + k + '"]').value) || 0) }; ['N', 'R', 'SR', 'UR'].forEach(r => { o[r] = Math.max(0, parseFloat($('[data-b="' + k + ':' + r + '"]').value) || 0); }); return o; }).sort((a, b) => a.min - b.min);
      if (ns.rewardBands.some(b => !['N', 'R', 'SR', 'UR'].some(r => b[r] > 0))) return A.toast('レア率が全部0の帯があります');
      E.SERIES.forEach(s => { ns.unlock[s] = Math.max(0, parseInt($('[data-u="' + s + '"]').value, 10) || 0); ns.rates[s] = {}; ['N', 'R', 'SR', 'UR'].forEach(r => { ns.rates[s][r] = Math.max(0, parseFloat($('[data-r="' + s + ':' + r + '"]').value) || 0); }); });
      await A.store.put('settings', ns); A.settings = E.mergeSettings(ns); A.toast('保存しました'); balance();
    };
    $('#bReset').onclick = async () => { if (!(await A.confirm('バランス設定とCPUデッキを初期値にもどしますか？', 'もどす', 'やめる'))) return; await A.store.put('settings', E.defaultSettings()); A.settings = E.defaultSettings(); A.toast('初期値にもどしました'); balance(); };
  }

  // ---- CPU decks ----
  function cpu() {
    const S = A.settings;
    body().innerHTML = '<div class="panel"><h3>CPUデュエリスト（ステージ順）</h3><p class="small dim">JSON配列。各要素: {"id","name","ai":0〜100,"deck":[カードID…]}。ai はCPUのかしこさ（0=うっかり多め、100=ほぼ最善。目安: 序盤10〜30、中盤45〜75、終盤85〜100）。デッキ枚数は自由（15〜30推奨）。カードIDは図鑑の id（例 s1-01, s3-m2, s6-22）。</p>' +
      '<textarea class="inp" id="cj" style="min-height:360px">' + esc(JSON.stringify(S.cpus, null, 1)) + '</textarea>' +
      '<div class="row" style="margin-top:10px"><button class="btn gold" id="cSave">保存</button><button class="btn" id="cDef">初期CPUにもどす</button></div>' +
      '<h3>カードID一覧</h3><div class="small" style="max-height:240px;overflow:auto">' + E.allCards().map(c => esc(c.id) + ' ' + esc(c.name) + ' ' + c.rarity + (c.type === 'monster' ? ' ATK' + c.atk + '/DEF' + c.def : ' ' + c.type) + (c.pool === false ? '（パック外）' : '')).join('<br>') + '</div></div>';
    $('#cSave').onclick = async () => {
      let v;
      try { v = JSON.parse($('#cj').value); } catch (e) { return A.toast('JSONエラー: ' + esc(e.message)); }
      if (!Array.isArray(v) || !v.length) return A.toast('配列が必要です');
      for (const c of v) {
        if (!c.id || !c.name || !Array.isArray(c.deck) || !c.deck.length) return A.toast('id/name/deck が必要です');
        const bad = c.deck.filter(id => !E.card(id)); if (bad.length) return A.toast('不明なカードID: ' + esc(bad.join(',')));
        c.ai = E.aiLevel(c.ai === undefined ? 70 : c.ai);
      }
      const ns = clone(A.settings); ns.cpus = v; await A.store.put('settings', ns); A.settings = E.mergeSettings(ns); A.toast('保存しました');
    };
    $('#cDef').onclick = async () => { const ns = clone(A.settings); ns.cpus = clone(E.DEFAULT_CPUS); await A.store.put('settings', ns); A.settings = E.mergeSettings(ns); cpu(); };
  }

  // ---- points used ----
  function points(prm) {
    const pt = playerTabs(prm, 'points'), p = pt.p, st = A.getState(p);
    body().innerHTML = pt.html + '<div class="panel"><div class="stats s3"><div class="stat"><div class="k">累計</div><div class="v">' + st.cumulative + '</div></div><div class="stat"><div class="k">使用</div><div class="v">' + st.used + '</div></div><div class="stat"><div class="k">残高</div><div class="v gold">' + (st.cumulative - st.used) + '</div></div></div>' +
      '<h3>使ったポイントを記録</h3><div class="uform"><input class="inp" type="number" inputmode="numeric" id="uN" placeholder="pt"><input class="inp" id="uM" placeholder="メモ（例：ゲーム30分）"><button class="btn gold" id="uAdd">記録</button></div>' +
      '<div class="ulog">' + st.usedLog.slice().reverse().map(u => '<div class="urow"><span class="dim small">' + esc(u.date) + '</span><b class="gold">' + u.n + 'pt</b><span class="grow">' + esc(u.memo || '') + '</span><span class="dim small">' + esc(nameOf(u.by)) + '</span></div>').join('') + '</div>' +
      '<p class="small dim">累計ポイントはゲーム内で減りません。ここで記録した分が「残高＝累計−使用」に反映されます（マイナス値で取り消し可）。</p></div>';
    pt.bind();
    $('#uAdd').onclick = async () => {
      const n = parseInt($('#uN').value, 10); if (!n) return A.toast('ポイントを入れてください');
      const memo = $('#uM').value;
      await A.store.mutate('state:' + p, s => { s = A.fixState(s); s.used += n; s.usedLog.push({ date: today(), n, memo, by: A.parentAs, ts: new Date().toISOString() }); return s; }, A.newState());
      A.store.log('point_use', p, { n, memo, by: A.parentAs }); A.toast('記録しました'); points(prm);
    };
  }

  // ---- profiles ----
  function profiles() {
    const pr = A.store.get('profiles') || {};
    const momOn = players().includes('mom');
    body().innerHTML = '<div class="panel goldline" id="momPanel"><h3>' + esc(nameOf('mom')) + '（母）もプレイヤーにする</h3>' +
      '<label class="sw"><input type="checkbox" id="momPlayer"' + (momOn ? ' checked' : '') + '><i></i><span>' + (momOn ? 'ON：プレイヤーとして参加中' : 'OFF：承認・設定のみ') + '</span></label>' +
      '<p class="small dim">ONにすると母にも初期デッキ20枚・ゲージ・パック・CPU戦（1日' + A.settings.cpuPerDay + '回）・自分のタスクが用意されます。ログインは今の母のパスワードのまま（プレイヤーと親メニュー共通）。母のタスクは母本人が設定し、承認は父か子ども（自分では承認できません）。承認・設定の権限はそのままです。OFFに戻しても母のデータは消えず、次にONにすると続きから再開します。</p></div>' +
      '<div class="panel">' + ['son', 'dad', 'mom'].map(w => '<div class="prow"><b>' + (w === 'son' ? '子ども' : w === 'dad' ? '父' : '母') + '</b><input class="inp" data-nm="' + w + '" value="' + esc((pr[w] || {}).name || nameOf(w)) + '" aria-label="表示名">' +
      '<input class="inp" type="password" data-pw="' + w + '" placeholder="' + (w === 'son' ? '新しい4桁PIN' : '新しいパスワード') + '"' + (w === 'son' ? ' inputmode="numeric"' : '') + '></div>').join('') +
      '<p class="small dim">パスワード欄は変更するときだけ入力。父の変更は父本人、母の変更は母本人のみ。</p><button class="btn gold" id="prSave">保存</button></div>';
    $('#prSave').onclick = async () => {
      const np = clone(pr);
      for (const w of ['son', 'dad', 'mom']) {
        np[w] = np[w] || {};
        np[w].name = $('[data-nm="' + w + '"]').value.trim() || nameOf(w);
        const pw = $('[data-pw="' + w + '"]').value;
        if (pw) {
          if (w !== 'son' && w !== A.parentAs) return A.toast((w === 'dad' ? '父' : '母') + 'のパスワードは本人だけが変更できます');
          if (w === 'son' && !/^\d{4}$/.test(pw)) return A.toast('PINは数字4桁');
          if (w !== 'son' && pw.length < 4) return A.toast('パスワードは4文字以上');
          const salt = uid() + uid(); np[w].salt = salt; np[w].hash = await sha(salt + pw);
        }
      }
      await A.store.put('profiles', np); A.toast('保存しました'); profiles();
    };
    $('#momPlayer').onchange = async e => {
      const want = e.target.checked;
      e.target.checked = !want; // only flip after confirmation
      if (want) {
        const ok = await A.confirm('<b>' + esc(nameOf('mom')) + '</b> をプレイヤーにします。<br>ログインは<b>今の母のパスワードをそのまま</b>使います（プレイヤー用と親メニュー用で共通）。<br>確認のため次の画面で母のパスワードを入力してください。', '母のパスワードで確認', 'やめる');
        if (!ok) return;
        A.askPassword('mom', async () => {
          await E.setMomPlayer(A.store, true);
          A.store.log('mom_player', 'mom', { on: true, by: A.parentAs });
          A.toast(nameOf('mom') + ' がプレイヤーになりました'); A.render();
        }, nameOf('mom') + '（プレイヤー参加の確認）');
      } else {
        if (!(await A.confirm(esc(nameOf('mom')) + ' のプレイヤー機能をOFFにします。母のカード・ポイント・タスク・記録は消えずに保存され、ONに戻すと続きから使えます。', 'OFFにする', 'やめる'))) return;
        await E.setMomPlayer(A.store, false);
        A.store.log('mom_player', 'mom', { on: false, by: A.parentAs });
        A.tradeDraft = null; A.deckEdit = null;
        A.toast('OFFにしました（データは保存されています）'); A.render();
      }
    };
  }
  async function sha(s) {
    if (window.crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); }
    throw new Error('この環境ではパスワード変更にHTTPSが必要です');
  }

  // ---- test mode & simulation ----
  function test() {
    let h = '<div class="panel">';
    if (!A.test) {
      h += '<h3>テストモード</h3><p>本番データとは完全に別（この端末の localStorage 内サンドボックス、DB不使用）。プロフィール・設定・タスクは本番からコピーして開始します。</p>' +
        '<div class="row"><button class="btn gold" id="tIn">テストモードに入る</button><button class="btn" id="tInFresh">サンドボックスを作り直して入る</button></div>';
    } else {
      h += '<h3>テストモード中</h3><div class="row"><button class="btn red" id="tOut">テストモードを終了</button><button class="btn" id="tReset">サンドボックスを作り直す</button></div>' +
        '<h3>ポイント付与（承認と同じ扱い：累計・ゲージ・パック）</h3><div class="row"><select class="inp" id="tP" style="max-width:140px">' + players().map(p => '<option value="' + p + '">' + esc(nameOf(p)) + '</option>').join('') + '</select><input class="inp" type="number" id="tN" value="50" style="width:100px"><button class="btn" id="tGive">pt付与</button><button class="btn" id="tPack">パック+10</button><button class="btn" id="tCpu">CPU回数リセット</button></div>' +
        '<h3>全カード所持（デッキ自由）</h3><label><input type="checkbox" id="tAll"' + (A.testAllCards ? ' checked' : '') + '> 全カード3枚ずつ持っている扱い（パック開封し放題・CPU戦無制限はテストモードで常時ON）</label>' +
        '<h3>日付</h3><div class="row"><span>現在のテスト日付: <b>' + today() + '</b></span><button class="btn sm" data-day="-1">−1日</button><button class="btn sm" data-day="1">＋1日</button><button class="btn sm" data-day="0">今日に戻す</button></div>';
    }
    h += '</div><div class="panel"><h3>N日シミュレーション（現在のバランス設定で計算）</h3><div class="row"><label>日数 <input class="inp" type="number" id="sD" value="90" style="width:90px"></label><label>1日のpt <input class="inp" type="number" id="sP" value="10" style="width:90px"></label><label><input type="checkbox" id="sA" checked> 毎日全クリア</label><button class="btn gold" id="sGo">計算</button></div><div id="sOut"></div></div>';
    body().innerHTML = h;
    $('#sGo').onclick = () => {
      const r = E.simulate({ settings: A.settings, days: Math.min(3650, parseInt($('#sD').value, 10) || 30), ptsPerDay: parseFloat($('#sP').value) || 0, allClear: $('#sA').checked, seed: Date.now() % 100000 });
      $('#sOut').innerHTML = '<div class="stats" style="margin-top:10px">' +
        [['累計pt', r.cumulative], ['獲得パック', r.packsEarned], ['開封済み', r.packsOpened], ['未開封ストック', r.packsStock], ['解禁弾', r.unlocked.join(',')], ['所持種類', r.distinct + '/' + E.allCards().filter(E.inPool).length], ['総枚数', r.total], ['デッキ強さ(上位20体ATK平均)', r.deckAtk]].map(x => '<div class="stat"><div class="k">' + x[0] + '</div><div class="v" style="font-size:20px">' + x[1] + '</div></div>').join('') + '</div>' +
        '<p class="small">弾の解禁日: ' + Object.keys(r.unlockDay).map(s => '第' + s + '弾=' + r.unlockDay[s] + '日目').join('、') + '　/ 引いたレア: N' + r.rarity.N + ' R' + r.rarity.R + ' SR' + r.rarity.SR + ' UR' + r.rarity.UR + '</p>' +
        '<div class="tscroll">' + '<table class="tbl"><tr><th>日</th><th>累計</th><th>最新弾</th><th>開封</th><th>ストック</th><th>デッキ強さ</th></tr>' + r.timeline.map(t => '<tr><td>' + t.day + '</td><td>' + t.cumulative + '</td><td>' + t.latest + '</td><td>' + t.packsOpened + '</td><td>' + t.stock + '</td><td>' + t.deckAtk + '</td></tr>').join('') + '</table>' + '</div>' +
        '<p class="small dim">参考: 初期デッキの強さ ≈ ' + E.deckStrength(countOf(E.starterDeck()), A.settings) + '、CPU各ステージのデッキ強さ: ' + (A.settings.cpus || []).map((c, i) => (i + 1) + ':' + E.deckStrength(countOf(c.deck), A.settings)).join(' ') + '</p>';
    };
    if (!A.test) {
      $('#tIn').onclick = () => enterTest(false);
      $('#tInFresh').onclick = () => enterTest(true);
      return;
    }
    $('#tOut').onclick = () => { sessionStorage.removeItem('tcb:test'); sessionStorage.removeItem('tcb:dayOffset'); sessionStorage.removeItem('tcb:allCards'); location.reload(); };
    $('#tReset').onclick = async () => { if (await A.confirm('テスト用データを作り直しますか？（本番には影響しません）', '作り直す', 'やめる')) { const src = snapshot(A.store); A.store.wipeLocal(); await seedSandbox(A.store, src); location.reload(); } };
    $('#tGive').onclick = async () => {
      const p = $('#tP').value, n = parseInt($('#tN').value, 10) || 0, S = A.settings;
      await A.store.mutate('state:' + p, st => { st = A.fixState(st); st.cumulative += n; st.gauge += n; while (st.gauge >= S.gaugeMax) { st.gauge -= S.gaugeMax; st.packs++; } return st; }, A.newState());
      A.toast(nameOf(p) + ' に ' + n + 'pt'); 
    };
    $('#tPack').onclick = async () => { const p = $('#tP').value; await A.store.mutate('state:' + p, st => { st = A.fixState(st); st.packs += 10; return st; }, A.newState()); A.toast('パック+10'); };
    $('#tCpu').onclick = async () => { for (const p of players()) await A.store.mutate('state:' + p, st => { st = A.fixState(st); st.cpuToday = { date: '', count: 0 }; st.openedToday = { date: '', count: 0 }; return st; }, A.newState()); A.toast('リセットしました'); };
    $('#tAll').onchange = e => { sessionStorage.setItem('tcb:allCards', e.target.checked ? '1' : '0'); A.testAllCards = e.target.checked; A.deckEdit = null; };
    $$('[data-day]').forEach(b => b.onclick = () => { const d = +b.dataset.day; A.dayOffset = d === 0 ? 0 : A.dayOffset + d; sessionStorage.setItem('tcb:dayOffset', A.dayOffset); A.render(); test(); });
  }
  function countOf(deck) { const o = {}; (deck || []).forEach(id => { o[id] = (o[id] || 0) + 1; }); return o; }
  // profiles/settings/tasks are copied from the source store; every player (incl. mom when ON) starts fresh
  function snapshot(store) {
    const o = { prof: store.get('profiles'), set: store.get('settings'), tasks: {} };
    E.ROLES.forEach(r => { o.tasks[r] = store.get('tasks:' + r); });
    return o;
  }
  async function seedSandbox(store, src) {
    if (src.prof) await store.put('profiles', src.prof);
    await store.put('settings', src.set || E.defaultSettings());
    for (const r of E.playersOf(src.prof)) {
      await store.put('tasks:' + r, src.tasks[r] || A.defaultTasks(r));
      await store.put('state:' + r, A.newState());
    }
    await store.put('pending', { items: [] });
  }
  async function enterTest(fresh) {
    const sb = window.makeStore({ prefix: 'tcb-test:', remote: null });
    await sb.init();
    if (fresh || !sb.get('profiles')) { sb.wipeLocal(); await seedSandbox(sb, snapshot(A.store)); }
    else { // keep the sandbox's roles in step with prod (e.g. mom switched to player after the sandbox was made)
      const prof = A.store.get('profiles'); if (prof) await sb.put('profiles', prof);
      for (const r of E.playersOf(prof)) {
        if (!sb.get('state:' + r)) await sb.put('state:' + r, A.newState());
        if (!sb.get('tasks:' + r)) await sb.put('tasks:' + r, A.store.get('tasks:' + r) || A.defaultTasks(r));
      }
    }
    localStorage.setItem('tcb-test:me', JSON.stringify({ who: A.me, ts: Date.now() }));
    sessionStorage.setItem('tcb:test', '1');
    location.reload();
  }

  // ---- data ----
  function data() {
    body().innerHTML = '<div class="panel"><h3>セーブの書き出し / 読み込み</h3><p class="small dim">全データ（docs 全部＋ログ）を JSON で保存します。読み込むと現在のデータを上書きします。モード: <b>' + (A.test ? 'テスト' : A.store.mode === 'remote' ? 'Supabase' : 'ローカル') + '</b>' + (A.store.mode === 'remote' ? '　送信待ち: ' + A.store.pending() + '件　' + (A.store.online ? 'オンライン' : 'オフライン') : '') + '</p>' +
      '<div class="row"><button class="btn gold" id="dExp">JSON 書き出し</button><label class="btn">JSON 読み込み<input type="file" id="dImp" accept="application/json,.json" style="display:none"></label></div>' +
      '<h3>記録 CSV（プレイヤー全員分）</h3><div class="row"><input class="inp" type="date" id="cf" style="max-width:180px"><span>〜</span><input class="inp" type="date" id="ct" style="max-width:180px"><button class="btn" id="dCsv">CSV 出力</button></div>' +
      '<h3>この端末</h3><div class="row"><button class="btn" data-act="switch">ログアウト（利用者切替）</button></div></div>';
    $('#dExp').onclick = async () => { const d = await A.store.exportAll(); A.download('task-card-battle-' + (A.test ? 'TEST-' : '') + today() + '.json', JSON.stringify(d, null, 1)); };
    $('#dImp').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      let d; try { d = JSON.parse(await f.text()); } catch (x) { return A.toast('ファイルが読めません'); }
      if (!d || d.app !== 'task-card-battle' || !d.docs) return A.toast('このアプリのセーブファイルではありません');
      if (!(await A.confirm('現在のデータを ' + esc(d.exportedAt || '') + ' のセーブで上書きします。よろしいですか？', '上書きする', 'やめる'))) return;
      await A.store.importAll(d); A.toast('読み込みました'); setTimeout(() => location.reload(), 600);
    };
    $('#dCsv').onclick = () => A.download('task-records-' + today() + '.csv', A.csvFor(players(), $('#cf').value, $('#ct').value), 'text/csv');
  }
})();
