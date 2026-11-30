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
