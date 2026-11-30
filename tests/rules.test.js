const test = require('node:test'), assert = require('node:assert');
const { load } = require('./helpers');
const MM = load();
let n = 0;
const dep = (date) => ({ id: 'e' + ++n, goalId: 'g1', type: 'deposit', amount: 100000, walletId: 'w1', date, note: '', createdAt: n });
const set = (entries) => { MM.S.goalEntries = entries; };
const goal = (extra) => {
  const g = Object.assign({ id: 'g1', kind: 'reward', name: 'Sepatu', icon: '👟', target: 800000, cadence: 'weekly', walletId: 'w1', status: 'active', createdAt: new Date(2026, 11, 1, 12).getTime(), rules: {} }, extra);
  MM.S.goals = [g];
  return g;
};

test('minggu mulai Senin', () => {
  assert.equal(MM.periodKey('2026-12-13', 'weekly'), '2026-12-07');
  assert.equal(MM.periodKey('2026-12-14', 'weekly'), '2026-12-14');
});
test('periode berjalan kosong tidak memutus streak', () => {
  set([dep('2026-11-30'), dep('2026-12-07')]);
  assert.deepEqual(MM.streakOf('g1', '2026-12-16') && MM.streakOf('g1', '2026-12-16'), { current: 2, best: 2 });
  assert.deepEqual(MM.streakOf('g1', '2026-12-23'), { current: 0, best: 2 });
});
test('streak melewati pergantian tahun, dana pindahan diabaikan', () => {
  goal();
  set([dep('2026-12-28'), dep('2027-01-04'), Object.assign(dep('2027-01-11'), { moved: true })]);
  assert.deepEqual(MM.streakOf('g1', '2027-01-12'), { current: 2, best: 2 });
});
test('streak harian dan bulanan', () => {
  goal({ cadence: 'daily' }); set([dep('2026-12-15'), dep('2026-12-16')]);
  assert.equal(MM.streakOf('g1', '2026-12-16').current, 2);
  goal({ cadence: 'monthly' }); set([dep('2026-11-02'), dep('2026-12-16')]);
  assert.equal(MM.streakOf('g1', '2027-01-05').current, 2);
});
test('saran setoran mingguan', () => {
  set([]);
  assert.deepEqual(MM.suggestion(goal({ deadline: '2027-02-07' }), '2026-12-16'), { perPeriod: 100000, periods: 8 });
  assert.equal(MM.suggestion(goal({ deadline: null }), '2026-12-16'), null);
  assert.equal(MM.suggestion(goal({ deadline: '2026-01-01' }), '2026-12-16').periods, 1);
});
test('estimasi tercapai', () => {
  set([dep('2026-12-10')]); // 100rb dalam 7 hari, sisa 700rb = 49 hari
  assert.equal(MM.eta(goal(), '2026-12-16'), '2027-02-03');
  set([]); assert.equal(MM.eta(goal(), '2026-12-16'), null);
});
test('tanpa syarat tambahan hanya cek penuh', () => {
  set([Object.assign(dep('2026-12-14'), { amount: 800000 })]);
  assert.deepEqual(MM.conditionsOf(goal(), '2026-12-16').map((c) => c.key), ['full']);
  assert.equal(MM.rewardState(goal(), '2026-12-16'), 'open');
});
test('syarat yang belum terpenuhi menahan reward', () => {
  set([Object.assign(dep('2026-12-14'), { amount: 800000 })]);
  MM.S.budgets = [{ id: 'b', categoryId: 'food', amount: 1000 }];
  MM.S.transactions = [{ id: 't', type: 'expense', amount: 2000, walletId: 'w1', categoryId: 'food', date: '2026-12-02', createdAt: 1 }];
  const g = goal({ rules: { minStreak: 4, budgetSafe: true, coolingDays: 30 } });
  assert.deepEqual(MM.conditionsOf(g, '2026-12-16').map((c) => c.ok), [true, false, false, false]);
  assert.equal(MM.rewardState(g, '2026-12-16'), 'near');
  assert.equal(MM.conditionsOf(goal({ rules: { coolingDays: 15 } }), '2026-12-16')[1].ok, true);
});
test('label syarat dan status terkunci', () => {
  set([dep('2026-12-14')]);
  const g = goal({ rules: { minStreak: 4, coolingDays: 30 } });
  assert.deepEqual(MM.conditionsOf(g, '2026-12-16').map((c) => c.label), ['Tabungan penuh', 'Streak 1/4 minggu', 'Masa tunggu 15/30 hari']);
  assert.equal(MM.rewardState(g, '2026-12-16'), 'locked');
});
