/* MoneyBos — tampilan tabungan & self reward */
(function () {
  'use strict';
  const MM = window.MM, S = MM.S, V = MM.V, H = MM.H, IN = MM.IN, esc = MM.esc, rp = MM.rp, icon = MM.icon;
  const { sec, empty, row, done, walletSelect, emojiGrid } = MM.ui;

  const SICONS = ['🐷', '💰', '🛟', '✈️', '🏠', '🎓', '💍', '🚗', '📱', '💻', '👟', '🎮', '🎧', '📷', '🎫', '👜', '⌚', '🚲', '🏖️', '🎁'];
  const RITME = [['daily', 'Harian'], ['weekly', 'Mingguan'], ['monthly', 'Bulanan']];
  const isOpen = (g) => g.status === 'active' || g.status === 'reached';
  const pctNum = (p) => Math.floor(p * 100);
  const bar = (p) => '<div class="prog ok"><i style="width:' + (p * 100).toFixed(1) + '%"></i></div>';
  const sortByPct = (list) => list.map((g) => ({ g, p: MM.progressOf(g).pct })).sort((a, b) => b.p - a.p).map((x) => x.g);
  const firstWallet = (id) => { const ws = MM.activeWallets(); return ws.some((w) => w.id === id) ? id : (ws[0] || {}).id; };

  const STATE = { locked: '🔒 Terkunci', near: '🎯 Hampir', open: '🎁 Terbuka', claimed: '✅ Dinikmati' };
  const SARAN = { minStreak: 4, coolingDays: 7 };

  /* ---------- kartu & halaman ---------- */
  function goalCard(g) {
    const p = MM.progressOf(g), streak = MM.streakOf(g.id).current;
    const claimed = !!g.claimedAt;
    let info = claimed ? 'Dinikmati ' + new Date(g.claimedAt).toLocaleDateString('id-ID') + ' · ' + rp(g.target)
      : p.remaining ? 'Sisa ' + rp(p.remaining) : 'Tercapai 🎉';
    if (g.kind === 'reward' && isOpen(g)) info = STATE[MM.rewardState(g)] + ' · ' + info;
    return '<button class="bud" data-act="goal-open" data-id="' + esc(g.id) + '"><div class="bud-t"><span>' + esc(g.icon) + ' <b class="g-name">' + esc(g.name) + '</b></span>' +
      '<b class="ok">' + (claimed ? '✅' : pctNum(p.pct) + '%') + '</b></div>' + (claimed ? '' : bar(p.pct)) +
      '<small>' + info + (streak && isOpen(g) ? ' · 🔥 ' + streak : '') + '</small></button>';
  }
  const cards = (list) => '<div class="card">' + list.map(goalCard).join('') + '</div>';

  MM.goalsHome = () => {
    const list = sortByPct(S.goals.filter(isOpen)).slice(0, 3);
    return sec('Tabungan & Reward', 'Semua', '#/goals') + (list.length ? cards(list)
      : '<button class="notice soft full" data-act="goal-new" data-k="reward"><span>🎁</span><span><b>Mau beli sesuatu? Jadikan Self Reward</b><small>Tabung dulu, raih, baru nikmati.</small></span>' + icon('next') + '</button>');
  };

  const badgeRow = () => '<div class="badges">' + MM.badges().map((b) => '<div class="badge' + (b.earned ? ' on' : '') + '"><span>' + b.icon + '</span><b>' + esc(b.name) + '</b><small>' +
    (b.earned ? 'Didapat ✓' : esc(b.need)) + '</small></div>').join('') + '</div>';
  function vGoals() {
    const tab = V.goalTab || 'reward', mine = S.goals.filter((g) => g.kind === tab);
    const open = sortByPct(mine.filter(isOpen)), arch = mine.filter((g) => g.status === 'archived' && !g.claimedAt);
    const got = mine.filter((g) => g.claimedAt).sort((a, b) => b.claimedAt - a.claimedAt);
    let h = '<div class="seg">' + [['reward', 'Reward'], ['saving', 'Tabungan']].map(([k, l]) => '<button class="' + (tab === k ? 'on' : '') + '" data-act="goal-tab" data-k="' + k + '">' + l + '</button>').join('') + '</div>';
    h = badgeRow() + h;
    h += open.length ? cards(open) : empty(tab === 'reward' ? '🎁' : '🐷', tab === 'reward' ? 'Belum ada reward. Pengen beli apa? Yuk tabung dulu!' : 'Belum ada tabungan. Mulai dari yang kecil aja!');
    h += '<button class="btn primary full" data-act="goal-new" data-k="' + tab + '">＋ ' + (tab === 'reward' ? 'Self Reward Baru' : 'Tabungan Baru') + '</button>';
    if (got.length) h += sec('Reward yang Sudah Diraih 🏆') + cards(got);
    if (arch.length) h += sec('Diarsipkan') + '<div class="faded">' + cards(arch) + '</div>';
    return h;
  }

  function entryRow(e) {
    const w = MM.wallet(e.walletId), dep = e.type === 'deposit';
    return '<div class="tx"><span class="tx-ic">' + (e.moved ? '🔁' : dep ? '⬇️' : '⬆️') + '</span><span class="tx-b"><b>' + (dep ? 'Setor' : 'Tarik') + '</b><small>' +
      esc(MM.dayLabel(e.date) + ' · ' + (w ? w.name : '?') + (e.note ? ' · ' + e.note : '')) + '</small></span><span class="tx-a ' + (dep ? 'in' : 'out') + '">' + (dep ? '+' : '-') + rp(e.amount) + '</span></div>';
  }
  function planText(g) {
    const s = MM.suggestion(g), eta = MM.eta(g), lines = [];
    if (s) lines.push('Nabung <b>' + rp(s.perPeriod) + '/' + MM.PERIOD[g.cadence] + '</b> biar tercapai ' + MM.dayLabel(g.deadline));
    if (eta) lines.push('Perkiraan tercapai: <b>' + MM.dayLabel(eta) + '</b>');
    return lines.map((l) => '<p class="hint center">' + l + '</p>').join('');
  }
  function rewardBlock(g) {
    const open = isOpen(g), conds = open ? MM.conditionsOf(g) : [], ready = open && MM.rewardState(g) === 'open';
    let h = '';
    if (g.note) h += '<p class="hint center">“' + esc(g.note) + '”</p>';
    if (g.link && MM.isLink(g.link)) h += '<p class="center"><a class="link" href="' + esc(g.link) + '" target="_blank" rel="noopener noreferrer">Lihat barangnya ↗</a></p>';
    if (open) {
      h += sec('Syarat · ' + STATE[MM.rewardState(g)]) + '<div class="card">' + conds.map((c) => '<div class="row"><span class="row-ic">' + (c.ok ? '✅' : '⏳') + '</span><span class="row-t">' + esc(c.label) +
        '<small>' + esc(c.detail) + '</small></span></div>').join('') + '</div>' +
        '<button class="btn primary full big" data-act="reward-claim" data-id="' + esc(g.id) + '"' + (ready ? '' : ' disabled') + '>Beli Sekarang 🎉</button>';
    }
    if (g.claimTxId) h += '<button class="btn ghost full" data-act="tx-edit" data-id="' + esc(g.claimTxId) + '">Lihat transaksi pembelian</button>';
    return h;
  }
  function vGoalDetail() {
    const g = MM.goal(V.goalId);
    if (!g || g.status === 'cancelled') { setTimeout(() => location.replace('#/goals'), 0); return ''; }
    const p = MM.progressOf(g), st = MM.streakOf(g.id), claimed = !!g.claimedAt;
    const entries = S.goalEntries.filter((e) => e.goalId === g.id).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
    const btn = (act, label, cls, extra) => '<button class="btn ' + cls + ' full" data-act="' + act + '" data-id="' + esc(g.id) + '"' + (extra || '') + '>' + label + '</button>';
    let h = '<div class="card dhead"><div class="di">' + esc(g.icon) + '</div><h2>' + esc(g.name) + '</h2><b class="in">' + (claimed ? rp(g.target) : rp(p.saved)) + '</b>' +
      '<small>' + (claimed ? 'Sudah dinikmati ✅' : 'dari ' + rp(g.target) + ' · ' + pctNum(p.pct) + '%') + '</small>' + (claimed ? '' : bar(p.pct)) +
      (isOpen(g) ? '<small>🔥 Streak ' + st.current + ' ' + MM.PERIOD[g.cadence] + ' · terbaik ' + st.best + '</small>' : '') + '</div>';
    if (g.kind === 'reward') h += rewardBlock(g);
    if (isOpen(g)) {
      h += planText(g) + '<div class="grid2">' + btn('goal-money', 'Setor', 'primary', ' data-k="deposit"') + btn('goal-money', 'Tarik', 'ghost', ' data-k="withdraw"') + '</div>';
      if (g.kind === 'saving' && g.status === 'reached') h += '<p class="hint center">Target tercapai! Tarik uangnya saat mau dipakai, lalu arsipkan.</p>';
    }
    if (entries.length) h += sec('Riwayat Setor & Tarik') + '<div class="card">' + entries.map(entryRow).join('') + '</div>';
    if (isOpen(g)) h += btn('goal-edit', 'Ubah', 'ghost') + btn('goal-cancel', 'Batalkan', 'ghost danger-t');
    if (g.status !== 'archived' && p.saved === 0 && entries.length) h += btn('goal-archive', 'Arsipkan', 'ghost');
    return h;
  }
  Object.assign(MM.ROUTES, {
    goals: { tab: 'more', title: 'Tabungan & Reward', back: 1, view: vGoals },
    goaldetail: { tab: 'more', title: 'Detail Tabungan', back: 1, parent: 'goals', view: vGoalDetail }
  });

  /* ---------- perayaan ---------- */
  MM.celebrate = (title, msg) => {
    const bits = Array.from({ length: 24 }, (_, i) => '<i style="left:' + ((i * 41) % 100) + '%;animation-delay:' + (i % 8) * 0.12 + 's"></i>').join('');
    MM.openSheet(MM.sheetHead('Selamat! 🎉') + '<div class="confetti" aria-hidden="true">' + bits + '</div><div class="empty"><span>🏆</span><p><b>' + esc(title) + '</b><br>' + esc(msg) + '</p></div>' +
      '<button class="btn primary full big" data-act="sheet-close">Mantap!</button>');
  };
  /* Dipanggil setelah dana tabungan berubah: render, lalu rayakan atau tampilkan toast. */
  const stateOf = (g) => (g && g.kind === 'reward' && isOpen(g) ? MM.rewardState(g) : null);
  MM.snapshot = (goalId) => { const g = MM.goal(goalId); return { status: g && g.status, state: stateOf(g) }; };
  /* Toast badge baru menggantikan toast biasa. */
  const announce = async (msg) => {
    const fresh = await MM.syncBadges();
    if (fresh.length) MM.toast('Badge baru: ' + fresh.map((b) => b.icon + ' ' + b.name).join(', ') + '!');
    else if (msg) MM.toast(msg);
  };
  MM.afterMoney = async (goalId, before, msg) => {
    const g = MM.goal(goalId);
    done('');
    if (stateOf(g) === 'open' && before.state !== 'open') MM.celebrate('Reward terbuka! 🎁', g.name + ' sudah bisa kamu nikmati.' + (g.note ? ' “' + g.note + '”' : ''));
    else if (g.status === 'reached' && before.status !== 'reached') MM.celebrate(g.name + ' tercapai!', 'Target ' + rp(g.target) + ' sudah penuh. Kerja bagus!');
    else return announce(msg);
    await announce('');
  };

  /* ---------- sheet: buat/ubah ---------- */
  MM.goalSheet = (g, kind) => {
    V.gd = g ? Object.assign({}, g, { rules: Object.assign({}, g.rules), walletId: firstWallet(g.walletId) })
      : { id: MM.uid(), kind, name: '', icon: kind === 'reward' ? '🎁' : '🐷', target: 0, deadline: '', cadence: 'weekly', walletId: firstWallet(V.lastWallet), rules: {}, note: '', link: '' };
    MM.openSheet(goalForm(!g));
  };
  function ruleRow(k, title, sub) {
    const on = !!(V.gd.rules[k] || V.gd.rules[k] === 0);
    return row('reward-rule', '', k === 'minStreak' ? '🔥' : k === 'budgetSafe' ? '🎯' : '⏳', title, sub, '<span class="sw' + (on ? ' on' : '') + '"><i></i></span>')
      .replace('data-act="reward-rule"', 'data-act="reward-rule" data-k="' + k + '" aria-pressed="' + on + '"') +
      (on && k !== 'budgetSafe' ? '<div class="rule-n"><input class="inp" inputmode="numeric" data-in="gd-rule" data-k="' + k + '" value="' + (V.gd.rules[k] || '') + '" aria-label="' + title + '"><span>' +
        (k === 'minStreak' ? 'periode berturut-turut' : 'hari sejak dibuat') + '</span></div>' : '');
  }
  const rewardFields = () => '<label class="lbl">Link barang (opsional)</label><input class="inp" type="url" data-in="gd-link" maxlength="300" placeholder="https://" value="' + esc(V.gd.link || '') + '">' +
    '<label class="lbl">Kenapa kamu pantas dapat ini? (opsional)</label><input class="inp" data-in="gd-note" maxlength="200" placeholder="mis. Udah rajin olahraga sebulan" value="' + esc(V.gd.note || '') + '">' +
    '<label class="lbl">Syarat tambahan (boleh dikosongkan)</label><div class="card">' +
    ruleRow('minStreak', 'Streak nabung', 'Setor tanpa putus') + ruleRow('budgetSafe', 'Budget aman', 'Tak ada budget yang jebol') + ruleRow('coolingDays', 'Masa tunggu', 'Tahan dulu, biar gak impulsif') + '</div>' +
    '<p class="hint">Syarat utama selalu aktif: tabungannya harus penuh.</p>';
  function goalForm(isNew) {
    const d = V.gd, reward = d.kind === 'reward';
    return MM.sheetHead((isNew ? '' : 'Ubah ') + (reward ? 'Self Reward' : 'Tabungan') + (isNew ? ' Baru' : '')) +
      '<label class="lbl">' + (reward ? 'Mau beli / lakukan apa?' : 'Nama tabungan') + '</label><input class="inp" data-in="gd-name" maxlength="40" placeholder="' + (reward ? 'mis. Sepatu lari' : 'mis. Dana Darurat') + '" value="' + esc(d.name) + '">' +
      '<label class="lbl">Ikon</label>' + emojiGrid('gd', SICONS, d.icon) +
      '<label class="lbl">' + (reward ? 'Harga' : 'Target nominal') + '</label><div class="amt big"><span>Rp</span><input inputmode="numeric" autocomplete="off" placeholder="0" data-in="amt" data-k="gd" value="' + (d.target ? MM.num(d.target) : '') + '" aria-label="Target"></div>' +
      '<div class="grid2"><div><label class="lbl">Tenggat (opsional)</label><input class="inp" type="date" data-in="gd-deadline" value="' + esc(d.deadline || '') + '"></div>' +
      '<div><label class="lbl">Ritme nabung</label><select class="inp" data-in="gd-cadence">' + RITME.map(([k, l]) => '<option value="' + k + '"' + (d.cadence === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div></div>' +
      '<label class="lbl">Dompet sumber</label>' + walletSelect('gd-wallet', d.walletId) +
      (reward ? rewardFields() : '') +
      '<button class="btn primary full big" data-act="goal-save">Simpan</button>';
  }
  const addSheet = () => MM.openSheet(MM.sheetHead('Mau bikin apa?') + '<div class="card">' +
    row('goal-new', '', '🎁', 'Self Reward baru', 'Barang atau pengalaman yang kamu pengen').replace('data-act="goal-new"', 'data-act="goal-new" data-k="reward"') +
    row('goal-new', '', '🐷', 'Tabungan biasa', 'Dana darurat, modal, dan lainnya').replace('data-act="goal-new"', 'data-act="goal-new" data-k="saving"') + '</div>');

  /* ---------- aksi ---------- */
  H['goal-tab'] = (el) => { V.goalTab = el.dataset.k; MM.render(); };
  H['goal-add'] = addSheet;
  H['goal-new'] = (el) => (MM.activeWallets().length ? MM.goalSheet(null, el.dataset.k) : MM.toast('Tambahkan dompet terlebih dahulu'));
  H['goal-open'] = (el) => { V.goalId = el.dataset.id; location.hash = '#/goaldetail'; };
  H['goal-edit'] = (el) => { const g = MM.goal(el.dataset.id); if (g) MM.goalSheet(g, g.kind); };
  H['reward-rule'] = (el) => {
    const k = el.dataset.k, r = V.gd.rules;
    if (r[k] !== undefined) delete r[k]; else r[k] = SARAN[k] || true;
    MM.setSheet(goalForm(!MM.goal(V.gd.id)));
  };
  H['reward-claim'] = async (el) => {
    const g = MM.goal(el.dataset.id);
    if (!g || saving) return;
    saving = true;
    try {
      if (!(await MM.confirm({ title: 'Beli sekarang?', msg: rp(g.target) + ' diambil dari tabungan "' + g.name + '" dan dicatat sebagai Self Reward.', ok: 'Beli 🎉' }))) return;
      const err = await MM.claimReward(g.id);
      if (err) return MM.toast(err);
      done('');
      MM.celebrate('Selamat menikmati ' + g.name + '!', g.note ? '“' + g.note + '” Kamu berhasil.' : 'Kamu nabung dulu, baru menikmati. Keren!');
      await announce('');
    } finally { saving = false; }
  };
  H['goal-save'] = async () => {
    if (Object.values(V.gd.rules || {}).some((v) => !v)) return MM.toast('Isi angka syaratnya, atau matikan');
    const isNew = !MM.goal(V.gd.id), r = await MM.saveGoal(V.gd);
    if (r.error) return MM.toast(r.error);
    V.goalId = r.id; V.goalTab = MM.goal(r.id).kind;
    done('');
    await announce(isNew ? 'Siap! Yuk mulai nabung 💪' : 'Perubahan disimpan');
    if (isNew && location.hash !== '#/goaldetail') location.hash = '#/goaldetail';
  };

  H['goal-money'] = (el) => {
    const g = MM.goal(el.dataset.id), type = el.dataset.k;
    if (!g) return;
    V.ge = { id: MM.uid(), goalId: g.id, type, amount: 0, walletId: firstWallet(g.walletId), date: MM.today(), note: '' };
    const s = type === 'deposit' && MM.suggestion(g);
    MM.openSheet(MM.sheetHead((type === 'deposit' ? 'Setor ke ' : 'Tarik dari ') + g.name) +
      '<div class="amt big"><span>Rp</span><input id="f-ge" inputmode="numeric" autocomplete="off" placeholder="0" data-in="amt" data-k="ge" aria-label="Nominal"></div>' +
      '<p class="hint">' + (s ? 'Saran: ' + rp(s.perPeriod) + ' per ' + MM.PERIOD[g.cadence] + '. ' : '') + 'Isi tabungan: ' + rp(MM.savedOf(g.id)) + '</p>' +
      '<label class="lbl">' + (type === 'deposit' ? 'Dari dompet' : 'Ke dompet') + '</label>' + walletSelect('ge-wallet', V.ge.walletId) +
      '<div class="grid2"><div><label class="lbl">Tanggal</label><input class="inp" type="date" max="' + MM.today() + '" data-in="ge-date" value="' + V.ge.date + '"></div>' +
      '<div><label class="lbl">Catatan</label><input class="inp" data-in="ge-note" maxlength="100" placeholder="opsional"></div></div>' +
      '<button class="btn primary full big" data-act="goal-money-save">Simpan</button>');
    setTimeout(() => { const a = MM.$('#f-ge'); if (a) a.focus(); }, 250);
  };
  let saving = false;
  H['goal-money-save'] = async () => {
    if (saving) return;
    saving = true;
    try {
      const d = V.ge, g = MM.goal(d.goalId), before = MM.snapshot(d.goalId), left = MM.savedOf(d.goalId) - d.amount;
      if (d.type === 'withdraw' && d.amount > 0 && left >= 0 &&
        !(await MM.confirm({ title: 'Tarik tabungan?', msg: 'Yakin? Progres turun ke ' + pctNum(Math.min(1, left / g.target)) + '%.', ok: 'Tarik' }))) return;
      const err = await MM[d.type](d);
      if (err) return MM.toast(err);
      await MM.afterMoney(d.goalId, before, d.type === 'deposit' ? 'Mantap, tabunganmu nambah! 🔥' : 'Dana dikembalikan ke dompet');
    } finally { saving = false; }
  };

  H['goal-cancel'] = async (el) => {
    const g = MM.goal(el.dataset.id), saved = MM.savedOf(g.id);
    V.gc = { goalId: g.id, walletId: firstWallet(g.walletId), toGoalId: null };
    if (saved <= 0) {
      if (await MM.confirm({ title: 'Batalkan tabungan?', msg: '"' + g.name + '" akan dibatalkan.', ok: 'Batalkan', danger: true })) await finishCancel({});
      return;
    }
    const others = S.goals.filter((o) => isOpen(o) && o.id !== g.id);
    if (others.length) V.gc.toGoalId = others[0].id;
    MM.openSheet(MM.sheetHead('Batalkan ' + g.name) + '<p class="hint">Isi tabungan <b>' + rp(saved) + '</b> mau dikemanakan?</p>' +
      '<label class="lbl">Dompet</label>' + walletSelect('gc-wallet', V.gc.walletId) +
      '<button class="btn primary full big" data-act="goal-cancel-go" data-k="wallet">Kembalikan ke dompet</button>' +
      (others.length ? '<label class="lbl">Tabungan lain</label><select class="inp" data-in="gc-goal">' + others.map((o) => '<option value="' + esc(o.id) + '">' + esc(o.icon + ' ' + o.name) + '</option>').join('') + '</select>' +
        '<button class="btn ghost full" data-act="goal-cancel-go" data-k="goal">Pindah ke tabungan lain</button>' : ''));
  };
  async function finishCancel(dest) {
    const err = await MM.cancelGoal(V.gc.goalId, dest);
    if (err) return MM.toast(err);
    done('Tabungan dibatalkan');
    location.hash = '#/goals';
  }
  H['goal-cancel-go'] = (el) => finishCancel(el.dataset.k === 'goal' ? { toGoalId: V.gc.toGoalId } : { walletId: V.gc.walletId });
  H['goal-archive'] = async (el) => {
    if (!(await MM.confirm({ title: 'Arsipkan?', msg: 'Tabungan dipindah ke daftar arsip.', ok: 'Arsipkan' }))) return;
    const err = await MM.archiveGoal(el.dataset.id);
    done(err || 'Diarsipkan');
  };

  IN['gd-name'] = (el) => (V.gd.name = el.value);
  IN['gd-link'] = (el) => (V.gd.link = el.value);
  IN['gd-note'] = (el) => (V.gd.note = el.value);
  IN['gd-rule'] = (el) => { const n = Math.min(3650, MM.parseAmt(el.value)); el.value = n || ''; V.gd.rules[el.dataset.k] = n; };
  IN['gd-deadline'] = (el) => (V.gd.deadline = el.value);
  IN['gd-cadence'] = (el) => (V.gd.cadence = el.value);
  IN['gd-wallet'] = (el) => (V.gd.walletId = el.value);
  IN['ge-wallet'] = (el) => (V.ge.walletId = el.value);
  IN['ge-date'] = (el) => (V.ge.date = el.value);
  IN['ge-note'] = (el) => (V.ge.note = el.value);
  IN['gc-wallet'] = (el) => (V.gc.walletId = el.value);
  IN['gc-goal'] = (el) => (V.gc.toGoalId = el.value);
})();
