const test = require('node:test'), assert = require('node:assert');
const { load } = require('./helpers');
const MM = load();
const backup = () => ({
  app: 'moneyme', version: 2, wallets: [{ id: 'w1', name: 'Tunai' }], categories: [], transactions: [], budgets: [],
  goals: [{ id: 'g1', kind: 'reward', name: 'Sepatu', icon: '👟', target: 800000, deadline: null, cadence: 'weekly', walletId: 'w1', status: 'active', createdAt: 1, link: 'https://toko.id/x', rules: {} }],
  goalEntries: [{ id: 'e1', goalId: 'g1', type: 'deposit', amount: 1000, walletId: 'w1', date: '2026-12-01', note: '', createdAt: 1 }]
});

test('backup v1 lama tetap valid', () => {
  const d = { app: 'moneyme', version: 1, wallets: [{ id: 'w1', name: 'Tunai' }], categories: [], transactions: [], budgets: [] };
  assert.equal(MM.validateBackup(d), null);
  assert.deepEqual([d.goals, d.goalEntries], [[], []]);
});
test('ekspor memuat tabungan, badge, dan lolos validasi', () => {
  MM.S.settings.badgesSeen = { first: '2026-12-01' };
  const d = JSON.parse(JSON.stringify(MM.exportData()));
  assert.equal(d.version, 2); assert.ok(Array.isArray(d.goals) && Array.isArray(d.goalEntries));
  assert.deepEqual(d.settings.badgesSeen, { first: '2026-12-01' });
  assert.equal(MM.validateBackup(backup()), null);
});
for (const [name, mutate] of [
  ['nominal negatif', (d) => (d.goalEntries[0].amount = -1)],
  ['goal hilang', (d) => (d.goalEntries[0].goalId = 'x')],
  ['dompet hilang', (d) => (d.goalEntries[0].walletId = 'x')],
  ['target pecahan', (d) => (d.goals[0].target = 1.5)],
  ['link javascript', (d) => (d.goals[0].link = 'javascript:alert(1)')],
  ['status asing', (d) => (d.goals[0].status = '<img>')],
  ['tanggal rusak', (d) => (d.goalEntries[0].date = 'kemarin')],
  ['rule bukan angka', (d) => (d.goals[0].rules = { minStreak: '<img>' })],
  ['entri kosong', (d) => (d.goalEntries = [null])],
  ['tx klaim tanpa goal', (d) => d.transactions.push({ id: 't', type: 'expense', amount: 1, walletId: 'w1', goalId: 'x', date: '2026-12-01' })],
  ['goals bukan array', (d) => (d.goals = {})],
  ['tarik tanpa setoran', (d) => (d.goalEntries[0].type = 'withdraw')],
  ['klaim melebihi isi tabungan', (d) => d.transactions.push({ id: 't', type: 'expense', amount: 1001, walletId: 'w1', goalId: 'g1', date: '2026-12-01' })],
  ['tx klaim bertipe pemasukan', (d) => d.transactions.push({ id: 't', type: 'income', amount: 1, walletId: 'w1', goalId: 'g1', date: '2026-12-01' })],
  ['tx klaim pada tabungan biasa', (d) => { d.goals[0].kind = 'saving'; d.transactions.push({ id: 't', type: 'expense', amount: 1, walletId: 'w1', goalId: 'g1', date: '2026-12-01' }); }]
]) test('ditolak: ' + name, () => { const d = backup(); mutate(d); assert.ok(MM.validateBackup(d)); });
test('backup dengan klaim yang sah diterima', () => {
  const d = backup(); d.transactions.push({ id: 't', type: 'expense', amount: 1000, walletId: 'w1', goalId: 'g1', date: '2026-12-01' });
  assert.equal(MM.validateBackup(d), null);
});
