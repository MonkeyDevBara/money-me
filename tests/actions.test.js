const test = require('node:test'), assert = require('node:assert');
const { setup, d } = require('./helpers');

test('setor melebihi saldo, tarik melebihi tabungan, nominal 0, tanggal salah: ditolak', async () => {
  const { MM, id } = await setup();
  assert.match(await MM.deposit(d(id, 1000001)), /Saldo/);
  assert.ok(await MM.deposit(d(id, 0)));
  assert.ok(await MM.deposit(d(id, 1000, { date: '' })));
  assert.ok(await MM.deposit(d(id, 1000, { date: '2026-12-17' })));
  assert.ok(await MM.deposit(d(id, 1000, { date: '2026-02-31' })));
  assert.match(await MM.withdraw(d(id, 1)), /Tabungan/);
  assert.equal(MM.S.goalEntries.length, 0);
});
test('penuh → reached, tarik → active', async () => {
  const { MM, id } = await setup();
  await MM.deposit(d(id, 800000)); assert.equal(MM.goal(id).status, 'reached');
  await MM.withdraw(d(id, 1000)); assert.equal(MM.goal(id).status, 'active');
});
test('setor ganda serentak tidak melebihi saldo', async () => {
  const { MM, id } = await setup();
  const r = await Promise.all([MM.deposit(d(id, 700000)), MM.deposit(d(id, 700000))]);
  assert.equal(r.filter((x) => x === null).length, 1);
});
test('ketuk dua kali dengan id draf yang sama tercatat sekali', async () => {
  const { MM, id } = await setup();
  await Promise.all([MM.deposit(d(id, 1000, { id: 'draf' })), MM.deposit(d(id, 1000, { id: 'draf' }))]);
  assert.equal(MM.S.goalEntries.length, 1);
});
test('klaim ganda hanya satu transaksi, kelebihan kembali ke dompet', async () => {
  const { MM, id } = await setup();
  await MM.deposit(d(id, 900000));
  const r = await Promise.all([MM.claimReward(id), MM.claimReward(id)]);
  assert.equal(r.filter((x) => x === null).length, 1);
  assert.equal(MM.S.transactions.length, 1);
  assert.equal(MM.S.transactions[0].amount, 800000);
  assert.equal(MM.S.transactions[0].categoryId, 'cat-self-reward');
  assert.equal(MM.balances().w1, 200000);
  assert.equal(MM.savedOf(id), 0);
  assert.equal(MM.goal(id).status, 'claimed');
  assert.ok(await MM.deposit(d(id, 1000)));
  assert.ok(await MM.cancelGoal(id, { walletId: 'w1' }));
  assert.ok((await MM.saveGoal(Object.assign({}, MM.goal(id), { target: 1 }))).error);
});
test('klaim ditolak bila terkunci', async () => {
  const { MM, id } = await setup();
  await MM.deposit(d(id, 100000));
  assert.ok(await MM.claimReward(id)); assert.equal(MM.S.transactions.length, 0);
});
test('hapus transaksi klaim mengembalikan dana', async () => {
  const { MM, id } = await setup();
  await MM.deposit(d(id, 800000)); await MM.claimReward(id);
  await MM.removeTx(MM.goal(id).claimTxId);
  assert.equal(MM.savedOf(id), 800000); assert.equal(MM.goal(id).status, 'reached');
  assert.equal(MM.goal(id).claimedAt, undefined);
});
test('batal: dana ke dompet atau dipindah, riwayat tetap', async () => {
  const { MM, id } = await setup();
  const { id: other } = await MM.saveGoal({ kind: 'saving', name: 'Darurat', icon: '🛟', target: 1000000, cadence: 'monthly', walletId: 'w1' });
  await MM.deposit(d(id, 300000));
  assert.ok(await MM.cancelGoal(id, {}));
  assert.equal(await MM.cancelGoal(id, { toGoalId: other }), null);
  assert.equal(MM.savedOf(other), 300000);
  assert.equal(MM.balances().w1, 700000);
  assert.equal(MM.streakOf(other, '2026-12-16').current, 0);
  assert.equal(MM.goal(id).status, 'cancelled');
  assert.ok(await MM.withdraw(d(id, 1)));
});
test('batal tanpa riwayat menghapus tabungan', async () => {
  const { MM, id } = await setup();
  assert.equal(await MM.cancelGoal(id, {}), null);
  assert.equal(MM.S.goals.length, 0);
});
test('arsip butuh saldo 0; link berbahaya ditolak', async () => {
  const { MM, id } = await setup();
  await MM.deposit(d(id, 1000)); assert.ok(await MM.archiveGoal(id));
  await MM.withdraw(d(id, 1000)); assert.equal(await MM.archiveGoal(id), null);
  assert.ok((await MM.saveGoal({ kind: 'reward', name: 'X', icon: '🎁', target: 1, cadence: 'weekly', walletId: 'w1', link: 'javascript:alert(1)' })).error);
});
