// Gemini dipanggil langsung dari browser pelatih/admin (tanpa Cloud Functions/Blaze).
// Kunci disimpan di Firestore dokumen rahasia/gemini: hanya admin yang boleh menulis, hanya admin dan pelatih yang masuk yang boleh membaca.
// Data yang dikirim ke Gemini hanya angka dan pilihan tetap, TANPA nama atau identitas atlet.
import { F, S, db } from './state.js';

const { doc, getDoc } = F;
const MODEL_BAWAAN = 'gemini-3.5-flash-lite';
const JEDA_DETIK = 20;
let kunciCache = null; let terakhir = 0;

const KELOMPOK = ['kekuatan', 'dayatahan', 'dayaledak', 'kecepatan', 'kelincahan', 'kelenturan'];
const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const NAMA = { kekuatan: 'kekuatan', dayatahan: 'daya tahan', dayaledak: 'daya ledak', kecepatan: 'kecepatan', kelincahan: 'kelincahan', kelenturan: 'kelenturan' };

const angka = (v, min, max) => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error('Data tidak valid.');
  return Math.round(n * 100) / 100;
};
const skorKelompok = (obj) => {
  if (!obj || typeof obj !== 'object') throw new Error('Data tidak valid.');
  return Object.fromEntries(KELOMPOK.map((k) => [k, angka(obj[k], 0, 5)]));
};
const daftarKelompok = (arr) => (Array.isArray(arr) ? arr.filter((x) => KELOMPOK.includes(x)).slice(0, 6) : []);

function promptAtlet(d) {
  const baris = KELOMPOK.map((k) => `- ${NAMA[k]}: ${d.kelompok[k] == null ? 'belum ada data' : d.kelompok[k] + ' dari 5'}`).join('\n');
  const fisik = [d.tinggi ? `tinggi ${d.tinggi} cm` : null, d.berat ? `berat ${d.berat} kg` : null].filter(Boolean).join(', ');
  return `Kamu adalah asisten pelatih pencak silat. Susun catatan pembinaan mandiri untuk seorang atlet, yang akan diperiksa pelatih sebelum dikirim.
Data atlet (tanpa identitas): usia ${d.usia ?? 'tidak diketahui'} tahun, jenis kelamin ${d.jk === 'P' ? 'perempuan' : 'laki-laki'}${fisik ? ', ' + fisik : ''}.
Nilai kemampuan biomotorik (skala 1 sampai 5, rata-rata ${d.jumlahSesi} sesi tes terakhir), nilai akhir ${d.akhir ?? 'belum ada'} (huruf ${d.huruf || '-'}):
${baris}
Prioritas dari sistem aturan: ${d.prioritas.map((k) => NAMA[k]).join(', ') || 'belum ada'}.
Aturan jawaban:
- Bahasa Indonesia sederhana, maksimal 350 kata, dengan empat bagian berjudul: "Program latihan mandiri harian", "Pola makan", "Istirahat dan tidur", "Yang perlu dihindari".
- Program latihan mandiri harian: susun rutinitas harian yang bisa dilakukan sendiri di rumah (pemanasan, 3 sampai 4 latihan dengan set/ulangan atau durasi, pendinginan), tekankan kelompok kemampuan paling rendah.
- Pola makan: saran umum dan aman untuk atlet seusianya (jadwal makan, protein, karbohidrat, sayur/buah, minum air). Jangan memberi diet ketat atau menurunkan berat badan.
- Istirahat: durasi tidur yang disarankan menurut usia dan hari istirahat dari latihan berat.
- Yang perlu dihindari: contoh latihan berlebihan, begadang, suplemen tanpa anjuran dokter, latihan saat nyeri atau demam.
- Jika usia di bawah 12 tahun, gunakan bentuk permainan dan beban tubuh saja.
- Sertakan pengingat pemanasan dan berhenti jika nyeri. Jangan memberi diagnosis atau nasihat medis; untuk keluhan kesehatan sarankan bertanya kepada tenaga kesehatan.
- Jangan meminta atau menyebut nama atau data pribadi.`;
}

function promptRanting(d) {
  const baris = KELOMPOK.map((k) => `- ${NAMA[k]}: rata-rata ${d.rata[k] == null ? 'belum ada data' : d.rata[k] + ' dari 5'}, ${d.bawahCukup[k] ?? 0} atlet di bawah Cukup`).join('\n');
  const jadwal = d.jadwal.length ? d.jadwal.map((j) => `${j.hari} ${j.menit} menit`).join(', ') : 'belum ada';
  return `Kamu adalah asisten pelatih pencak silat. Buat saran program latihan bersama untuk satu kelompok (ranting) yang menyesuaikan jadwal latihan mereka.
Jumlah atlet yang punya data: ${d.jumlahAtlet} (putra ${d.jumlahL}, putri ${d.jumlahP}). Nilai rata-rata kemampuan biomotorik (skala 1 sampai 5):
${baris}
Prioritas dari sistem aturan: ${d.prioritas.map((k) => NAMA[k]).join(', ') || 'belum ada'}.
Jadwal latihan mingguan: ${jadwal}. Total ${d.menitPerMinggu} menit per minggu.
Aturan jawaban:
- Bahasa Indonesia sederhana, maksimal 300 kata.
- Bagi isi latihan menurut hari dan durasi pada jadwal (misalnya hari pertama fokus kekuatan, hari kedua fokus daya tahan), lengkap dengan pemanasan, inti 3 sampai 4 latihan bertakaran, dan pendinginan sesuai menit yang tersedia.
- Tekankan kelompok kemampuan yang paling rendah, dan sesuaikan untuk atlet usia campuran.
- Jangan memberi diagnosis, nasihat medis, atau saran diet. Jangan menyebut nama atau data pribadi.`;
}


async function ambilKunci() {
  if (kunciCache) return kunciCache;
  let d;
  try { d = await getDoc(doc(db, 'rahasia', 'gemini')); } catch (e) { throw new Error('Tidak diizinkan membaca kunci Gemini. Pastikan aturan Firestore terbaru sudah dipublikasikan.'); }
  const k = d.exists() ? String(d.data().kunci || '').trim() : '';
  if (!k) throw new Error('Kunci Gemini belum dimasukkan admin (menu Konfigurasi AI).');
  kunciCache = k; return k;
}
export const lupakanKunci = () => { kunciCache = null; };

// payload: sama seperti sebelumnya (scope 'atlet' | 'ranting' | 'uji'). Mengembalikan { data: { teks, model } }.
export async function tanyaGemini(d) {
  if (S.fitur && S.fitur.gemini === false) throw new Error('Fitur AI dimatikan admin.');
  const sisa = JEDA_DETIK - Math.floor((Date.now() - terakhir) / 1000);
  if (sisa > 0) throw new Error(`Tunggu ${sisa} detik sebelum meminta lagi.`);
  let teksPrompt;
  if (d.scope === 'atlet') {
    teksPrompt = promptAtlet({
      usia: angka(d.usia, 3, 99), jk: d.jk === 'P' ? 'P' : 'L', kelompok: skorKelompok(d.kelompok), tinggi: angka(d.tinggi, 30, 250), berat: angka(d.berat, 5, 250),
      akhir: angka(d.akhir, 0, 5), huruf: ['A', 'B', 'C', 'D', 'E', '-'].includes(d.huruf) ? d.huruf : '-', jumlahSesi: angka(d.jumlahSesi, 0, 6) ?? 0, prioritas: daftarKelompok(d.prioritas),
    });
  } else if (d.scope === 'ranting') {
    const bawah = {}; KELOMPOK.forEach((k) => { bawah[k] = angka(d.bawahCukup && d.bawahCukup[k], 0, 1000) ?? 0; });
    const jadwal = (Array.isArray(d.jadwal) ? d.jadwal : []).slice(0, 14).map((j) => ({ hari: HARI.includes(j && j.hari) ? j.hari : 'Hari latihan', menit: angka(j && j.menit, 0, 600) ?? 0 }));
    const data = { jumlahAtlet: angka(d.jumlahAtlet, 0, 1000) ?? 0, jumlahL: angka(d.jumlahL, 0, 1000) ?? 0, jumlahP: angka(d.jumlahP, 0, 1000) ?? 0, rata: skorKelompok(d.rata), bawahCukup: bawah, prioritas: daftarKelompok(d.prioritas), jadwal, menitPerMinggu: angka(d.menitPerMinggu, 0, 6000) ?? 0 };
    if (!data.jumlahAtlet) throw new Error('Belum ada data tes di ranting ini.');
    if (!data.jadwal.length) throw new Error('Jadwal latihan belum diisi.');
    teksPrompt = promptRanting(data);
  } else if (d.scope === 'uji') teksPrompt = 'Balas hanya dengan kata: OK';
  else throw new Error('Jenis permintaan tidak dikenal.');

  const kunci = await ambilKunci();
  const model = String((S.fitur && S.fitur.model) || MODEL_BAWAAN).replace(/[^a-zA-Z0-9._-]/g, '');
  terakhir = Date.now();
  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': kunci },
      body: JSON.stringify({ contents: [{ parts: [{ text: teksPrompt }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 1800 } }),
    });
  } catch (e) { throw new Error('Tidak dapat menghubungi Gemini. Periksa koneksi internet.'); }
  if (!res.ok) {
    let rincian = ''; try { rincian = ((await res.json()).error || {}).message || ''; } catch (e) { /* abaikan */ }
    const peta = { 400: 'Kunci API tidak valid atau permintaan salah', 403: 'Kunci ditolak (periksa pembatasan kunci/referrer)', 404: 'Nama model tidak ditemukan', 429: 'Batas pemakaian gratis tercapai, coba lagi nanti' };
    throw new Error(`Gemini menolak (${res.status}): ${peta[res.status] || 'kesalahan'}. ${String(rincian).slice(0, 140)}`);
  }
  const json = await res.json();
  const teks = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts ? json.candidates[0].content.parts.map((x) => x.text || '').join('').trim() : '';
  if (!teks) throw new Error('Jawaban Gemini kosong. Coba lagi.');
  return { data: { teks: teks.slice(0, 5500), model } };
}
