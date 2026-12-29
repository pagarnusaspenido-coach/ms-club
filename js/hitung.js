// Perhitungan nilai (tanpa Firebase dan tanpa DOM, sehingga bisa diuji dengan Node).
export const TINGKATAN = ['Dasar', 'Putih', 'Kuning', 'Merah', 'Biru', 'Cokelat', 'Hitam I', 'Hitam II', 'Hitam III'];
// Sabuk sekarang bisa "Pemula" (belum bersabuk). Pemula menempuh UPS (ujian pengambilan sabuk), yang lain UKT (ujian kenaikan tingkat).
export const PEMULA = 'Pemula';
export const SABUK_KINI = [PEMULA, ...TINGKATAN];
// Semua soal dan target memakai tingkatan tujuan ("naik ke"), bukan sabuk sekarang.
export const tingkatUji = (p) => p.naikKe || p.sabuk;
export const kalimatUjian = (p) => (p.sabuk === PEMULA ? `Ujian Pengambilan Sabuk ${tingkatUji(p)}` : `Ujian Kenaikan Tingkat dari ${p.sabuk} ke ${tingkatUji(p)}`);
// Angka paling besar yang boleh diisi. Boleh melebihi target, nilainya tetap berhenti di 100.
export const batasIsi = (k, id) => (k === 'seni' ? (id === 'tunggal' ? 14 : 9) : k === 'teknik' ? 1000 : 10000);
export const FISIK = [['pushup', 'Push up'], ['situp', 'Sit up'], ['backup', 'Back up'], ['squat', 'Squat jump'], ['roll', 'Roll'], ['lari', 'Lari (meter)']];
export const TEKNIK = [['kuda', 'Kuda-kuda'], ['pukulan', 'Pukulan'], ['tendangan', 'Tendangan'], ['serangan', 'Teknik serangan'], ['bertahan', 'Teknik bertahan'], ['jatuhan', 'Teknik jatuhan']];
export const SENI = [['tunggal', 'Seni tunggal'], ['paket', 'Jurus paket']];
export const KOMPONEN = [['fisik', 'Fisik'], ['teknik', 'Teknik'], ['tunggal', 'Seni tunggal'], ['paket', 'Jurus paket'], ['tulis', 'Tes tulis']];
export const BIDANG = { fisik: 'fisik', teknik: 'teknik', seni: 'jurus' }; // nama kolom di dokumen nilai

// Target bawaan per tingkatan: jumlah yang bernilai 100. Semuanya bisa diubah admin di Pengaturan.
const per = (f) => Object.fromEntries(TINGKATAN.map((s, i) => [s, f(i)]));
export const TARGET_BAWAAN = {
  target: per((i) => ({ pushup: 20 + i * 4, situp: 25 + i * 4, backup: 25 + i * 4, squat: 25 + i * 4, roll: 5 + i * 2, lari: 800 + i * 100 })),
  // Kuda-kuda, pukulan, tendangan tetap mulai Putih; serangan dan bertahan naik 2, jatuhan naik 1 tiap sabuk.
  targetTeknik: per((i) => ({ kuda: i ? 6 : 3, pukulan: i ? 10 : 7, tendangan: i ? 10 : 7, serangan: 1 + i * 2, bertahan: 1 + i * 2, jatuhan: 1 + i })),
  targetSeni: per((i) => ({ tunggal: [3, 7, 11][i] || 14, paket: 9 })),
  targetTulis: per(() => ({ benar: 20 })),
  targetKrp: per((i) => ({ benar: 200 + i * 5 })),
};
export const UJIAN_BAWAAN = {
  nama: '', tanggal: '', lokasi: '', pendaftaran: true, lariAktif: false, krpAktif: false, batasKeluar: 3, minSertifikat: 'B', nomorAkhir: 0,
  krp: { lajur: 20, detik: 30, perLajur: 12 }, bobot: { fisik: 20, teknik: 20, tunggal: 20, paket: 20, tulis: 20 }, ...TARGET_BAWAAN,
};
export function lengkapiUjian(u) {
  const h = { ...UJIAN_BAWAAN, ...u, krp: { ...UJIAN_BAWAAN.krp, ...(u.krp || {}) } };
  // Ujian yang dibuat dengan versi pertama masih memakai bobot "seni" dan "kraepelin".
  const b = u.bobot || {}; h.bobot = Object.fromEntries(KOMPONEN.map(([k]) => [k, b[k] ?? (['tunggal', 'paket'].includes(k) ? b.seni : undefined) ?? 20]));
  // Target teknik versi lama (0-100, tanpa jatuhan) diganti target jumlah teknik yang baru.
  const tk = u.targetTeknik; if (tk && !Object.values(tk).some((x) => x && x.jatuhan)) u = { ...u, targetTeknik: {} };
  for (const k of Object.keys(TARGET_BAWAAN)) h[k] = Object.fromEntries(TINGKATAN.map((s) => [s, { ...TARGET_BAWAAN[k][s], ...((u[k] || {})[s] || {}) }]));
  return h;
}
export const itemFisik = (u) => FISIK.filter(([k]) => k !== 'lari' || u.lariAktif);
export const itemKomponen = (u, k) => (k === 'fisik' ? itemFisik(u) : k === 'teknik' ? TEKNIK : k === 'seni' ? SENI : []);
const KOLOM_TARGET = { fisik: 'target', teknik: 'targetTeknik', seni: 'targetSeni' };
export const targetItem = (u, sabuk, k, id) => Number(((u[KOLOM_TARGET[k]] || {})[sabuk] || {})[id]) || 0;

const jepit = (x) => Math.max(0, Math.min(100, x));
const angka = (x) => typeof x === 'number' && Number.isFinite(x);
// Semua hasil dihitung dengan cara yang sama: hasil dibagi target, dikali 100, paling tinggi 100.
export const skorItem = (u, sabuk, k, id, hasil) => { if (!angka(hasil)) return null; const t = targetItem(u, sabuk, k, id); return t > 0 ? jepit(hasil / t * 100) : 0; };
// Tes tulis manual diisi jumlah jawaban benar. Isian versi lama (kolom skor) dibaca sebagai jumlah benar juga.
export const targetTulis = (u, sabuk) => Number(((u.targetTulis || {})[sabuk] || {}).benar) || 20;
export const benarManual = (t) => t.benar ?? t.skor;
export function skorTulis(u, sabuk, t) {
  if (!t) return null; if (t.manual) return angka(benarManual(t)) ? jepit(benarManual(t) / targetTulis(u, sabuk) * 100) : null; if (!angka(t.benar) || !t.total) return null;
  const target = Math.min(Number(((u.targetTulis || {})[sabuk] || {}).benar) || t.total, t.total); // target tidak lebih besar dari jumlah soal sesi
  return jepit(t.benar / target * 100);
}
// Batas kategori sama dengan MS CLUB (poin 1-5 dengan batas 1,5 / 2,5 / 3,5 / 4,5), dipindahkan ke skala 100.
export const KATEGORI = [[90, 'SB', 'Sangat Baik'], [70, 'B', 'Baik'], [50, 'C', 'Cukup'], [30, 'K', 'Kurang'], [-1, 'SK', 'Sangat Kurang']];
export const kategori = (x) => (x == null ? null : KATEGORI.find(([b]) => x + 1e-9 >= b)[1]);

// Item yang belum diisi dihitung 0 pada nilai, tetapi ditandai belum lengkap.
export function hitungNilai(n, u, sabuk) {
  n = n || {}; const hasil = {}; let total = 0, bobot = 0, lengkap = true, ada = false;
  for (const [k] of KOMPONEN) {
    let nilai = null, penuh;
    if (k === 'tulis') nilai = skorTulis(u, sabuk, n.tulis);
    else if (k === 'tunggal' || k === 'paket') nilai = skorItem(u, sabuk, 'seni', k, (n.jurus || {})[k]);
    if (k === 'fisik' || k === 'teknik') {
      const skor = itemKomponen(u, k).map(([id]) => skorItem(u, sabuk, k, id, (n[k] || {})[id])); penuh = skor.every((x) => x !== null);
      if (skor.some((x) => x !== null)) nilai = skor.reduce((a, x) => a + (x ?? 0), 0) / skor.length;
    } else penuh = nilai !== null;
    const b = Number(u.bobot[k]) || 0; bobot += b; total += (nilai ?? 0) * b;
    if (b > 0 && !penuh) lengkap = false; if (nilai !== null) ada = true;
    hasil[k] = { nilai, penuh };
  }
  const akhir = bobot > 0 ? total / bobot : 0;
  return { ...hasil, akhir, kategori: ada ? kategori(akhir) : null, lengkap, ada, krp: u.krpAktif ? hitungKrp(n.kraepelin, u, sabuk) : null };
}
// Kraepelin berdiri sendiri dan tidak ikut nilai akhir. Kategori dari persen target penuh sesi, lulus dari batas tingkatan.
export function hitungKrp(k, u, sabuk) {
  if (!k || !angka(k.benar)) return null;
  const lajur = k.lajur || u.krp.lajur, penuh = lajur * (k.perLajur || u.krp.perLajur), persen = jepit(k.benar / penuh * 100);
  const batas = Math.round((Number(((u.targetKrp || {})[sabuk] || {}).benar) || 0) * lajur / u.krp.lajur);
  return { benar: k.benar, salah: k.salah || 0, penuh, persen, kategori: kategori(persen), batas, lulus: k.benar >= batas };
}

// daftar: [{id, nama, ranting, sabuk, gugur, h}] -> diberi peringkat; peserta gugur di bawah tanpa peringkat.
export function peringkat(daftar) {
  const ikut = daftar.filter((x) => !x.gugur).sort((a, b) => b.h.akhir - a.h.akhir || String(a.nama).localeCompare(String(b.nama)));
  ikut.forEach((x, i) => { x.rank = i > 0 && Math.abs(ikut[i - 1].h.akhir - x.h.akhir) < 1e-9 ? ikut[i - 1].rank : i + 1; });
  const gugur = daftar.filter((x) => x.gugur).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
  gugur.forEach((x) => { x.rank = null; });
  return [...ikut, ...gugur];
}
export function peringkatRanting(daftar) {
  const m = new Map();
  daftar.forEach((x) => {
    const r = m.get(x.ranting) || { ranting: x.ranting, peserta: 0, gugur: 0, jumlah: 0, terbaik: null };
    if (x.gugur) r.gugur++; else { r.peserta++; r.jumlah += x.h.akhir; if (!r.terbaik || x.h.akhir > r.terbaik.h.akhir) r.terbaik = x; }
    m.set(x.ranting, r);
  });
  const ds = [...m.values()].map((r) => ({ ...r, rata: r.peserta ? r.jumlah / r.peserta : 0 })).sort((a, b) => b.rata - a.rata || b.peserta - a.peserta);
  ds.forEach((r, i) => { r.rank = i > 0 && Math.abs(ds[i - 1].rata - r.rata) < 1e-9 ? ds[i - 1].rank : i + 1; });
  return ds;
}
// Gugur: ditandai Absen, atau tidak tercatat hadir sampai sesi berakhir (sesi sebelum ia mendaftar tidak dihitung).
export const cekGugur = (p, sesi, status, kini) => sesi.some((s) => s.sabuk.includes(p.sabuk) && (status(s.id) === 'absen' || (s.selesaiMs < kini && s.selesaiMs > (p.daftarMs || 0) && status(s.id) !== 'present')));

// Alasan sertifikat belum bisa diunduh, atau '' bila sudah boleh.
export const cukupPredikat = (k, min) => { const u = KATEGORI.map(([, a]) => a); return u.includes(k) && u.indexOf(k) <= u.indexOf(min); };
export function statusSertifikat(p, h, gugur, u) {
  if (gugur) return 'gugur'; if (!p.lunas) return 'bayar'; if (!h.lengkap) return 'lengkap'; if (!cukupPredikat(h.kategori, u.minSertifikat)) return 'remedi';
  return p.sertifikat === h.kategori ? 'sudah' : 'siap'; // predikat yang berubah setelah diunduh dianggap siap lagi
}
export function halanganSertifikat(p, h, gugur, u) {
  if (gugur) return 'Tidak hadir (gugur).'; if (!p.lunas) return 'Belum bayar.'; if (!h.lengkap) return 'Nilai belum lengkap.';
  return cukupPredikat(h.kategori, u.minSertifikat) ? '' : `Predikat ${h.kategori} belum mencapai ${u.minSertifikat}. Remedi dahulu ke pelatih.`;
}

// ---------- tes tulis ----------
export function nilaiTulis(jawaban, kunci) {
  const total = kunci.length; let benar = 0;
  kunci.forEach((k, i) => { if (jawaban && jawaban['s' + i] === k) benar++; });
  return { benar, total };
}

// ---------- acak berbenih ----------
export function acakBenih(teks) {
  let h = 2166136261;
  for (let i = 0; i < teks.length; i++) { h ^= teks.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h |= 0; h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function urutanAcak(n, benih) {
  const r = acakBenih(benih), a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- Kraepelin ----------
// Tiap lajur berisi angka 1-9. Dua angka berdekatan dijumlahkan, yang ditulis hanya angka satuannya.
export const angkaPerLajur = (detik) => Math.min(120, detik * 2 + 2);
export function lajurKraepelin(benih, lajur, detik) {
  const r = acakBenih(`${benih}|${lajur}`);
  return Array.from({ length: angkaPerLajur(detik) }, () => 1 + Math.floor(r() * 9));
}
export function nilaiKraepelin(jawaban, benih, jumlahLajur, detik) {
  let benar = 0, salah = 0;
  for (let k = 0; k < jumlahLajur; k++) {
    const a = lajurKraepelin(benih, k, detik), j = String((jawaban || {})['k' + k] || ''); 
    for (let i = 0; i < j.length && i < a.length - 1; i++) { if (Number(j[i]) === (a[i] + a[i + 1]) % 10) benar++; else salah++; }
  }
  return { benar, salah };
}
