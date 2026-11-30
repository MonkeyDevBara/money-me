const test = require('node:test'), assert = require('node:assert');
const { load } = require('./helpers');
const entry = (type, amount, walletId = 'w1') => ({ id: type + amount, goalId: 'g1', type, amount, walletId, date: '2026-12-01', note: '', createdAt: 1 });
const goal = { id: 'g1', kind: 'saving', name: 'Sepatu', icon: '👟', target: 800000, cadence: 'weekly', walletId: 'w1', status: 'active', createdAt: 1 };

test('setor mengurangi dompet dan bukan pengeluaran', () => {
  const MM = load(); MM.S.goals = [goal];
  MM.S.goalEntries = [entry('deposit', 300000), entry('withdraw', 50000, 'w2')];
  assert.equal(MM.balances().w1, 700000);
  assert.equal(MM.balances().w2, 50000);
  assert.equal(MM.savedOf('g1'), 250000);
  assert.equal(MM.totalSaved(), 250000);
  assert.equal(MM.summary('2026-12').expense, 0);
});
test('klaim mengurangi tabungan saja dan terpisah dari budget', () => {
  const MM = load(); MM.S.goals = [goal]; MM.S.goalEntries = [entry('deposit', 800000)];
  MM.S.transactions = [{ id: 't1', type: 'expense', amount: 800000, walletId: 'w1', categoryId: 'food', goalId: 'g1', date: '2026-12-10', createdAt: 2 }];
  assert.equal(MM.balances().w1, 200000);
  assert.equal(MM.savedOf('g1'), 0);
  assert.equal(MM.summary('2026-12').expense, 0);
  assert.equal(MM.summary('2026-12').reward, 800000);
  assert.equal(MM.spentByCat('2026-12').food, undefined);
});
test('progress dibatasi 100%', () => {
  const MM = load(); MM.S.goals = [goal]; MM.S.goalEntries = [entry('deposit', 900000)];
  const p = MM.progressOf(goal);
  assert.equal(p.pct, 1); assert.equal(p.remaining, 0); assert.equal(p.saved, 900000);
});
test('dompet yang hanya dipakai tabungan dianggap terpakai', () => {
  const MM = load(); MM.S.goals = [Object.assign({}, goal, { walletId: 'w2' })];
  assert.equal(MM.walletUsed('w2'), true);
  MM.S.goals = []; MM.S.goalEntries = [entry('deposit', 1000, 'w2')];
  assert.equal(MM.walletUsed('w2'), true);
});
