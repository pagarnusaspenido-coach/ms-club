// Norma, perhitungan nilai biomotorik, dan bank latihan.
// PENTING: angka norma di file ini hanyalah CONTOH agar aplikasi bisa dicoba.
// Ganti dengan norma resmi (Nurhidayah 2024, Saputro 2018, atau hasil validasi ahli)
// lewat halaman Admin > Norma.

export const KELOMPOK = [
  { id: 'kekuatan', nama: 'Kekuatan' },
  { id: 'dayatahan', nama: 'Daya tahan' },
  { id: 'dayaledak', nama: 'Daya ledak' },
  { id: 'kecepatan', nama: 'Kecepatan' },
  { id: 'kelincahan', nama: 'Kelincahan' },
  { id: 'kelenturan', nama: 'Kelenturan' },
];

export const KATEGORI = [
  { kode: 'SK', nama: 'Sangat Kurang', poin: 1 },
  { kode: 'K', nama: 'Kurang', poin: 2 },
  { kode: 'C', nama: 'Cukup', poin: 3 },
  { kode: 'B', nama: 'Baik', poin: 4 },
  { kode: 'SB', nama: 'Sangat Baik', poin: 5 },
];

// arah 'tinggi' = makin besar makin baik; 'rendah' = makin kecil makin baik (waktu/jarak).
// sisi = true: dicatat kiri dan kanan, nilai penilaian = kiri + kanan.
// base = batas kategori contoh untuk kelompok usia dewasa muda (hanya untuk membuat norma contoh).
const T = (id, nama, satuan, arah, kelompok, base, sisi = false) => ({ id, nama, satuan, arah, kelompok, base, sisi });

export const TES_DEFAULT = [
  T('push_up', 'Push Up', 'kali', 'tinggi', ['kekuatan', 'dayatahan'], [10, 20, 30, 40]),
  T('sit_up', 'Sit Up', 'kali', 'tinggi', ['kekuatan', 'dayatahan'], [15, 25, 35, 45]),
  T('plank', 'Plank', 'detik', 'tinggi', ['kekuatan', 'dayatahan'], [20, 40, 60, 90]),
  T('wall_squat', 'Wall Squat', 'detik', 'tinggi', ['kekuatan', 'dayatahan'], [15, 30, 45, 60]),
  T('vo2max', 'Vo2Max (Bleep test, level)', 'level', 'tinggi', ['dayatahan'], [3, 5, 7, 9]),
  T('sprint_20m', 'Sprint 20 m', 'detik', 'rendah', ['dayaledak', 'kecepatan'], [3.4, 3.7, 4.0, 4.4]),
  T('illinois', 'Illinois Agility', 'detik', 'rendah', ['kecepatan', 'kelincahan'], [16.5, 18.5, 20.5, 23]),
  T('sit_reach', 'Sit & Reach', 'cm', 'tinggi', ['kelenturan'], [5, 10, 15, 20]),
  T('split', 'Split Test (jarak pangkal ke lantai)', 'cm', 'rendah', ['kelenturan'], [5, 15, 25, 35]),
  T('td', 'Tendangan Depan (TD), kiri + kanan', 'kali', 'tinggi', ['dayaledak', 'kecepatan', 'kelincahan'], [10, 20, 30, 40], true),
  T('ts', 'Tendangan Sabit (TS), kiri + kanan', 'kali', 'tinggi', ['dayaledak', 'kecepatan', 'kelincahan'], [10, 20, 30, 40], true),
  T('tt', 'Tendangan T (TT), kiri + kanan', 'kali', 'tinggi', ['dayaledak', 'kecepatan', 'kelincahan'], [10, 20, 30, 40], true),
];

// Kelompok usia CONTOH mengikuti program PHP lama (dini_1, dini, pra_remaja, remaja, dewasa).
// Sesuaikan dengan proposal (Admin > Pengaturan menyimpannya ke database).
export const USIA_DEFAULT = [
  { id: 'dini_1', nama: 'Dini 1 (5-8 tahun)', min: 5, max: 8, dini: true },
  { id: 'dini', nama: 'Dini (9-11 tahun)', min: 9, max: 11, dini: true },
  { id: 'pra_remaja', nama: 'Pra Remaja (12-14 tahun)', min: 12, max: 14, dini: false },
  { id: 'remaja', nama: 'Remaja (15-17 tahun)', min: 15, max: 17, dini: false },
  { id: 'dewasa', nama: 'Dewasa (18 tahun ke atas)', min: 18, max: 99, dini: false },
];

const FAKTOR_USIA = [0.4, 0.6, 0.8, 1, 1.05];

export function buatNormaContoh(t, usiaList) {
  const out = {};
  usiaList.forEach((u, i) => {
    ['L', 'P'].forEach((jk) => {
      const f = FAKTOR_USIA[Math.min(i, FAKTOR_USIA.length - 1)];
      out[`${u.id}_${jk}`] = t.base.map((b) => {
        const v = t.arah === 'tinggi'
          ? b * f * (jk === 'P' ? 0.85 : 1)
          : b * (1 + (1 - f) * 0.4) * (jk === 'P' ? 1.08 : 1);
        return Math.round(v * 10) / 10;
      });
    });
  });
  return out;
}

export function tesLengkapDefault() {
  return TES_DEFAULT.map((t, i) => {
    const { base, ...meta } = t;
    return { ...meta, urutan: i, norma: buatNormaContoh(t, USIA_DEFAULT) };
  });
}

// ---------- perhitungan ----------

// cut = 4 angka. 'tinggi': batas bawah kategori K, C, B, SB (naik).
// 'rendah': batas atas kategori SB, B, C, K (naik).
export function poinTes(nilai, tes, cut) {
  if (nilai == null || nilai === '' || isNaN(Number(nilai))) return null;
  if (!Array.isArray(cut) || cut.length < 4 || cut.some((c) => c == null || isNaN(Number(c)))) return null;
  const v = Number(nilai);
  if (tes.arah === 'tinggi') {
    let p = 1;
    for (let i = 0; i < 4; i++) if (v >= Number(cut[i])) p = i + 2;
    return p;
  }
  if (v <= Number(cut[0])) return 5;
  if (v <= Number(cut[1])) return 4;
  if (v <= Number(cut[2])) return 3;
  if (v <= Number(cut[3])) return 2;
  return 1;
}

export function hitungUmur(tglLahir, tgl) {
  const a = new Date(tglLahir), b = new Date(tgl);
  if (isNaN(a) || isNaN(b)) return null;
  let u = b.getFullYear() - a.getFullYear();
  const m = b.getMonth() - a.getMonth();
  if (m < 0 || (m === 0 && b.getDate() < a.getDate())) u--;
  return u;
}

export function cariUsia(umur, usiaList) {
  if (umur == null) return null;
  return usiaList.find((u) => umur >= u.min && umur <= u.max) || null;
}

export function hurufDari(x) {
  if (x == null) return '-';
  if (x >= 4.5) return 'A';
  if (x >= 3.5) return 'B';
  if (x >= 2.5) return 'C';
  if (x >= 1.5) return 'D';
  return x > 0 ? 'E' : '-';
}

export function skorKelompok(poinMap, tesList) {
  const out = {};
  KELOMPOK.forEach((k) => {
    const v = tesList.filter((t) => t.kelompok.includes(k.id) && poinMap[t.id] != null).map((t) => poinMap[t.id]);
    out[k.id] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  });
  return out;
}

const rata = (arr) => (arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null);

// hasilList: [{tanggal:'YYYY-MM-DD', nilai:{tesId:angka}, sisi:{tesId:{kiri,kanan}}}]
// Aturan sesuai proposal (Gambar 3.2, Subbab 3.4.2):
//  1. ambil sesi terakhir (maks 6) yang punya hasil; bila sesi kurang dari 6 dipakai semua sesi yang ada,
//  2. tiap angka di tiap sesi diubah menjadi kategori dan poin 1-5 memakai norma sesuai usia (pada tanggal sesi itu) dan jenis kelamin,
//  3. poin tiap tes = rata-rata poin dari sesi yang punya hasil tes itu (sesi tanpa hasil tes itu dilewati),
//  4. nilai tiap kelompok biomotorik = rata-rata poin tes anggotanya (satu tes boleh ada di beberapa kelompok),
//  5. nilai akhir = rata-rata poin semua tes yang punya poin, lalu diubah menjadi huruf A-E.
// Kategori tes pada tabel rekap berasal dari rata-rata poin yang dibulatkan ke bilangan bulat terdekat (0,5 ke atas naik).
export function hitungProfil(anggota, hasilList, tesList, usiaList, jumlahSesi = 6) {
  const urut = [...hasilList].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal))).slice(0, jumlahSesi);
  const sesi = urut.map((h) => {
    const umur = hitungUmur(anggota.tglLahir, h.tanggal);
    const u = cariUsia(umur, usiaList);
    const poin = {};
    const tanpaNorma = [];
    tesList.forEach((t) => {
      const v = h.nilai ? h.nilai[t.id] : null;
      if (v == null || v === '') return;
      const cut = u && t.norma ? t.norma[`${u.id}_${anggota.jk}`] : null;
      const p = poinTes(v, t, cut);
      if (p == null) tanpaNorma.push(t.id); else poin[t.id] = p;
    });
    return { id: h.id, sesiId: h.sesiId || h.id, tanggal: h.tanggal, umur, usia: u, poin, tanpaNorma, nilai: h.nilai || {}, sisi: h.sisi || {}, kelompok: skorKelompok(poin, tesList) };
  });
  const rataNilai = {}, poinTesRata = {}, kategoriTes = {};
  tesList.forEach((t) => {
    const v = sesi.map((s) => s.nilai[t.id]).filter((x) => x != null && x !== '' && !isNaN(Number(x))).map(Number);
    if (v.length) rataNilai[t.id] = rata(v); // rata-rata angka mentah, hanya untuk ditampilkan
    const pv = sesi.map((s) => s.poin[t.id]).filter((x) => x != null);
    if (!pv.length) return;
    const p = rata(pv);
    poinTesRata[t.id] = p;
    kategoriTes[t.id] = KATEGORI[Math.min(5, Math.max(1, Math.floor(p + 0.5))) - 1].kode;
  });
  const kelompok = skorKelompok(poinTesRata, tesList);
  const semuaPoin = Object.values(poinTesRata);
  const akhir = semuaPoin.length ? rata(semuaPoin) : null;
  return { sesi, rataNilai, poinTes: poinTesRata, kategoriTes, kelompok, akhir, huruf: hurufDari(akhir), jumlahSesi: sesi.length };
}

export function kategoriDariPoin(p) {
  if (p == null) return null;
  return KATEGORI[Math.min(4, Math.max(0, Math.round(p) - 1))];
}

// ---------- bank latihan CONTOH (perlu ditinjau ahli) ----------
const B = (kelompok, nama, dosis, untukUsiaDini = false, bersama = false) => ({ kelompok, nama, dosis, untukUsiaDini, bersama });
export const BANK_DEFAULT = [
  B('kekuatan', 'Push-up (lutut atau standar)', '3 set x 8-12 kali, istirahat 60 detik'),
  B('kekuatan', 'Plank', '3 set x 20-40 detik'),
  B('kekuatan', 'Squat dinding bergantian', '3 set x 20 detik', false, true),
  B('kekuatan', 'Merangkak beruang (permainan)', '3 kali x 10 meter', true),
  B('dayatahan', 'Lari ringan berselang', '6 putaran: lari 1 menit, jalan 1 menit', false, true),
  B('dayatahan', 'Skipping (lompat tali)', '3 set x 1 menit'),
  B('dayatahan', 'Kejar-kejaran (tag game)', '3 ronde x 2 menit', true),
  B('dayaledak', 'Lompat squat', '3 set x 8 kali', false, true),
  B('dayaledak', 'Tendangan depan cepat ke target', '3 set x 10 kali tiap kaki'),
  B('dayaledak', 'Lompat katak (permainan)', '3 kali x 10 meter', true),
  B('kecepatan', 'Sprint 10 meter', '6 kali, istirahat 45 detik', false, true),
  B('kecepatan', 'Tendangan sabit cepat', '4 set x 10 detik tiap kaki'),
  B('kecepatan', 'Lomba lari pendek', '5 kali x 10 meter', true),
  B('kelincahan', 'Lari zig-zag antar kerucut', '5 kali', false, true),
  B('kelincahan', 'Pola langkah pencak silat', '4 set x 30 detik'),
  B('kelincahan', 'Lompat petak (engklek)', '4 ronde', true),
  B('kelenturan', 'Peregangan hamstring duduk', '3 kali x tahan 30 detik', false, true),
  B('kelenturan', 'Peregangan split bertahap', '3 kali x tahan 20-30 detik'),
  B('kelenturan', 'Peregangan kupu-kupu (permainan)', '3 kali x tahan 20 detik', true),
  B('kekuatan', 'Gendong teman berjalan (permainan, dengan pengawasan)', '3 kali x 5 meter', true),
  B('dayatahan', 'Lari estafet kelompok', '3 ronde x 2 menit', true),
  B('dayaledak', 'Lompat tali pendek bergantian', '3 set x 20 detik', true),
  B('kecepatan', 'Tangkap bola pantul (reaksi)', '3 set x 10 kali', true),
  B('kelincahan', 'Lari rintangan bantal', '4 kali', true),
  B('kelenturan', 'Peregangan meraih jari kaki (permainan)', '3 kali x tahan 15 detik', true),
];
