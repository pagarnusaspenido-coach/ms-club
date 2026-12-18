// Mesin Saran Otomatis (berbasis aturan). Tidak butuh internet atau layanan luar.
import { KELOMPOK } from './norms.js';

export const CFG_DEFAULT = {
  prioritas: 2.5,       // di bawah ini = prioritas latihan
  baik: 3.5,            // di atas ini = baik
  seimbang: 1.5,        // selisih tertinggi-terendah yang dianggap belum seimbang
  perkembangan: 0.3,    // perubahan nilai yang dianggap naik/turun
  selisihKiriKanan: 0.2,// 20%
  jumlahLatihan: 3,
};

export const CATATAN_KESELAMATAN =
  'Lakukan pemanasan sekitar 10 menit. Hentikan latihan jika terasa nyeri, pusing, atau sesak. Saran ini bukan nasihat medis atau gizi.';

const nama = (id) => (KELOMPOK.find((k) => k.id === id) || { nama: id }).nama;
const f1 = (x) => x.toFixed(1);

export function pilihLatihan(bank, kelompokIds, dini, jumlah, bersama = false) {
  const hasil = [];
  const pakai = new Set();
  const ambil = (g, n) => {
    let c = bank.filter((b) => b.kelompok === g && !!b.untukUsiaDini === !!dini);
    if (!c.length) c = bank.filter((b) => b.kelompok === g);
    if (bersama) c = [...c.filter((b) => b.bersama), ...c.filter((b) => !b.bersama)];
    for (const b of c) {
      if (hasil.length >= jumlah || n <= 0) break;
      const key = b.kelompok + '|' + b.nama;
      if (pakai.has(key)) continue;
      pakai.add(key); hasil.push(b); n--;
    }
  };
  kelompokIds.forEach((g, i) => ambil(g, i === 0 ? 2 : 1));
  // isi sisa jika masih kurang
  kelompokIds.forEach((g) => ambil(g, jumlah));
  return hasil.slice(0, jumlah);
}

// profil = hasil hitungProfil(); dini = true jika atlet usia dini
export function saranAtlet(profil, dini, bank, cfgIn, tesList) {
  const cfg = { ...CFG_DEFAULT, ...(cfgIn || {}) };
  const ringkasan = [];
  const urut = KELOMPOK.map((k) => ({ ...k, skor: profil.kelompok[k.id] })).filter((k) => k.skor != null).sort((a, b) => a.skor - b.skor);
  if (!urut.length) {
    return { ringkasan: [{ jenis: 'info', teks: 'Belum ada data tes yang bisa dinilai. Pastikan norma sudah tersedia untuk usia dan jenis kelamin atlet.' }], latihan: [], keselamatan: CATATAN_KESELAMATAN, prioritas: [] };
  }
  const terendah = urut[0];
  ringkasan.push({ jenis: 'prioritas', teks: `Prioritas latihan: ${terendah.nama.toLowerCase()} (${f1(terendah.skor)}).` });
  urut.forEach((k) => {
    const status = k.skor < cfg.prioritas ? 'perlu menjadi prioritas' : k.skor < cfg.baik ? 'cukup, terus ditingkatkan' : 'baik, pertahankan';
    ringkasan.push({ jenis: 'status', teks: `${k.nama}: ${status} (${f1(k.skor)}).` });
  });
  const tertinggi = urut[urut.length - 1];
  if (urut.length > 1 && tertinggi.skor - terendah.skor >= cfg.seimbang) {
    ringkasan.push({ jenis: 'seimbang', teks: `Profil belum seimbang: ${tertinggi.nama.toLowerCase()} jauh lebih tinggi daripada ${terendah.nama.toLowerCase()}.` });
  }
  if (profil.sesi.length >= 2) {
    const [terakhir, ...sebelum] = profil.sesi;
    KELOMPOK.forEach((k) => {
      const now = terakhir.kelompok[k.id];
      const prev = sebelum.map((s) => s.kelompok[k.id]).filter((x) => x != null);
      if (now == null || !prev.length) return;
      const beda = now - prev.reduce((a, b) => a + b, 0) / prev.length;
      if (beda >= cfg.perkembangan) ringkasan.push({ jenis: 'naik', teks: `${k.nama} naik dibanding sesi sebelumnya.` });
      else if (beda <= -cfg.perkembangan) ringkasan.push({ jenis: 'turun', teks: `${k.nama} turun dibanding sesi sebelumnya.` });
    });
  }
  const terakhir = profil.sesi[0];
  if (terakhir) {
    tesList.filter((t) => t.sisi).forEach((t) => {
      const s = terakhir.sisi[t.id];
      if (!s) return;
      const kiri = Number(s.kiri), kanan = Number(s.kanan);
      const maks = Math.max(kiri, kanan);
      if (!(maks > 0) || isNaN(kiri) || isNaN(kanan)) return;
      const beda = Math.abs(kiri - kanan) / maks;
      if (beda > cfg.selisihKiriKanan) {
        ringkasan.push({ jenis: 'sisi', teks: `${t.nama.replace(' (kiri + kanan)', '')}: sisi ${kiri < kanan ? 'kiri' : 'kanan'} lebih lemah (selisih ${Math.round(beda * 100)}%).` });
      }
    });
  }
  let sasaran = urut.filter((k) => k.skor < cfg.baik).slice(0, 2).map((k) => k.id);
  if (!sasaran.length) sasaran = [terendah.id];
  if (sasaran.length < 2 && urut[1]) sasaran.push(urut[1].id);
  const latihan = pilihLatihan(bank, sasaran, dini, cfg.jumlahLatihan, false);
  return { ringkasan, latihan, keselamatan: CATATAN_KESELAMATAN, prioritas: sasaran };
}

// profils = array hasil hitungProfil() satu per atlet
export function saranKontingen(profils, bank, cfgIn) {
  const cfg = { ...CFG_DEFAULT, ...(cfgIn || {}) };
  const rata = {}, bawah = {}, n = {};
  KELOMPOK.forEach((k) => {
    const v = profils.map((p) => p.kelompok[k.id]).filter((x) => x != null);
    n[k.id] = v.length;
    rata[k.id] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    bawah[k.id] = v.filter((x) => x < cfg.prioritas).length;
  });
  const urut = KELOMPOK.map((k) => ({ ...k, skor: rata[k.id] })).filter((k) => k.skor != null).sort((a, b) => a.skor - b.skor);
  const ringkasan = [];
  if (!urut.length) {
    return { rata, bawah, n, ringkasan: [{ jenis: 'info', teks: 'Belum ada data tes atlet di ranting ini.' }], latihan: [], keselamatan: CATATAN_KESELAMATAN, prioritas: [] };
  }
  ringkasan.push({ jenis: 'prioritas', teks: `Prioritas latihan bersama: ${urut[0].nama.toLowerCase()} (rata-rata ${f1(urut[0].skor)}).` });
  urut.slice(0, 2).forEach((k) => {
    if (bawah[k.id] > 0) ringkasan.push({ jenis: 'jumlah', teks: `${k.nama}: ${bawah[k.id]} dari ${n[k.id]} atlet berada di bawah Cukup.` });
  });
  const sasaran = urut.slice(0, 2).map((k) => k.id);
  const latihan = pilihLatihan(bank, sasaran, false, cfg.jumlahLatihan, true);
  return { rata, bawah, n, ringkasan, latihan, keselamatan: CATATAN_KESELAMATAN, prioritas: sasaran };
}
