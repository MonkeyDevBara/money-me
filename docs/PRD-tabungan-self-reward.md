# Mini PRD — Tabungan & Self Reward

**Versi:** 0.2 · **Tanggal:** 2026-11-30 · **Status:** Disetujui, siap dibuat rencana implementasi
**Terkait:** [PRD.md](PRD.md) §11 ("target tabungan" di fase berikutnya)

## 1. Masalah
Anak muda sering ingin beli sesuatu (sepatu, HP, konser, liburan) tapi:
- Beli secara impulsif, lalu budget bulan itu jebol.
- Ingin menabung tapi tidak ada tujuan yang jelas, jadi cepat menyerah.
- Menabung terasa seperti "hukuman", bukan pencapaian.

MoneyBos saat ini hanya **mencatat** dan **membatasi** (budget). Belum ada yang **memotivasi**.

## 2. Ide Inti
> **"Mau beli? Tabung dulu, raih, baru nikmati."**

- **Tabungan** = wadah uang untuk satu tujuan, punya target & tenggat, diisi sedikit-sedikit.
- **Self Reward** = barang/pengalaman yang diinginkan. Reward baru **terbuka (unlock)** setelah tabungannya penuh **dan** syarat disiplin terpenuhi. Saat dibeli, dicatat sebagai pengeluaran dari tabungan, jadi tidak mengganggu budget bulanan.

Keduanya saling terhubung: setiap Self Reward pasti punya Tabungan; sebaliknya, Tabungan bisa berdiri sendiri (misal Dana Darurat).

## 3. Tujuan & Non-Tujuan
**Tujuan**
- Pengguna bisa membuat tujuan tabungan dalam ≤ 30 detik.
- Setor ke tabungan dalam ≤ 3 ketukan (sama cepatnya dengan catat transaksi).
- Pengguna merasakan progres: persentase, streak, dan perayaan saat target tercapai.
- Pembelian reward tercatat rapi dan **tidak dihitung sebagai pengeluaran impulsif**.

**Non-Tujuan**
- Bunga/investasi, auto-debit bank, nabung bareng teman (multi-user).
- Notifikasi push terjadwal (PWA offline tanpa server, jadi pengingat hanya muncul saat app dibuka).
- Poin/koin/gamifikasi berlebihan. Cukup progres, streak, dan badge sederhana.

## 4. Fitur

### F9. Tabungan (Savings Goal)
- **Buat tabungan:** nama, ikon emoji, target nominal, tenggat (opsional), dompet sumber default.
- **Saran setoran:** jika ada tenggat, app menghitung *"Nabung Rp 50.000/minggu biar tercapai 15 Mar"*. Pengguna pilih ritme: harian / mingguan / bulanan.
- **Setor & tarik:**
  - Setor = uang dipindah dari dompet ke tabungan (mirip transfer). **Tidak** dihitung sebagai pengeluaran di laporan.
  - Tarik = uang kembali ke dompet. Diberi konfirmasi ringan: *"Yakin? Progres turun ke 40%."*
- **Progres:** progress bar + %, sisa nominal, estimasi tanggal tercapai berdasarkan rata-rata setoran.
- **Streak:** jumlah periode (minggu/bulan sesuai ritme) berturut-turut ada setoran. Ditampilkan 🔥 di kartu.
- **Selesai:** saat 100% → layar perayaan (confetti CSS ringan) + status "Tercapai". Tabungan bisa diarsipkan.
- **Saldo:** total saldo di Beranda = Σ dompet + Σ tabungan, dengan baris terpisah *"di Tabungan: Rp X"* supaya uang yang "siap pakai" tetap jelas.

### F10. Self Reward
- **Buat reward:** nama barang/pengalaman, harga, ikon emoji, link (opsional), alasan *"kenapa aku pantas dapat ini"* (opsional, ditampilkan lagi saat unlock). Tanpa foto.
- Membuat reward **otomatis membuat tabungan** dengan target = harga.
- **Syarat unlock:**
  1. Tabungan reward 100% (wajib, selalu aktif).
  2. Syarat tambahan, **semua mati secara default**. Pengguna menyalakannya sendiri lewat toggle di form reward:
     - **Streak nabung** minimal N periode (misal 4 minggu berturut-turut).
     - **Budget aman**: tidak ada budget kategori yang lewat 100% di bulan berjalan.
     - **Masa tunggu (cooling-off)**: minimal X hari sejak reward dibuat (saran 7 hari saat toggle dinyalakan), untuk menahan beli impulsif.
- **Status reward:** 🔒 Terkunci → 🎯 Hampir (≥ 80%) → 🎁 Terbuka → ✅ Dinikmati.
- **Checklist syarat** di detail reward, misalnya: ✅ Tabungan penuh · ⏳ Streak 3/4 minggu · ✅ Budget aman.
- **Klaim reward:** tombol "Beli Sekarang 🎉" hanya aktif saat Terbuka. Aksi ini:
  - Mencatat transaksi **pengeluaran** kategori `Self Reward` dari tabungan tersebut (sumber dana = tabungan, bukan dompet).
  - Transaksi ditandai `fromGoal` sehingga **dikecualikan dari perhitungan budget** dan ditampilkan terpisah di Laporan ("Reward yang dinikmati bulan ini").
  - Menampilkan layar perayaan + alasan yang dulu ditulis pengguna.
- **Lewati/batal:** reward bisa dibatalkan; saldo tabungan dikembalikan ke dompet atau dialihkan ke tabungan lain.
- **Galeri "Reward yang Sudah Diraih":** riwayat reward yang sudah dinikmati, sebagai pengingat pencapaian.

### F11. Badge Pencapaian (sederhana)
- Badge dihitung langsung dari data yang ada (tidak disimpan terpisah, kecuali tanggal pertama kali didapat untuk toast).
- Daftar badge versi ini:
  | Badge | Syarat |
  |---|---|
  | 🌱 Langkah Pertama | Setoran tabungan pertama |
  | 🔥 Konsisten | Streak 4 periode di salah satu tabungan |
  | 💪 Tahan Godaan | Streak 10 periode di salah satu tabungan |
  | 🏆 Target Tercapai | Tabungan pertama mencapai 100% |
  | 🎁 Self Reward Pertama | Klaim reward pertama |
- Saat badge baru didapat → toast singkat *"Badge baru: 🔥 Konsisten!"*.
- Ditampilkan sebagai baris badge di atas halaman `#/goals`. Badge yang belum didapat tampil abu-abu beserta syaratnya.

## 5. Navigasi & Layar
- **Beranda:** section baru *"Tabungan & Reward"*: maksimal 3 kartu (prioritas: yang paling dekat tercapai), lalu tombol "Semua". Jika kosong → ajakan *"Mau beli sesuatu? Jadikan Self Reward 🎁"*.
- **Halaman `#/goals`:** dua tab, **Reward** dan **Tabungan**. FAB (+) memilih: "Self Reward baru" / "Tabungan biasa".
- **Detail tabungan/reward:** progres, saran setoran, streak, checklist syarat (reward), riwayat setor/tarik, tombol Setor / Tarik / Beli.
- **Form transaksi:** tambah tipe keempat **"Nabung"** di toggle (Pemasukan · Pengeluaran · Transfer · Nabung) supaya setor bisa dari alur yang sudah dikenal.
- **Lainnya:** link ke Tabungan & Reward.
- Bottom nav **tetap 4 tab** (tidak menambah tab baru di versi ini).

## 6. Alur Utama
1. **Ingin beli sepatu Rp 800.000:** Beranda → "Jadikan Self Reward" → isi nama & harga → tenggat 2 bulan → (opsional) nyalakan syarat streak 4 minggu + cooling-off 7 hari → Simpan. App menyarankan Rp 100.000/minggu.
2. **Nabung mingguan:** (+) → Nabung → pilih "Sepatu" → nominal → Simpan. Streak naik 🔥.
3. **Target tercapai:** kartu berubah 🎁 Terbuka + perayaan. Pengguna ketuk "Beli Sekarang" → transaksi tercatat → status ✅ Dinikmati.

## 7. Model Data (IndexedDB, naik ke versi 2)
Store baru:
- `goals`: id, kind (`saving`|`reward`), name, icon, target (integer rupiah), deadline?, cadence (`daily`|`weekly`|`monthly`), walletId (default sumber), status (`active`|`reached`|`claimed`|`cancelled`|`archived`), createdAt, updatedAt
  - Khusus reward: price, note (alasan), link?, rules: `{ minStreak?, budgetSafe?, coolingDays? }` (default semua kosong/mati), claimedAt?, claimTxId?
- `goalEntries`: id, goalId, type (`deposit`|`withdraw`), amount, walletId, date, note, createdAt
  - Index: `goalId`, `date`

Perubahan lain:
- `transactions`: field opsional `goalId` untuk transaksi pengeluaran hasil klaim reward.
- Saldo dompet = `initialBalance + Σ transaksi − Σ deposit + Σ withdraw` (tetap dihitung, tidak disimpan).
- Saldo tabungan = `Σ deposit − Σ withdraw − klaim` (dihitung).
- Kategori bawaan baru: `Self Reward` (expense).
- `settings`: key `badgesSeen` (map badgeId → tanggal pertama didapat) untuk menampilkan toast sekali saja.
- **Backup/Pulihkan:** sertakan `goals` & `goalEntries`. File backup lama (tanpa store ini) tetap valid dan dianggap kosong.
- **Migrasi:** `onupgradeneeded` versi 1→2 hanya membuat store baru, tanpa menyentuh data lama. Naikkan cache service worker.

## 8. Aturan Bisnis
- Nominal tetap integer rupiah; setor > saldo dompet sumber → ditolak dengan pesan jelas.
- Tarik > saldo tabungan → ditolak.
- Streak dihitung dari `goalEntries` bertipe deposit per periode kalender (minggu dimulai Senin). Periode yang belum berakhir tidak memutus streak.
- Syarat "Budget aman" dicek pada bulan berjalan saat tombol klaim ditekan, bukan saat reward dibuat.
- Menghapus tabungan yang masih ada saldonya wajib memilih: kembalikan ke dompet atau pindah ke tabungan lain.
- Transaksi klaim reward tidak bisa diedit nominalnya (supaya konsisten dengan tabungan); bisa dihapus dan dana kembali ke tabungan.

## 9. Kriteria Keberhasilan
- Pengguna baru bisa membuat Self Reward dan setor pertama dalam < 1 menit tanpa panduan.
- Laporan bulanan: setoran tidak muncul sebagai pengeluaran; klaim reward tampil terpisah dan tidak membuat budget merah.
- Backup lama (v1) bisa dipulihkan tanpa error; backup baru memuat data tabungan.
- Tetap offline penuh dan ukuran tambahan < 25 KB (JS + CSS).
- 50 tabungan + 2.000 entri setoran tanpa lag.

## 10. Rencana Tahapan
1. **Data & logika:** migrasi DB v2, perhitungan saldo/streak/syarat, backup. Disertai unit test logika murni.
2. **Tabungan (F9):** halaman list/detail, setor/tarik, tipe "Nabung" di form, section Beranda.
3. **Self Reward (F10):** form reward, syarat unlock, klaim, perayaan, galeri.
4. **Badge (F11):** perhitungan badge, baris badge, toast badge baru.
5. **Polish:** empty state, copywriting yang menyemangati, uji di HP nyata, update README & PRD utama.

## 11. Keputusan (sebelumnya pertanyaan terbuka)
1. Setor → **uang benar-benar keluar dari dompet** ke tabungan, supaya uang reward tidak terpakai tanpa sadar.
2. Syarat unlock tambahan (streak, budget aman, cooling-off) → **mati secara default**, pengguna menyalakannya sendiri.
3. Foto barang → **tidak ada**. Cukup emoji + link.
4. Badge pencapaian → **masuk versi ini**, versi sederhana (F11, 5 badge).
