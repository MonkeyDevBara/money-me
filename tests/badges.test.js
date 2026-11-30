const test = require('node:test'), assert = require('node:assert');
const { load, setup, d, seedGoals } = require('./helpers');
const earned = (MM) => MM.badges().filter((b) => b.earned).map((b) => b.id);
const weekly = (MM, n) => {
  seedGoals(MM, [['A', 0]]);
  MM.S.goalEntries = Array.from({ length: n }, (_, i) => ({ id: 'w' + i, goalId: 'g0', type: 'deposit', amount: 1000, walletId: 'w1', date: new Date(Date.UTC(2026, 8, 7 + i * 7)).toISOString().slice(0, 10), note: '', createdAt: i }));
};

test('belum ada apa-apa', () => assert.deepEqual(earned(load()), []));
test('setoran pertama, sekali saja, dan tidak hilang', async () => {
  const { MM, id } = await setup(); await MM.deposit(d(id, 1000));
  assert.deepEqual((await MM.syncBadges()).map((b) => b.id), ['first']);
  assert.equal((await MM.syncBadges()).length, 0);
  assert.equal(MM.S.settings.badgesSeen.first, '2026-12-16');
  MM.S.goalEntries = []; assert.deepEqual(earned(MM), ['first']);
});
test('streak 4 → Konsisten, 10 → Tahan Godaan', () => {
  const MM = load();
  weekly(MM, 3); assert.deepEqual(earned(MM), ['first']);
  weekly(MM, 4); assert.deepEqual(earned(MM), ['first', 'consistent']);
  weekly(MM, 10); assert.deepEqual(earned(MM), ['first', 'consistent', 'strong']);
});
test('target tercapai dan reward pertama', async () => {
  const { MM, id } = await setup(); await MM.deposit(d(id, 800000)); await MM.claimReward(id);
  assert.deepEqual(earned(MM), ['first', 'reached', 'reward']);
});
test('halaman menampilkan badge dan toast menggabungkan badge baru', async () => {
  const MM = load({ views: true }); seedGoals(MM, [['A', 0]]); let toast = ''; MM.toast = (t) => (toast = t);
  assert.match(MM.ROUTES.goals.view(), /Konsisten[\s\S]*Streak 4 periode/);
  MM.H['goal-money']({ dataset: { id: 'g0', k: 'deposit' } }); MM.V.ge.amount = 200000;
  await MM.H['goal-money-save']();
  assert.equal(toast, 'Badge baru: 🌱 Langkah Pertama, 🏆 Target Tercapai!');
});
