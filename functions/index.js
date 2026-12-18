// Cloud Function "saranGemini": perantara aman antara halaman web dan Gemini.
// - Kunci Gemini dimasukkan admin lewat menu Konfigurasi AI dan disimpan di dokumen rahasia/gemini.
//   Aturan Firestore melarang siapa pun membaca dokumen itu dari browser; hanya fungsi ini (Admin SDK) yang membacanya.
// - Hanya pelatih (ranting yang sama) atau admin yang boleh memanggil.
// - Data yang diterima hanya angka dan pilihan tetap (tanpa nama atau identitas).
// - Hasil dikembalikan ke halaman pelatih sebagai teks (tidak disimpan); pelatih memeriksa lalu mengirim sendiri ke atlet.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

const REGION = 'us-central1'; // samakan dengan functionsRegion di js/firebase-config.js
const MODEL_BAWAAN = 'gemini-2.5-flash';
const JEDA_DETIK = 20;
const KELOMPOK = ['kekuatan', 'dayatahan', 'dayaledak', 'kecepatan', 'kelincahan', 'kelenturan'];
const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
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

exports.saranGemini = onCall(
  { region: REGION, timeoutSeconds: 60, maxInstances: 5, memory: '256MiB',
    // enforceAppCheck: true, // aktifkan setelah Firebase App Check siap di halaman web
  },
  async (req) => {
    try {
      if (!req.auth) throw new HttpsError('unauthenticated', 'Silakan masuk dahulu.');
      const uid = req.auth.uid;

      const [pengguna, fitur] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc('pengaturan/fitur').get()]);
      const p = pengguna.exists ? pengguna.data() : {};
      if (!['pelatih', 'admin'].includes(p.role)) throw new HttpsError('permission-denied', 'Hanya pelatih atau admin.');
      const f = fitur.exists ? fitur.data() : {};
      if (f.gemini === false) throw new HttpsError('failed-precondition', 'Fitur AI dimatikan admin.');

      // jeda antarpanggilan per pengguna
      const batasRef = db.doc(`gemini_batas/${uid}`);
      const batas = await batasRef.get();
      const sekarang = Date.now();
      if (batas.exists && sekarang - batas.data().terakhir < JEDA_DETIK * 1000) {
        throw new HttpsError('resource-exhausted', `Tunggu ${JEDA_DETIK} detik sebelum meminta lagi.`);
      }

      const d = req.data || {};
      let teksPrompt;
      if (d.scope === 'atlet') {
        const aSnap = await db.doc(`anggota/${String(d.anggotaId)}`).get();
        if (!aSnap.exists) throw new HttpsError('not-found', 'Atlet tidak ditemukan.');
        const a = aSnap.data();
        if (p.role !== 'admin' && !(Array.isArray(p.rantingList) && p.rantingList.includes(a.ranting))) throw new HttpsError('permission-denied', 'Atlet bukan dari ranting Anda.');
        const data = {
          usia: angka(d.usia, 3, 99), jk: d.jk === 'P' ? 'P' : 'L', kelompok: skorKelompok(d.kelompok),
          tinggi: angka(d.tinggi, 30, 250), berat: angka(d.berat, 5, 250),
          akhir: angka(d.akhir, 0, 5), huruf: ['A', 'B', 'C', 'D', 'E', '-'].includes(d.huruf) ? d.huruf : '-',
          jumlahSesi: angka(d.jumlahSesi, 0, 6) ?? 0, prioritas: daftarKelompok(d.prioritas),
        };
        teksPrompt = promptAtlet(data);
      } else if (d.scope === 'ranting') {
        const rid = String(d.ranting || '');
        if (p.role !== 'admin' && !(Array.isArray(p.rantingList) && p.rantingList.includes(rid))) throw new HttpsError('permission-denied', 'Bukan ranting Anda.');
        const rSnap = await db.doc(`ranting/${rid}`).get();
        if (!rSnap.exists) throw new HttpsError('not-found', 'Ranting tidak ditemukan.');
        const bawah = {};
        KELOMPOK.forEach((k) => { bawah[k] = angka(d.bawahCukup && d.bawahCukup[k], 0, 1000) ?? 0; });
        const jadwal = (Array.isArray(d.jadwal) ? d.jadwal : []).slice(0, 14).map((j) => ({ hari: HARI.includes(j && j.hari) ? j.hari : 'Hari latihan', menit: angka(j && j.menit, 0, 600) ?? 0 }));
        const data = {
          jumlahAtlet: angka(d.jumlahAtlet, 0, 1000) ?? 0, jumlahL: angka(d.jumlahL, 0, 1000) ?? 0, jumlahP: angka(d.jumlahP, 0, 1000) ?? 0,
          rata: skorKelompok(d.rata), bawahCukup: bawah, prioritas: daftarKelompok(d.prioritas), jadwal, menitPerMinggu: angka(d.menitPerMinggu, 0, 6000) ?? 0,
        };
        if (!data.jumlahAtlet) throw new HttpsError('failed-precondition', 'Belum ada data tes di ranting ini.');
        if (!data.jadwal.length) throw new HttpsError('failed-precondition', 'Jadwal latihan belum diisi.');
        teksPrompt = promptRanting(data);
      } else if (d.scope === 'uji') {
        if (p.role !== 'admin') throw new HttpsError('permission-denied', 'Hanya admin.');
        teksPrompt = 'Balas hanya dengan kata: OK';
      } else {
        throw new HttpsError('invalid-argument', 'Jenis permintaan tidak dikenal.');
      }

      const kunciDoc = await db.doc('rahasia/gemini').get();
      const kunci = kunciDoc.exists ? String(kunciDoc.data().kunci || '').trim() : '';
      if (!kunci) throw new HttpsError('failed-precondition', 'Kunci Gemini belum dimasukkan admin (menu Konfigurasi AI).');
      await batasRef.set({ terakhir: sekarang });
      const model = String(f.model || MODEL_BAWAAN).replace(/[^a-zA-Z0-9._-]/g, '');

      let teks;
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': kunci },
          body: JSON.stringify({ contents: [{ parts: [{ text: teksPrompt }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 1800 } }),
        });
        if (!res.ok) { const rincian = (await res.text().catch(() => '')).slice(0, 300); throw new Error(`Gemini HTTP ${res.status} ${rincian}`); }
        const json = await res.json();
        teks = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts
          ? json.candidates[0].content.parts.map((x) => x.text || '').join('').trim() : '';
        if (!teks) throw new Error('Jawaban kosong');
      } catch (e) {
        console.error('Gemini gagal:', e.message);
        throw new HttpsError('unavailable', 'Gemini menolak permintaan (' + String(e.message).slice(0, 160) + '). Periksa kunci API dan nama model. Saran otomatis tetap dapat dipakai.');
      }
      return { teks: teks.slice(0, 5500), model };
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      console.error('saranGemini galat tak terduga:', e && e.stack ? e.stack : e);
      throw new HttpsError('internal', 'Kesalahan di server: ' + String((e && e.message) || e).slice(0, 200));
    }
  }
);
