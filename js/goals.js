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
})();
