/* MoneyBos — tabungan, self reward, badge (tanpa DOM) */
(function () {
  'use strict';
  const MM = window.MM, S = MM.S;

  /* ---------- saldo & progres ---------- */
  MM.goal = (id) => S.goals.find((g) => g.id === id);
  MM.savedOf = (goalId) => {
    let n = 0;
    for (const e of S.goalEntries) if (e.goalId === goalId) n += e.type === 'deposit' ? e.amount : -e.amount;
    for (const t of S.transactions) if (t.goalId === goalId) n -= t.amount;
    return n;
  };
  MM.totalSaved = () => S.goals.reduce((s, g) => s + MM.savedOf(g.id), 0);
  MM.progressOf = (g) => {
    const saved = MM.savedOf(g.id);
    return { saved, target: g.target, pct: Math.max(0, Math.min(1, saved / g.target)), remaining: Math.max(0, g.target - saved) };
  };

  /* ---------- tanggal (UTC murni dari string, bebas zona waktu) ---------- */
  const DAY = 864e5;
  const toDay = (d) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd) / DAY; };
  const fromDay = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const monthNo = (d) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
  /* Nomor urut periode: berurutan = selisih 1. Hari ke-0 (1 Jan 1970) adalah Kamis. */
  const periodNo = (d, cadence) => cadence === 'monthly' ? monthNo(d) : cadence === 'weekly' ? Math.floor((toDay(d) + 3) / 7) : toDay(d);
  MM.PERIOD = { daily: 'hari', weekly: 'minggu', monthly: 'bulan' };
  MM.periodKey = (d, cadence) => cadence === 'monthly' ? d.slice(0, 7) : cadence === 'weekly' ? fromDay(periodNo(d, cadence) * 7 - 3) : d;

  /* ---------- streak, saran, estimasi ---------- */
  const deposits = (goalId) => S.goalEntries.filter((e) => e.goalId === goalId && e.type === 'deposit' && !e.moved);
  MM.streakOf = (goalId, today = MM.today()) => {
    const g = MM.goal(goalId), cadence = (g && g.cadence) || 'weekly';
    const nums = [...new Set(deposits(goalId).map((e) => periodNo(e.date, cadence)))].sort((a, b) => a - b);
    let best = 0, run = 0, prev = null;
    for (const n of nums) { run = prev !== null && n === prev + 1 ? run + 1 : 1; prev = n; best = Math.max(best, run); }
    // Periode berjalan yang belum diisi tidak memutus streak.
    return { current: prev !== null && periodNo(today, cadence) - prev <= 1 ? run : 0, best };
  };
  MM.suggestion = (g, today = MM.today()) => {
    const { remaining } = MM.progressOf(g);
    if (!g.deadline || !remaining) return null;
    const periods = Math.max(1, periodNo(g.deadline, g.cadence) - periodNo(today, g.cadence) + 1);
    return { perPeriod: Math.ceil(remaining / periods), periods };
  };
  MM.eta = (g, today = MM.today()) => {
    const { saved, remaining } = MM.progressOf(g), dates = deposits(g.id).map((e) => e.date).sort();
    if (saved <= 0 || !remaining || !dates.length) return null;
    const days = Math.max(7, toDay(today) - toDay(dates[0]) + 1);
    const left = Math.ceil((remaining * days) / saved);
    return left > 36500 ? null : fromDay(toDay(today) + left);
  };

  /* ---------- syarat unlock reward ---------- */
  const localYmd = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  MM.conditionsOf = (g, today = MM.today()) => {
    const rules = g.rules || {}, p = MM.progressOf(g);
    const out = [{ key: 'full', label: 'Tabungan penuh', ok: p.remaining === 0, detail: MM.rp(p.saved) + ' dari ' + MM.rp(g.target) }];
    if (rules.minStreak) {
      const cur = MM.streakOf(g.id, today).current;
      out.push({ key: 'streak', label: 'Streak ' + Math.min(cur, rules.minStreak) + '/' + rules.minStreak + ' ' + MM.PERIOD[g.cadence], ok: cur >= rules.minStreak, detail: 'Setor tanpa putus' });
    }
    if (rules.budgetSafe) {
      const spent = MM.spentByCat(today.slice(0, 7));
      const over = S.budgets.filter((b) => (spent[b.categoryId] || 0) > b.amount);
      out.push({ key: 'budget', label: 'Budget aman', ok: !over.length, detail: over.length ? over.length + ' kategori lewat budget bulan ini' : 'Tidak ada budget yang lewat' });
    }
    if (rules.coolingDays) {
      const passed = Math.max(0, toDay(today) - toDay(localYmd(g.createdAt)));
      out.push({ key: 'cooling', label: 'Masa tunggu ' + Math.min(passed, rules.coolingDays) + '/' + rules.coolingDays + ' hari', ok: passed >= rules.coolingDays, detail: 'Biar gak beli impulsif' });
    }
    return out;
  };
  MM.rewardState = (g, today = MM.today()) => {
    if (g.status === 'claimed') return 'claimed';
    if (MM.conditionsOf(g, today).every((c) => c.ok)) return 'open';
    return MM.progressOf(g).pct >= 0.8 ? 'near' : 'locked';
  };

  /* ---------- aksi: semua mengembalikan null (sukses) atau pesan error ---------- */
  // Dijalankan berurutan supaya validasi berikutnya melihat hasil sebelumnya (cegah ketuk ganda).
  let chain = Promise.resolve();
  const serial = (fn) => (...args) => { const p = chain.then(() => fn(...args)); chain = p.catch(() => {}); return p; };
  const REWARD_CAT = 'cat-self-reward';
  const isAmount = (n) => Number.isSafeInteger(n) && n > 0;
  MM.isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && fromDay(toDay(d)) === d;
  MM.isLink = (u) => !u || /^https?:\/\/\S+$/i.test(u);
  const isOpenGoal = (g) => !!g && (g.status === 'active' || g.status === 'reached');
  const liveWallet = (id) => { const w = MM.wallet(id); return w && !w.archived ? w : null; };
  /* Goal dengan status aktif/tercapai sesuai saldo setelah perubahan. */
  const withStatus = (g, saved) => {
    const next = Object.assign({}, g, { status: saved >= g.target ? 'reached' : 'active', updatedAt: Date.now() });
    delete next.claimedAt; delete next.claimTxId;
    return next;
  };
  const newEntry = (goalId, type, amount, walletId, extra) => Object.assign({ id: MM.uid(), goalId, type, amount, walletId, date: MM.today(), note: '', createdAt: Date.now() }, extra);
  const hasHistory = (id) => S.goalEntries.some((e) => e.goalId === id) || S.transactions.some((t) => t.goalId === id);

  MM.ensureRewardCategory = async () => {
    if (!MM.cat(REWARD_CAT)) await MM.put('categories', { id: REWARD_CAT, type: 'expense', name: 'Self Reward', icon: '🎁', archived: false });
    return REWARD_CAT;
  };

  MM.saveGoal = serial(async (draft) => {
    const old = draft.id ? MM.goal(draft.id) : null;
    const fail = (error) => ({ error, id: null });
    if (old && !isOpenGoal(old)) return fail('Tabungan ini sudah selesai, tidak bisa diubah');
    const name = String(draft.name || '').trim(), link = String(draft.link || '').trim();
    if (!name) return fail('Nama wajib diisi');
    if (!isAmount(draft.target)) return fail('Isi target nominalnya dulu ya');
    if (draft.deadline && !MM.isDate(draft.deadline)) return fail('Tanggal tenggat tidak valid');
    if (!liveWallet(draft.walletId)) return fail('Pilih dompet sumbernya dulu');
    if (!MM.isLink(link)) return fail('Link harus diawali http:// atau https://');
    const kind = old ? old.kind : draft.kind === 'reward' ? 'reward' : 'saving';
    const id = draft.id || MM.uid(), now = Date.now();
    const g = {
      id, kind, name: name.slice(0, 40), icon: draft.icon || (kind === 'reward' ? '🎁' : '🐷'), target: draft.target, deadline: draft.deadline || null,
      cadence: MM.PERIOD[draft.cadence] ? draft.cadence : 'weekly', walletId: draft.walletId, status: 'active', createdAt: old ? old.createdAt : now, updatedAt: now
    };
    if (kind === 'reward') {
      const r = draft.rules || {}, rules = {};
      if (isAmount(r.minStreak)) rules.minStreak = r.minStreak;
      if (r.budgetSafe) rules.budgetSafe = true;
      if (isAmount(r.coolingDays)) rules.coolingDays = r.coolingDays;
      Object.assign(g, { rules, note: String(draft.note || '').trim().slice(0, 200), link });
    }
    g.status = MM.savedOf(id) >= g.target ? 'reached' : 'active';
    await MM.put('goals', g);
    return { error: null, id };
  });

  const money = (type) => serial(async ({ id, goalId, amount, walletId, date, note }) => {
    if (id && S.goalEntries.some((e) => e.id === id)) return null; // sudah tersimpan
    const g = MM.goal(goalId);
    if (!isOpenGoal(g)) return 'Tabungan ini sudah tidak aktif';
    if (!isAmount(amount)) return 'Isi nominalnya dulu ya';
    if (!MM.isDate(date) || date > MM.today()) return 'Tanggal tidak valid';
    if (!liveWallet(walletId)) return 'Pilih dompetnya dulu';
    const saved = MM.savedOf(goalId);
    if (type === 'deposit' && amount > MM.balances()[walletId]) return 'Saldo dompet tidak cukup';
    if (type === 'withdraw' && amount > saved) return 'Tabungan cuma ada ' + MM.rp(saved);
    const e = newEntry(goalId, type, amount, walletId, { date, note: String(note || '').trim().slice(0, 100) });
    if (id) e.id = id;
    await MM.batch([{ store: 'goalEntries', put: e }, { store: 'goals', put: withStatus(g, saved + (type === 'deposit' ? amount : -amount)) }]);
    return null;
  });
  MM.deposit = money('deposit');
  MM.withdraw = money('withdraw');

  MM.claimReward = serial(async (goalId) => {
    const g = MM.goal(goalId);
    if (!isOpenGoal(g) || g.kind !== 'reward') return 'Reward ini tidak bisa diklaim';
    if (MM.rewardState(g) !== 'open') return 'Syarat reward belum terpenuhi';
    const wallet = liveWallet(g.walletId) || MM.activeWallets()[0];
    if (!wallet) return 'Tambahkan dompet terlebih dahulu';
    const categoryId = await MM.ensureRewardCategory(), now = Date.now(), extra = MM.savedOf(goalId) - g.target;
    const tx = { id: MM.uid(), type: 'expense', amount: g.target, walletId: wallet.id, toWalletId: null, categoryId, goalId, date: MM.today(), note: g.name, createdAt: now, updatedAt: now };
    const ops = [{ store: 'transactions', put: tx }, { store: 'goals', put: Object.assign({}, g, { status: 'claimed', claimedAt: now, claimTxId: tx.id, updatedAt: now }) }];
    if (extra > 0) ops.push({ store: 'goalEntries', put: newEntry(goalId, 'withdraw', extra, wallet.id, { note: 'Kelebihan tabungan' }) });
    await MM.batch(ops);
    return null;
  });

  MM.cancelGoal = serial(async (goalId, dest = {}) => {
    const g = MM.goal(goalId);
    if (!g || g.status === 'cancelled' || g.status === 'claimed') return 'Tabungan ini tidak bisa dibatalkan';
    if (!hasHistory(goalId)) { await MM.batch([{ store: 'goals', del: goalId }]); return null; }
    const saved = MM.savedOf(goalId), ops = [];
    if (saved > 0) {
      if (dest.toGoalId) {
        const to = MM.goal(dest.toGoalId);
        if (!isOpenGoal(to) || to.id === goalId) return 'Pilih tabungan tujuan yang masih aktif';
        const note = 'Pindah dari ' + g.name;
        ops.push({ store: 'goalEntries', put: newEntry(goalId, 'withdraw', saved, g.walletId, { moved: true, note: 'Pindah ke ' + to.name }) },
          { store: 'goalEntries', put: newEntry(to.id, 'deposit', saved, g.walletId, { moved: true, note }) },
          { store: 'goals', put: withStatus(to, MM.savedOf(to.id) + saved) });
      } else {
        if (!liveWallet(dest.walletId)) return 'Pilih dompet tujuan dulu';
        ops.push({ store: 'goalEntries', put: newEntry(goalId, 'withdraw', saved, dest.walletId, { note: 'Tabungan dibatalkan' }) });
      }
    }
    ops.push({ store: 'goals', put: Object.assign({}, g, { status: 'cancelled', updatedAt: Date.now() }) });
    await MM.batch(ops);
    return null;
  });

  MM.archiveGoal = serial(async (goalId) => {
    const g = MM.goal(goalId);
    if (!g || g.status === 'cancelled') return 'Tabungan tidak ditemukan';
    if (MM.savedOf(goalId) !== 0) return 'Tarik dulu isi tabungannya sebelum diarsipkan';
    await MM.put('goals', Object.assign({}, g, { status: 'archived', updatedAt: Date.now() }));
    return null;
  });

  MM.removeTx = serial(async (id) => {
    const t = S.transactions.find((x) => x.id === id);
    if (!t) return null;
    const ops = [{ store: 'transactions', del: id }], g = t.goalId && MM.goal(t.goalId);
    if (g) ops.push({ store: 'goals', put: withStatus(g, MM.savedOf(g.id) + t.amount) });
    await MM.batch(ops);
    return null;
  });

  /* ---------- badge: dihitung dari data; yang sudah didapat tidak hilang ---------- */
  const bestStreak = () => Math.max(0, ...S.goals.map((g) => MM.streakOf(g.id).best));
  const BADGES = [
    ['first', '🌱', 'Langkah Pertama', 'Setoran tabungan pertama', () => S.goalEntries.some((e) => e.type === 'deposit' && !e.moved)],
    ['consistent', '🔥', 'Konsisten', 'Streak 4 periode di salah satu tabungan', (best) => best >= 4],
    ['strong', '💪', 'Tahan Godaan', 'Streak 10 periode di salah satu tabungan', (best) => best >= 10],
    ['reached', '🏆', 'Target Tercapai', 'Tabungan pertama mencapai 100%', () => S.goals.some((g) => g.claimedAt || g.status === 'reached')],
    ['reward', '🎁', 'Self Reward Pertama', 'Klaim reward pertama', () => S.goals.some((g) => g.claimedAt)]
  ];
  MM.badges = () => {
    const seen = S.settings.badgesSeen || {}, best = bestStreak();
    return BADGES.map(([id, icon, name, need, test]) => ({ id, icon, name, need, earned: !!seen[id] || test(best) }));
  };
  MM.syncBadges = serial(async () => {
    const seen = Object.assign({}, S.settings.badgesSeen), fresh = MM.badges().filter((b) => b.earned && !seen[b.id]);
    if (fresh.length) { fresh.forEach((b) => (seen[b.id] = MM.today())); await MM.set('badgesSeen', seen); }
    return fresh;
  });
})();
