const test = require('node:test'), assert = require('node:assert');
const { load, seedGoals } = require('./helpers');
const app = (goals) => { const MM = load({ views: true }); if (goals) seedGoals(MM, goals); return MM; };

test('Beranda: ajakan bila kosong, maksimal 3 kartu terdekat', () => {
  const MM = app();
  assert.match(MM.goalsHome(), /Jadikan Self Reward/);
  seedGoals(MM, [['A', 0.1], ['B', 0.9], ['C', 0.5], ['D', 0.7]]);
  const h = MM.goalsHome();
  assert.ok(!h.includes('>A<') && h.indexOf('>B<') < h.indexOf('>D<'));
});
test('total saldo Beranda termasuk tabungan', () => {
  const h = app([['A', 0.5]]).ROUTES.home.view();
  assert.match(h, /Rp 1\.000\.000/); assert.match(h, /di Tabungan: Rp 100\.000/);
});
test('detail menampilkan progres dan escape nama', () => {
  const MM = app([['<b>x', 0.5]]); MM.V.goalId = 'g0';
  const h = MM.ROUTES.goaldetail.view();
  assert.match(h, /50%/); assert.match(h, /Setor/); assert.ok(!h.includes('<b>x'));
});
test('setor lewat sheet menyimpan satu entri dan merayakan saat penuh', async () => {
  const MM = app([['A', 0.5]]); let sheet = ''; MM.openSheet = (h) => (sheet = h);
  MM.H['goal-money']({ dataset: { id: 'g0', k: 'deposit' } });
  MM.V.ge.amount = 100000;
  await Promise.all([MM.H['goal-money-save'](), MM.H['goal-money-save']()]);
  assert.equal(MM.S.goalEntries.length, 2);
  assert.match(sheet, /confetti/);
});
test('tarik meminta konfirmasi dengan progres baru', async () => {
  const MM = app([['A', 0.5]]); let asked = '';
  MM.confirm = async (o) => { asked = o.msg; return false; };
  MM.H['goal-money']({ dataset: { id: 'g0', k: 'withdraw' } });
  MM.V.ge.amount = 20000;
  await MM.H['goal-money-save']();
  assert.match(asked, /Progres turun ke 40%/); assert.equal(MM.S.goalEntries.length, 1);
});

const seedClaim = (MM, amount) => {
  seedGoals(MM, [['A', 0]], 'reward'); MM.S.goals[0].status = 'claimed'; MM.S.goals[0].claimedAt = 1;
  MM.S.goalEntries = [{ id: 'ec', goalId: 'g0', type: 'deposit', amount, walletId: 'w1', date: '2026-12-09', note: '', createdAt: 1 }];
  MM.S.transactions = [{ id: 'tc', type: 'expense', amount, walletId: 'w1', categoryId: 'cat-self-reward', goalId: 'g0', date: '2026-12-10', note: 'A', createdAt: 2 }];
};
test('tipe Nabung menyimpan setoran sekali, bukan transaksi', async () => {
  const MM = app([['A', 0]]);
  MM.V.tx = { type: 'save', amount: 5000, goalId: 'g0', saveId: 's1', walletId: 'w1', date: '2026-12-16', note: '' };
  await Promise.all([MM.H['tx-save'](), MM.H['tx-save']()]);
  assert.equal(MM.S.goalEntries.length, 1); assert.equal(MM.S.transactions.length, 0);
});
test('segmen Nabung hanya untuk transaksi baru dan butuh tabungan', () => {
  const MM = app(); let sheet = '', toast = '';
  MM.openSheet = (h) => (sheet = h); MM.setSheet = (h) => (sheet = h); MM.toast = (t) => (toast = t);
  MM.H['tx-new'](); assert.match(sheet, /Nabung/);
  MM.H['tx-type']({ dataset: { k: 'save' } }); assert.match(toast, /Buat tabungan dulu/);
  seedGoals(MM, [['A', 0]]); MM.H['tx-type']({ dataset: { k: 'save' } }); assert.match(sheet, /data-in="tx-goal"/);
});
test('klaim tampil terpisah di Laporan', () => {
  const MM = app(); seedClaim(MM, 800000);
  MM.V.rMonth = '2026-12'; MM.V.rTab = 'chart';
  const h = MM.ROUTES.report.view();
  assert.match(h, /Reward yang dinikmati/); assert.match(h, /Belum ada pengeluaran/);
});
test('transaksi klaim hanya bisa dilihat atau dihapus', async () => {
  const MM = app(); seedClaim(MM, 800000); let sheet = ''; MM.openSheet = (h) => (sheet = h);
  MM.H['tx-edit']({ dataset: { id: 'tc' } });
  assert.match(sheet, /tx-del/); assert.ok(!sheet.includes('data-in="amt"') && !sheet.includes('tx-save'));
  await MM.H['tx-del']();
  assert.equal(MM.S.transactions.length, 0); assert.equal(MM.savedOf('g0'), 800000);
});

const seedReward = (MM, pct) => { seedGoals(MM, [['A', pct]], 'reward'); MM.V.goalId = 'g0'; };
test('form reward: semua syarat tambahan mati', () => {
  const MM = app(); let sheet = ''; MM.openSheet = (h) => (sheet = h); MM.goalSheet(null, 'reward');
  assert.deepEqual(MM.V.gd.rules, {}); assert.ok(sheet.includes('data-act="reward-rule"') && !sheet.includes('class="sw on"'));
});
test('menyalakan toggle memberi nilai saran, ketuk lagi mematikan', () => {
  const MM = app(); MM.goalSheet(null, 'reward');
  MM.H['reward-rule']({ dataset: { k: 'coolingDays' } }); assert.equal(MM.V.gd.rules.coolingDays, 7);
  MM.H['reward-rule']({ dataset: { k: 'minStreak' } }); assert.equal(MM.V.gd.rules.minStreak, 4);
  MM.H['reward-rule']({ dataset: { k: 'minStreak' } }); assert.equal(MM.V.gd.rules.minStreak, undefined);
});
test('tombol beli aktif hanya saat terbuka', () => {
  const MM = app(); seedReward(MM, 0.5);
  assert.match(MM.ROUTES.goaldetail.view(), /data-act="reward-claim"[^>]*disabled/);
  seedReward(MM, 1); const h = MM.ROUTES.goaldetail.view();
  assert.match(h, /Beli Sekarang/); assert.ok(!/data-act="reward-claim"[^>]*disabled/.test(h)); assert.match(h, /🎁 Terbuka/);
});
test('klaim merayakan dengan alasan pengguna lalu masuk galeri', async () => {
  const MM = app(); seedReward(MM, 1); MM.S.goals[0].note = 'Habis lembur <i>'; let sheet = ''; MM.openSheet = (h) => (sheet = h);
  await MM.H['reward-claim']({ dataset: { id: 'g0' } });
  assert.equal(MM.S.transactions.length, 1); assert.match(sheet, /Habis lembur &lt;i&gt;/);
  MM.V.goalTab = 'reward'; assert.match(MM.ROUTES.goals.view(), /Reward yang Sudah Diraih/);
});
test('setoran yang membuka reward dirayakan', async () => {
  const MM = app(); seedReward(MM, 0.5); let sheet = ''; MM.openSheet = (h) => (sheet = h);
  MM.H['goal-money']({ dataset: { id: 'g0', k: 'deposit' } }); MM.V.ge.amount = 100000;
  await MM.H['goal-money-save']();
  assert.match(sheet, /terbuka/);
});

test('ubah tabungan yang dompet sumbernya diarsipkan tetap bisa disimpan', async () => {
  const MM = app([['A', 0]]); let toast = ''; MM.toast = (t) => (toast = t);
  MM.S.goals[0].walletId = 'w2'; MM.S.wallets[1].archived = true;
  MM.goalSheet(MM.goal('g0'), 'saving');
  assert.equal(MM.V.gd.walletId, 'w1');
  await MM.H['goal-save']();
  assert.equal(MM.goal('g0').walletId, 'w1', toast);
});
