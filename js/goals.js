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
})();
