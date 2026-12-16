// Cloud Function "saranGemini": perantara aman antara halaman web dan Gemini.
// - Kunci Gemini disimpan sebagai secret Firebase, TIDAK ada di halaman atau repositori.
// - Hanya pelatih (ranting yang sama) atau admin yang boleh memanggil.
// - Data yang diterima hanya angka dan pilihan tetap (tanpa nama atau identitas).
// - Hasil disimpan sebagai draf berstatus "menunggu" untuk ditinjau pelatih.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

const REGION = 'us-central1'; // samakan dengan functionsRegion di js/firebase-config.js
const MODEL_BAWAAN = 'gemini-2.5-flash';
const JEDA_DETIK = 20;
const KELOMPOK = ['kekuatan', 'dayatahan', 'dayaledak', 'kecepatan', 'kelincahan', 'kelenturan'];
const NAMA = { kekuatan: 'kekuatan', dayatahan: 'daya tahan', dayaledak: 'daya ledak', kecepatan: 'kecepatan', kelincahan: 'kelincahan', kelenturan: 'kelenturan' };

const angka = (v, min, max) => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpsError('invalid-argument', 'Data tidak valid.');
  return Math.round(n * 100) / 100;
};
const skorKelompok = (obj) => {
  if (!obj || typeof obj !== 'object') throw new HttpsError('invalid-argument', 'Data tidak valid.');
  return Object.fromEntries(KELOMPOK.map((k) => [k, angka(obj[k], 0, 5)]));
};
const daftarKelompok = (arr) => (Array.isArray(arr) ? arr.filter((x) => KELOMPOK.includes(x)).slice(0, 6) : []);

function promptAtlet(d) {
  const baris = KELOMPOK.map((k) => `- ${NAMA[k]}: ${d.kelompok[k] == null ? 'belum ada data' : d.kelompok[k] + ' dari 5'}`).join('\n');
  return `Kamu adalah asisten pelatih pencak silat. Buat saran program latihan tambahan yang dilakukan atlet sendiri di rumah.
Data atlet (tanpa identitas): usia ${d.usia ?? 'tidak diketahui'} tahun, jenis kelamin ${d.jk === 'P' ? 'perempuan' : 'laki-laki'}.
Nilai kemampuan biomotorik (skala 1 sampai 5, rata-rata ${d.jumlahSesi} sesi tes terakhir), nilai akhir ${d.akhir ?? 'belum ada'} (huruf ${d.huruf || '-'}):
${baris}
Prioritas dari sistem aturan: ${d.prioritas.map((k) => NAMA[k]).join(', ') || 'belum ada'}.
Aturan jawaban:
- Bahasa Indonesia sederhana, maksimal 220 kata.
- Beri 3 sampai 4 latihan yang aman, tiap latihan dengan takaran (set, ulangan atau durasi) dan alasan singkat.
- Jika usia di bawah 12 tahun, gunakan bentuk permainan dan beban tubuh saja.
- Sertakan pengingat pemanasan dan berhenti jika nyeri. Jangan memberi diagnosis, nasihat medis, atau saran diet.
- Jangan meminta atau menyebut nama atau data pribadi.`;
}

function promptRanting(d) {
  const baris = KELOMPOK.map((k) => `- ${NAMA[k]}: rata-rata ${d.rata[k] == null ? 'belum ada data' : d.rata[k] + ' dari 5'}, ${d.bawahCukup[k] ?? 0} atlet di bawah Cukup`).join('\n');
  return `Kamu adalah asisten pelatih pencak silat. Buat saran program latihan bersama untuk satu sesi latihan mingguan satu kelompok (ranting).
Jumlah atlet yang punya data: ${d.jumlahAtlet}. Nilai rata-rata kemampuan biomotorik (skala 1 sampai 5):
${baris}
Prioritas dari sistem aturan: ${d.prioritas.map((k) => NAMA[k]).join(', ') || 'belum ada'}.
Aturan jawaban:
- Bahasa Indonesia sederhana, maksimal 250 kata.
- Susun satu sesi latihan bersama (pemanasan, inti 3 sampai 4 latihan dengan takaran, pendinginan) yang cocok untuk atlet dengan usia campuran.
- Tekankan kelompok kemampuan yang paling rendah.
- Jangan memberi diagnosis, nasihat medis, atau saran diet. Jangan menyebut nama atau data pribadi.`;
}

exports.saranGemini = onCall(
  { region: REGION, secrets: [GEMINI_API_KEY], timeoutSeconds: 60, maxInstances: 5, memory: '256MiB',
    // enforceAppCheck: true, // aktifkan setelah Firebase App Check siap di halaman web
  },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Silakan masuk dahulu.');
    const uid = req.auth.uid;

    const [pengguna, fitur] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc('pengaturan/fitur').get()]);
    const p = pengguna.exists ? pengguna.data() : {};
    if (!['pelatih', 'admin'].includes(p.role)) throw new HttpsError('permission-denied', 'Hanya pelatih atau admin.');
    const f = fitur.exists ? fitur.data() : {};
    if (f.gemini === false) throw new HttpsError('failed-precondition', 'Fitur Saran Gemini dimatikan admin.');

    // jeda antarpanggilan per pengguna
    const batasRef = db.doc(`gemini_batas/${uid}`);
    const batas = await batasRef.get();
    const sekarang = Date.now();
    if (batas.exists && sekarang - batas.data().terakhir < JEDA_DETIK * 1000) {
      throw new HttpsError('resource-exhausted', `Tunggu ${JEDA_DETIK} detik sebelum meminta lagi.`);
    }

    const d = req.data || {};
    let teksPrompt, target;
    if (d.scope === 'atlet') {
      const aSnap = await db.doc(`anggota/${String(d.anggotaId)}`).get();
      if (!aSnap.exists) throw new HttpsError('not-found', 'Atlet tidak ditemukan.');
      const a = aSnap.data();
      if (p.role !== 'admin' && !(Array.isArray(p.rantingList) && p.rantingList.includes(a.ranting))) throw new HttpsError('permission-denied', 'Atlet bukan dari ranting Anda.');
      const data = {
        usia: angka(d.usia, 3, 99), jk: d.jk === 'P' ? 'P' : 'L', kelompok: skorKelompok(d.kelompok),
        akhir: angka(d.akhir, 0, 5), huruf: ['A', 'B', 'C', 'D', 'E', '-'].includes(d.huruf) ? d.huruf : '-',
        jumlahSesi: angka(d.jumlahSesi, 0, 6) ?? 0, prioritas: daftarKelompok(d.prioritas),
      };
      teksPrompt = promptAtlet(data);
      target = db.collection(`anggota/${aSnap.id}/saran_gemini`);
    } else if (d.scope === 'ranting') {
      const rid = String(d.ranting || '');
      if (p.role !== 'admin' && !(Array.isArray(p.rantingList) && p.rantingList.includes(rid))) throw new HttpsError('permission-denied', 'Bukan ranting Anda.');
      const rSnap = await db.doc(`ranting/${rid}`).get();
      if (!rSnap.exists) throw new HttpsError('not-found', 'Ranting tidak ditemukan.');
      const bawah = {};
      KELOMPOK.forEach((k) => { bawah[k] = angka(d.bawahCukup && d.bawahCukup[k], 0, 1000) ?? 0; });
      const data = { jumlahAtlet: angka(d.jumlahAtlet, 0, 1000) ?? 0, rata: skorKelompok(d.rata), bawahCukup: bawah, prioritas: daftarKelompok(d.prioritas) };
      if (!data.jumlahAtlet) throw new HttpsError('failed-precondition', 'Belum ada data tes di ranting ini.');
      teksPrompt = promptRanting(data);
      target = db.collection(`ranting/${rid}/saran_gemini`);
    } else {
      throw new HttpsError('invalid-argument', 'Jenis permintaan tidak dikenal.');
    }

    await batasRef.set({ terakhir: sekarang });
    const model = String(f.model || MODEL_BAWAAN).replace(/[^a-zA-Z0-9._-]/g, '');

    let teks;
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY.value() },
        body: JSON.stringify({ contents: [{ parts: [{ text: teksPrompt }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 1000 } }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const json = await res.json();
      teks = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts
        ? json.candidates[0].content.parts.map((x) => x.text || '').join('').trim() : '';
      if (!teks) throw new Error('Jawaban kosong');
    } catch (e) {
      console.error('Gemini gagal:', e.message);
      throw new HttpsError('unavailable', 'Layanan Gemini sedang tidak tersedia. Saran Otomatis tetap dapat dipakai.');
    }

    const ref = await target.add({
      teks, status: 'menunggu', model, dibuatOleh: uid, dibuatPada: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { id: ref.id };
  }
);
