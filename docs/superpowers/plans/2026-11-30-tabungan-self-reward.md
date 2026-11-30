# Tabungan & Self Reward Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambah Tabungan (F9), Self Reward (F10), dan Badge (F11) ke MoneyBos.

**Architecture:** Logika dan aksi data ada di `js/goals.js` (tanpa DOM, bisa diuji di Node). Tampilan dan handler ada di `js/goals-view.js`, yang menambahkan rute ke `MM.ROUTES`. Saldo tabungan, saldo dompet, streak, dan badge selalu dihitung dari data, tidak disimpan.

**Tech Stack:** Vanilla JS (script klasik, tanpa build), IndexedDB, CSS, `node --test` (bawaan Node, tanpa dependensi).

**Spec:** [docs/PRD-tabungan-self-reward.md](../../PRD-tabungan-self-reward.md)

## Global Constraints

- Tanpa dependensi runtime, tanpa CDN, tanpa request keluar. Tidak ada `package.json`.
- Nominal integer rupiah.
- Teks UI Bahasa Indonesia, nada menyemangati. Nama aplikasi di UI: **MoneyBos**.
- Nama DB tetap `moneyme`, versi naik 1 → 2. Data lama tidak disentuh.
- Backup lama (tanpa `goals`/`goalEntries`) tetap valid.
- Bottom nav tetap 4 tab. Tanpa foto reward (emoji + link). Syarat unlock tambahan mati secara default.
- Semua teks dari pengguna lewat `MM.esc`. Target sentuh ≥ 44 px, kedua tema.
- Tambahan JS + CSS < 25 KB **setelah gzip** (tafsiran atas PRD §9).
- Kerja di branch `feat/tabungan-self-reward`. Push ke `main` otomatis deploy ke produksi: jangan push/merge tanpa persetujuan.
- Perintah tes: `node --test tests/*.test.js` (semua harus PASS sebelum commit).

## Keputusan Rencana (belum tertulis di PRD, mohon dicek)

1. Field `price` dari PRD §7 tidak dipakai; harga reward = `target`.
2. Klaim mencatat pengeluaran sebesar `target`. Kelebihan setoran otomatis kembali ke `goal.walletId`.
3. Pengeluaran klaim (`tx.goalId`) tidak mengubah saldo dompet, tidak masuk `summary.expense`, budget, grafik kategori, atau net harian. Hanya tampil di Riwayat dan bagian reward di Laporan.
4. Tabungan yang punya riwayat tidak pernah dihapus permanen (saldo dompet dihitung dari riwayatnya); statusnya jadi `cancelled`.
5. Arsip hanya bila saldo tabungan 0.
6. Pindah dana antar tabungan ditandai `moved: true` dan tidak dihitung untuk streak maupun badge.
7. Tidak ada edit/hapus entri setoran; koreksi lewat Tarik.
8. Badge yang sudah didapat tidak hilang (`settings.badgesSeen`).

## Review Focus

1. Ketuk dua kali "Setor"/"Beli Sekarang": harus tercatat sekali (tes di Task 3).
2. Dompet yang hanya dipakai tabungan lalu dihapus: harus diarsipkan, saldo tidak rusak (Task 1).
3. Aksi pada tabungan yang sudah diklaim/dibatalkan dari layar yang basi: ditolak (Task 3).
4. File backup rusak/dimodifikasi (link `javascript:`, nominal negatif, referensi hilang): ditolak (Task 4).
5. Tanggal setoran kosong/masa depan dan streak melewati pergantian tahun: tanggal ditolak, streak benar (Task 2 & 3).

## File Structure

| File | Tanggung jawab |
|---|---|
| `js/core.js` (ubah) | DB v2, `MM.batch`, saldo/ringkasan yang sadar tabungan, backup |
| `js/goals.js` (baru) | Perhitungan dan aksi tabungan, reward, badge |
| `js/goals-view.js` (baru) | Halaman `#/goals`, `#/goaldetail`, sheet, kartu Beranda, perayaan |
| `js/views.js`, `js/app.js`, `css/style.css`, `index.html`, `sw.js` (ubah) | Titik sambung dan gaya |
| `tests/helpers.js`, `tests/*.test.js` (baru) | Tes Node |

Data:

```
Goal  { id, kind:'saving'|'reward', name, icon, target, deadline|null, cadence:'daily'|'weekly'|'monthly',
        walletId, status:'active'|'reached'|'claimed'|'cancelled'|'archived', createdAt, updatedAt,
        note?, link?, rules?:{minStreak?, budgetSafe?, coolingDays?}, claimedAt?, claimTxId? }
Entry { id, goalId, type:'deposit'|'withdraw', amount, walletId, date, note, createdAt, moved? }
```

---

### Task 1: Penyimpanan v2 dan perhitungan saldo

**Files:**
- Modify: `js/core.js` (`STORES`, `open`, state `S`, `resetAll`, `balances`, `summary`, `spentByCat`, `walletUsed`)
- Create: `js/goals.js`, `tests/helpers.js`, `tests/balance.test.js`
- Modify: `index.html` (script `js/goals.js` setelah `core.js`)

**Interfaces:**
- Produces:
  - `S.goals: Goal[]`, `S.goalEntries: Entry[]`
  - `MM.batch(ops: ({store, put:obj} | {store, del:id})[]) : Promise<void>`: satu transaksi IndexedDB, lalu memperbarui `S` hanya jika sukses
  - `MM.goal(id) : Goal|undefined`, `MM.savedOf(goalId) : number` (deposit − withdraw − Σ `tx.goalId`), `MM.totalSaved() : number`
  - `MM.progressOf(goal) : {saved, target, pct, remaining}` (`pct` 0..1, dibatasi 1; `remaining` ≥ 0)
  - `MM.summary(m)` menambah `reward: number`
  - `tests/helpers.js`: `load({views=false, today='2026-12-16'}) : MM`. Memuat `js/core.js`, `js/goals.js` (dan `ui.js`, `views.js`, `goals-view.js` bila `views`) lewat `new Function('window','document', src)`; mengganti `MM.put/remove/set/unset/batch` dengan versi in-memory, `MM.today` dengan nilai tetap, serta `MM.openSheet/closeSheet/render/toast` dengan stub; mengisi `S` dengan dompet `w1` (saldo awal 1.000.000), `w2` (0), kategori `food` (expense).

- [ ] **Step 1: Tulis tes yang gagal** (`tests/balance.test.js`)

```js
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
```

- [ ] **Step 2: Jalankan** `node --test tests/*.test.js` → FAIL (`js/goals.js` / `savedOf` belum ada).
- [ ] **Step 3: Implementasi.** `STORES` ditambah `goals`, `goalEntries`. `indexedDB.open('moneyme', 2)`; `onupgradeneeded` hanya membuat store yang belum ada (cek `objectStoreNames.contains`), `goalEntries` diberi index `goalId` dan `date`. Tambah `db.onversionchange = () => db.close()`. `resetAll` mengosongkan kedua array. `balances`, `summary`, `spentByCat`, `walletUsed` sesuai Keputusan 3 dan tes.
- [ ] **Step 4: Jalankan tes** → PASS.
- [ ] **Step 5: Cek migrasi di browser.** Sebelum memakai kode baru (`git stash`), jalankan `python3 serve.py`, isi 1 transaksi; `git stash pop`, muat ulang (unregister service worker bila perlu). Expected: transaksi tetap ada, DevTools → IndexedDB `moneyme` versi 2 punya 7 store, console tanpa error.
- [ ] **Step 6: Commit** `feat: database v2 dan perhitungan saldo tabungan`

### Task 2: Streak, saran setoran, dan syarat reward

**Files:** Modify `js/goals.js` · Create `tests/rules.test.js`

**Interfaces:**
- Consumes: `MM.goal`, `MM.progressOf`, `MM.spentByCat`, `MM.budgetOf`
- Produces:
  - `MM.periodKey(date, cadence) : string`: daily = tanggal; weekly = tanggal Seninnya; monthly = `YYYY-MM`
  - `MM.streakOf(goalId, today) : {current, best}`: dari deposit non-`moved`; periode berjalan yang masih kosong tidak memutus `current`
  - `MM.suggestion(goal, today) : {perPeriod, periods}|null`: `periods` = jumlah periode dari periode `today` s/d periode `deadline` (inklusif), `perPeriod = ceil(remaining/periods)`; `null` bila tanpa deadline atau sudah penuh; deadline lewat → `periods = 1`
  - `MM.eta(goal, today) : 'YYYY-MM-DD'|null`: rata-rata per hari = `saved / max(7, hari sejak deposit pertama, inklusif)`; `null` bila `saved <= 0` atau sudah penuh
  - `MM.conditionsOf(goal, today) : {key:'full'|'streak'|'budget'|'cooling', label, ok, detail}[]`: `full` selalu ada, lainnya hanya bila rule aktif
  - `MM.rewardState(goal, today) : 'locked'|'near'|'open'|'claimed'`: `open` bila semua syarat ok; selain itu `near` bila `pct >= 0.8`

- [ ] **Step 1: Tulis tes yang gagal** (`today` = Rabu 2026-12-16; `dep(date)` membuat deposit 100.000 untuk `g1`, `goal(extra)` membuat reward target 800.000, `createdAt` = 2026-12-01 waktu lokal)

```js
test('minggu mulai Senin', () => {
  assert.equal(MM.periodKey('2026-12-13', 'weekly'), '2026-12-07');
  assert.equal(MM.periodKey('2026-12-14', 'weekly'), '2026-12-14');
});
test('periode berjalan kosong tidak memutus streak', () => {
  set([dep('2026-11-30'), dep('2026-12-07')]);
  assert.deepEqual(MM.streakOf('g1', '2026-12-16'), { current: 2, best: 2 });
  assert.deepEqual(MM.streakOf('g1', '2026-12-23'), { current: 0, best: 2 });
});
test('streak melewati pergantian tahun, dana pindahan diabaikan', () => {
  set([dep('2026-12-28'), dep('2027-01-04'), Object.assign(dep('2027-01-11'), { moved: true })]);
  assert.deepEqual(MM.streakOf('g1', '2027-01-12'), { current: 2, best: 2 });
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
```

- [ ] **Step 2: Jalankan** → FAIL. 
- [ ] **Step 3: Implementasi** fungsi di atas. Hitung tanggal dengan `Date.UTC` dari bagian string (bebas zona waktu/DST). Label syarat: "Tabungan penuh", "Streak x/N minggu|hari|bulan", "Budget aman", "Masa tunggu x/N hari".
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: streak, saran setoran, dan syarat unlock reward`

### Task 3: Aksi tabungan dan klaim

**Files:** Modify `js/goals.js` · Create `tests/actions.test.js`

**Interfaces:**
- Consumes: Task 1–2
- Produces (semua `async`, mengembalikan `null` bila sukses atau string pesan error; tanpa DOM; semua tulis lewat `MM.batch`/`MM.put`):
  - `MM.saveGoal(draft) : {error, id}` — buat/ubah; validasi nama, `target > 0`, dompet aktif, `link` kosong atau `^https?://`; reward `claimed` tidak boleh diubah
  - `MM.deposit({goalId, amount, walletId, date, note})`, `MM.withdraw(sama)`
  - `MM.claimReward(goalId)`
  - `MM.cancelGoal(goalId, {walletId} | {toGoalId})` — kosongkan dana, lalu `cancelled`; tanpa entri dan tanpa klaim → hapus permanen
  - `MM.archiveGoal(goalId)`
  - `MM.removeTx(id)` — untuk tx klaim: hapus tx, goal kembali `reached`/`active`, `claimedAt`/`claimTxId` dihapus
  - `MM.ensureRewardCategory() : Promise<'cat-self-reward'>` — buat `{id:'cat-self-reward', type:'expense', name:'Self Reward', icon:'🎁', archived:false}` bila belum ada
- Status `active`↔`reached` disinkronkan setelah setiap perubahan dana. `deposit`/`withdraw`/`claim` ditolak untuk status `claimed`, `cancelled`, `archived`. Aksi tulis dijalankan berurutan lewat satu antrean promise, supaya validasi kedua melihat hasil yang pertama.

- [ ] **Step 1: Tulis tes yang gagal** (`setup()` memanggil `load()` + `saveGoal` reward target 800.000 dari `w1`, mengembalikan `{MM, id}`; `d(id, amount, extra)` = argumen deposit tanggal `2026-12-16` dari `w1`)

```js
test('setor melebihi saldo, tarik melebihi tabungan, nominal 0, tanggal salah: ditolak', async () => {
  const { MM, id } = await setup();
  assert.match(await MM.deposit(d(id, 1000001)), /Saldo/);
  assert.ok(await MM.deposit(d(id, 0)));
  assert.ok(await MM.deposit(d(id, 1000, { date: '' })));
  assert.ok(await MM.deposit(d(id, 1000, { date: '2026-12-17' })));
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
});
test('batal: dana ke dompet atau dipindah, riwayat tetap', async () => {
  const { MM, id } = await setup();
  const { id: other } = await MM.saveGoal({ kind: 'saving', name: 'Darurat', icon: '🛟', target: 1000000, cadence: 'monthly', walletId: 'w1' });
  await MM.deposit(d(id, 300000));
  assert.equal(await MM.cancelGoal(id, { toGoalId: other }), null);
  assert.equal(MM.savedOf(other), 300000);
  assert.equal(MM.balances().w1, 700000);
  assert.equal(MM.streakOf(other, '2026-12-16').current, 0);
  assert.equal(MM.goal(id).status, 'cancelled');
  assert.ok(await MM.withdraw(d(id, 1)));
});
test('arsip butuh saldo 0; link berbahaya ditolak', async () => {
  const { MM, id } = await setup();
  await MM.deposit(d(id, 1000)); assert.ok(await MM.archiveGoal(id));
  assert.ok((await MM.saveGoal({ kind: 'reward', name: 'X', icon: '🎁', target: 1, cadence: 'weekly', walletId: 'w1', link: 'javascript:alert(1)' })).error);
});
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasi.** `claimReward` menulis tx (`type:'expense'`, `goalId`, `note` = nama reward, `date` = hari ini), entri withdraw kelebihan, dan goal dalam satu `MM.batch`. Pindah dana = pasangan withdraw+deposit `moved:true` per `walletId` yang sama (`goal.walletId`).
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: aksi setor, tarik, klaim, dan batal tabungan`

### Task 4: Backup & pulihkan

**Files:** Modify `js/core.js` (`exportData`, `validateBackup`, `importData`) · Create `tests/backup.test.js`

**Interfaces:** Produces: `exportData()` versi `2` memuat `goals`, `goalEntries`, `settings.badgesSeen`; `validateBackup(d)` mengisi `d.goals = []` / `d.goalEntries = []` bila tidak ada; `importData` mengganti kedua store dan `badgesSeen` (dihapus bila tidak ada).

- [ ] **Step 1: Tulis tes yang gagal** (`backup(extra)` = backup valid berisi 1 dompet, 1 goal `g1`, 1 deposit)

```js
test('backup v1 lama tetap valid', () => {
  const d = { app: 'moneyme', version: 1, wallets: [{ id: 'w1', name: 'Tunai' }], categories: [], transactions: [], budgets: [] };
  assert.equal(MM.validateBackup(d), null);
  assert.deepEqual([d.goals, d.goalEntries], [[], []]);
});
test('ekspor memuat tabungan dan lolos validasi', () => {
  const d = JSON.parse(JSON.stringify(MM.exportData()));
  assert.equal(d.version, 2); assert.ok(Array.isArray(d.goals) && Array.isArray(d.goalEntries));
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
  ['tx klaim tanpa goal', (d) => d.transactions.push({ id: 't', type: 'expense', amount: 1, walletId: 'w1', goalId: 'x', date: '2026-12-01' })],
  ['goals bukan array', (d) => (d.goals = {})]
]) test('ditolak: ' + name, () => { const d = backup(); mutate(d); assert.ok(MM.validateBackup(d)); });
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasi** validasi (cek `kind`, `cadence`, `status`, `type` terhadap daftar di blok Data; pesan "Data tabungan rusak.").
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: backup memuat data tabungan`

### Task 5: UI Tabungan (F9)

**Files:**
- Create: `js/goals-view.js`, `tests/views.test.js`
- Modify: `js/views.js` (ekspor `MM.ROUTES`, `MM.ui = {sec, empty, row, link, done, walletSelect, emojiGrid}`; `vHome`, `vMore`, `MM.render` FAB, `IN.amt` untuk `k` = `gd`→`V.gd.target`, `ge`→`V.ge.amount`; pesan reset menyebut tabungan), `css/style.css`, `index.html`, `sw.js`

**Interfaces:**
- Consumes: Task 1–3
- Produces: rute `goals` (`tab:'more'`, `back:1`) dan `goaldetail` (`parent:'goals'`, memakai `V.goalId`); `MM.goalsHome() : string`; handler `goal-new`, `goal-open`, `goal-edit`, `goal-save`, `goal-money` (`data-k` deposit|withdraw), `goal-money-save`, `goal-cancel`, `goal-archive`, `goal-tab` (`V.goalTab` saving|reward); `MM.goalSheet(goal|null, kind)`

- [ ] **Step 1: Tulis tes yang gagal** (`load({views:true})`)

```js
test('Beranda: ajakan bila kosong, maksimal 3 kartu terdekat', () => {
  assert.match(MM.goalsHome(), /Jadikan Self Reward/);
  seedGoals([['A', 0.1], ['B', 0.9], ['C', 0.5], ['D', 0.7]]);
  const h = MM.goalsHome();
  assert.ok(!h.includes('>A<') && h.indexOf('>B<') < h.indexOf('>D<'));
});
test('total saldo Beranda termasuk tabungan', () => {
  seedGoals([['A', 0.5]]); // target 200.000, disetor dari w1
  const h = MM.ROUTES.home.view();
  assert.match(h, /Rp 1\.000\.000/); assert.match(h, /di Tabungan: Rp 100\.000/);
});
test('detail menampilkan progres dan escape nama', () => {
  seedGoals([['<b>x', 0.5]]); MM.V.goalId = 'g0';
  const h = MM.ROUTES.goaldetail.view();
  assert.match(h, /50%/); assert.match(h, /Setor/); assert.ok(!h.includes('<b>x'));
});
```

Nama kartu dirender sebagai `<b class="g-name">NAMA</b>`.

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasi** sesuai PRD §4 F9 dan §5: tab Reward/Tabungan; kartu (ikon, nama, progress bar, %, sisa, 🔥 streak); detail (progres, saran "Nabung Rp X/minggu biar tercapai <tanggal>", estimasi, streak, riwayat, tombol Setor/Tarik/Ubah/Batalkan/Arsipkan). Tarik meminta `MM.confirm` "Yakin? Progres turun ke N%." Batalkan dengan saldo > 0 menampilkan pilihan "Kembalikan ke dompet" / "Pindah ke tabungan lain". Saat status berubah menjadi `reached`, tampilkan `MM.celebrate(title, msg)` (sheet + confetti CSS, mati pada `prefers-reduced-motion`). Link "Tabungan & Reward" di Lainnya › Kelola. FAB di `goals` → pilih "Self Reward baru" / "Tabungan biasa". `sw.js`: tambah `js/goals.js`, `js/goals-view.js` ke `ASSETS`, `CACHE = 'moneybos-v11'`.
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Cek di browser** (lebar 390 px, terang & gelap): buat tabungan ≤ 30 detik, setor ≤ 3 ketukan dari detail, tarik, batal, capai target. Expected: tanpa error console.
- [ ] **Step 6: Commit** `feat: halaman tabungan`

### Task 6: Tipe "Nabung", transaksi klaim, dan Laporan

**Files:** Modify `js/views.js` (`txSheet`, `openTx`, `H['tx-type']`, `H['tx-save']`, `H['tx-del']`, `txRow`, `groupedTx`, `catTotals`, `vCatDetail`, `reportChart`/`reportCats`), `css/style.css` (`.seg4`), `tests/views.test.js`

**Interfaces:** Consumes `MM.deposit`, `MM.removeTx`. Draft transaksi baru boleh `type:'save'` dengan `goalId`.

- [ ] **Step 1: Tulis tes yang gagal**

```js
test('tipe Nabung menyimpan setoran, bukan transaksi', async () => {
  seedGoals([['A', 0]]);
  MM.V.tx = { type: 'save', amount: 5000, goalId: 'g0', walletId: 'w1', date: '2026-12-16', note: '' };
  await MM.H['tx-save']();
  assert.equal(MM.S.goalEntries.length, 1); assert.equal(MM.S.transactions.length, 0);
});
test('klaim tampil terpisah di Laporan', () => {
  seedClaim(800000); // 1 tx klaim bulan 2026-12
  MM.V.rMonth = '2026-12'; MM.V.rTab = 'chart';
  const h = MM.ROUTES.report.view();
  assert.match(h, /Reward yang dinikmati/); assert.match(h, /Belum ada pengeluaran/);
});
test('transaksi klaim hanya bisa dilihat atau dihapus', () => {
  seedClaim(800000); let sheet = ''; MM.openSheet = (h) => (sheet = h);
  MM.H['tx-edit']({ dataset: { id: MM.S.transactions[0].id } });
  assert.match(sheet, /tx-del/); assert.ok(!sheet.includes('data-in="amt"') && !sheet.includes('tx-save'));
});
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasi.** Segmen ke-4 "Nabung" hanya untuk transaksi baru: pilih tabungan (status `active`/`reached`), dompet, tanggal, catatan; tanpa tabungan → toast "Buat tabungan dulu ya". Baris klaim: sub "dari Tabungan". Hapus transaksi lewat `MM.removeTx`.
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: tipe Nabung dan reward di laporan`

### Task 7: UI Self Reward (F10)

**Files:** Modify `js/goals-view.js`, `css/style.css`, `tests/views.test.js`

**Interfaces:** Consumes `MM.conditionsOf`, `MM.rewardState`, `MM.claimReward`. Produces handler `reward-claim`, `reward-rule` (`data-k` minStreak|budgetSafe|coolingDays).

- [ ] **Step 1: Tulis tes yang gagal**

```js
test('form reward: semua syarat tambahan mati', () => {
  let sheet = ''; MM.openSheet = (h) => (sheet = h); MM.goalSheet(null, 'reward');
  assert.deepEqual(MM.V.gd.rules, {}); assert.ok(!sheet.includes('class="sw on"'));
});
test('menyalakan toggle memberi nilai saran', () => {
  MM.H['reward-rule']({ dataset: { k: 'coolingDays' } }); assert.equal(MM.V.gd.rules.coolingDays, 7);
  MM.H['reward-rule']({ dataset: { k: 'minStreak' } }); assert.equal(MM.V.gd.rules.minStreak, 4);
});
test('tombol beli aktif hanya saat terbuka', () => {
  seedReward(0.5); assert.match(MM.ROUTES.goaldetail.view(), /data-act="reward-claim"[^>]*disabled/);
  seedReward(1); const h = MM.ROUTES.goaldetail.view();
  assert.match(h, /Beli Sekarang/); assert.ok(!/data-act="reward-claim"[^>]*disabled/.test(h));
});
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasi** PRD §4 F10: form (harga, emoji, link, alasan, 3 toggle + angka), label status 🔒 Terkunci / 🎯 Hampir / 🎁 Terbuka / ✅ Dinikmati, checklist syarat, link `target="_blank" rel="noopener noreferrer"`, konfirmasi lalu perayaan berisi alasan pengguna, galeri "Reward yang Sudah Diraih" di tab Reward, perayaan "Terbuka" saat setoran membuat reward `open`.
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Cek di browser:** alur PRD §6 sampai klaim, lalu hapus transaksi klaim. Expected: reward kembali Terbuka, budget tidak berubah.
- [ ] **Step 6: Commit** `feat: self reward`

### Task 8: Badge (F11)

**Files:** Modify `js/goals.js`, `js/goals-view.js`, `js/views.js` (`done`/`tx-save`), `css/style.css` · Create `tests/badges.test.js`

**Interfaces:** Produces `MM.badges() : {id:'first'|'consistent'|'strong'|'reached'|'reward', icon, name, need, earned}[]` (earned = syarat terpenuhi sekarang **atau** ada di `settings.badgesSeen`; streak memakai `best`); `MM.syncBadges() : Promise<badge[]>` (simpan tanggal yang baru, kembalikan yang baru).

- [ ] **Step 1: Tulis tes yang gagal**

```js
test('belum ada apa-apa', () => assert.equal(MM.badges().filter((b) => b.earned).length, 0));
test('setoran pertama, sekali saja, dan tidak hilang', async () => {
  const { MM, id } = await setup(); await MM.deposit(d(id, 1000));
  assert.deepEqual((await MM.syncBadges()).map((b) => b.id), ['first']);
  assert.equal((await MM.syncBadges()).length, 0);
  MM.S.goalEntries = []; assert.equal(MM.badges()[0].earned, true);
});
test('streak 4 → Konsisten, 10 → Tahan Godaan', () => {
  weekly(4); assert.deepEqual(earned(), ['first', 'consistent']);
  weekly(10); assert.deepEqual(earned(), ['first', 'consistent', 'strong']);
});
test('target tercapai dan reward pertama', async () => {
  const { MM, id } = await setup(); await MM.deposit(d(id, 800000)); await MM.claimReward(id);
  assert.deepEqual(earned(MM), ['first', 'reached', 'reward']);
});
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasi** nama/ikon persis tabel PRD F11; baris badge di atas `#/goals` (belum didapat: abu-abu + syarat); setelah setor/klaim tampilkan toast "Badge baru: 🔥 Konsisten!" (menggantikan toast biasa; beberapa badge digabung satu toast).
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** `feat: badge pencapaian`

### Task 9: Dokumentasi dan verifikasi akhir

**Files:** Modify `README.md` (fitur, struktur), `docs/PRD.md` (§11, tautan PRD baru)

- [ ] **Step 1:** Update dokumen.
- [ ] **Step 2:** `node --test tests/*.test.js` → semua PASS.
- [ ] **Step 3:** Ukuran: bandingkan `cat js/*.js css/style.css | gzip -9 | wc -c` di branch dan di `main`. Expected: selisih < 25600.
- [ ] **Step 4:** Browser: pulihkan backup v1 lama (tanpa error); ekspor, hapus semua data, pulihkan (tabungan & badge kembali); mode offline setelah muat ulang; 50 tabungan + 2.000 setoran diisi lewat console tetap lancar (jika lambat, kelompokkan entri per goal sekali per render).
- [ ] **Step 5: Commit** `docs: tabungan & self reward`
