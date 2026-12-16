import * as F from './firebase.js';
import { KELOMPOK, KATEGORI, TES_DEFAULT, USIA_DEFAULT, BANK_DEFAULT, buatNormaContoh, tesLengkapDefault, hitungProfil, hitungUmur, cariUsia, kategoriDariPoin } from './norms.js';
import { CFG_DEFAULT, saranAtlet, saranKontingen } from './engine.js';

const { auth, db, fns, configured } = F;
const {
  collection, collectionGroup, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  onSnapshot, query, where, serverTimestamp, writeBatch,
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, httpsCallable,
} = F;

// ---------------- util ----------------
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f1 = (x) => (x == null ? '-' : Number(x).toFixed(1));
const hariIni = () => new Date().toISOString().slice(0, 10);
const kodeAcak = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

let toastT;
function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = err ? 'err' : 'ok';
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; t.style.display = 'none'; }, 4500);
  t.style.display = 'block';
}
const pesanError = (e) => {
  const c = e && e.code ? String(e.code) : '';
  if (c.includes('permission-denied')) return 'Akses ditolak oleh aturan keamanan. Periksa peran dan ranting akun Anda.';
  if (c.includes('unavailable') || c.includes('network')) return 'Tidak ada koneksi atau layanan sedang tidak tersedia.';
  if (c.includes('auth/invalid-credential') || c.includes('auth/wrong-password') || c.includes('auth/user-not-found')) return 'Email atau kata sandi salah.';
  if (c.includes('auth/email-already-in-use')) return 'Email sudah terdaftar.';
  if (c.includes('auth/weak-password')) return 'Kata sandi terlalu pendek (minimal 6 karakter).';
  return (e && e.message) || 'Terjadi kesalahan.';
};

// ---------------- state ----------------
const S = { user: null, prof: null, tes: [], usia: USIA_DEFAULT, bank: BANK_DEFAULT, cfg: CFG_DEFAULT, fitur: { gemini: true, model: '' }, seeded: false, subs: [], ranting: [], rantingPilih: null };
const sub = (u) => S.subs.push(u);
const clearSubs = () => { S.subs.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } }); S.subs = []; };
const charts = {};

const role = () => (S.prof ? S.prof.role : null);
const isAdmin = () => role() === 'admin';
const isStaff = () => ['admin', 'pelatih', 'operator'].includes(role());
const isPelatih = () => ['admin', 'pelatih'].includes(role());
const rantingAktif = () => (isAdmin() ? S.rantingPilih || (S.ranting[0] && S.ranting[0].id) || null : (S.prof && S.prof.ranting) || null);
const namaRanting = (id) => (S.ranting.find((r) => r.id === id) || {}).nama || id || '-';
const usiaDini = (u) => !!(u && u.dini);

// ---------------- data referensi ----------------
async function muatRef() {
  const [nt, pu, pf, bk, rt] = await Promise.all([
    getDocs(collection(db, 'norma_tes')), getDoc(doc(db, 'pengaturan', 'umum')),
    getDoc(doc(db, 'pengaturan', 'fitur')), getDocs(collection(db, 'bank_latihan')), getDocs(collection(db, 'ranting')),
  ]);
  S.seeded = !nt.empty;
  S.tes = nt.empty ? tesLengkapDefault() : nt.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
  const u = pu.exists() ? pu.data() : {};
  S.usia = Array.isArray(u.kelompokUsia) && u.kelompokUsia.length ? u.kelompokUsia : USIA_DEFAULT;
  S.cfg = { ...CFG_DEFAULT, ...(u.ambang || {}) };
  S.fitur = { gemini: true, model: '', ...(pf.exists() ? pf.data() : {}) };
  S.bank = bk.empty ? BANK_DEFAULT : bk.docs.map((d) => ({ id: d.id, ...d.data() }));
  S.ranting = rt.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
}

// ---------------- kerangka halaman ----------------
function kerangka(isi, aktif) {
  const link = (h, t) => `<a href="#/${h}" class="${aktif === h ? 'on' : ''}">${t}</a>`;
  let menu = link('', 'Beranda');
  if (isStaff()) menu += link('atlet', 'Atlet') + link('tes', 'Input tes') + link('kontingen', 'Kontingen');
  if (isAdmin()) menu += link('admin', 'Admin');
  $('#app').innerHTML = `<header class="nav"><span class="brand">MS CLUB</span>${menu}<small>${esc(S.prof.nama)} (${esc(role())})</small><a href="#/keluar" id="keluar">Keluar</a></header><main id="main">${isi || ''}</main>`;
}
const bannerNorma = () => (S.seeded ? '' : '<div class="ban">Norma masih berupa <b>contoh</b> dan belum tersimpan di database. Admin: buka <a href="#/admin/pengaturan">Admin &gt; Pengaturan</a>, muat data contoh, lalu ganti dengan norma resmi.</div>');

function gambarRadar(id, label, datasets) {
  const el = document.getElementById(id);
  if (!el || typeof Chart === 'undefined') return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(el, {
    type: 'radar',
    data: { labels: label, datasets },
    options: { scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } }, plugins: { legend: { display: datasets.length > 1 } } },
  });
}
const dsRadar = (nama, skor, warna) => ({ label: nama, data: KELOMPOK.map((k) => skor[k.id] ?? 0), borderColor: warna, backgroundColor: warna + '33', pointBackgroundColor: warna });

const daftarSaran = (s) => `<ul class="saran">${s.ringkasan.map((r) => `<li>${esc(r.teks)}</li>`).join('')}</ul>` +
  (s.latihan.length ? `<h3>Program latihan</h3><ul class="saran">${s.latihan.map((l) => `<li><b>${esc(l.nama)}</b> (${esc(KELOMPOK.find((k) => k.id === l.kelompok)?.nama || l.kelompok)}): ${esc(l.dosis)}</li>`).join('')}</ul>` : '') +
  `<p class="muted">${esc(s.keselamatan)}</p>`;

// ---------------- masuk / daftar ----------------
function halamanMasuk(mode = 'masuk') {
  clearSubs();
  const daftar = mode === 'daftar';
  $('#app').innerHTML = `<div class="kotak card"><h1>MS CLUB</h1><p class="muted">Sistem evaluasi performa biomotorik atlet pencak silat</p>
  ${configured ? '' : '<div class="ban err">Konfigurasi Firebase belum diisi. Edit <code>js/firebase-config.js</code>.</div>'}
  <form id="fm"><h2>${daftar ? 'Daftar akun atlet' : 'Masuk'}</h2>
  ${daftar ? '<label>Nama lengkap</label><input id="nama" required maxlength="80">' : ''}
  <label>Email</label><input id="email" type="email" required autocomplete="username">
  <label>Kata sandi</label><input id="pw" type="password" required minlength="6" autocomplete="${daftar ? 'new-password' : 'current-password'}">
  <button type="submit">${daftar ? 'Daftar' : 'Masuk'}</button></form>
  <p>${daftar ? '<a href="#/masuk">Sudah punya akun? Masuk</a>' : '<a href="#/daftar">Belum punya akun? Daftar</a>'}</p>
  <p class="muted">Akun baru berperan sebagai atlet. Peran pelatih, operator, dan admin ditetapkan oleh admin.</p></div>`;
  $('#fm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter || $('#fm button'); btn.disabled = true;
    try {
      const email = $('#email').value.trim(), pw = $('#pw').value;
      if (daftar) {
        S.mendaftar = true;
        const c = await createUserWithEmailAndPassword(auth, email, pw);
        await setDoc(doc(db, 'users', c.user.uid), { nama: $('#nama').value.trim(), email, role: 'anggota', ranting: null, dibuatPada: serverTimestamp() });
        S.mendaftar = false;
        await mulai(c.user);
      } else {
        await signInWithEmailAndPassword(auth, email, pw);
      }
    } catch (err) { S.mendaftar = false; toast(pesanError(err), true); btn.disabled = false; }
  });
}

async function mulai(user) {
  S.user = user;
  try {
    const p = await getDoc(doc(db, 'users', user.uid));
    S.prof = p.exists() ? p.data() : { nama: user.email, role: 'anggota', ranting: null };
    await muatRef();
  } catch (e) { toast(pesanError(e), true); }
  if (!location.hash || /^#\/(masuk|daftar|keluar)/.test(location.hash)) { location.hash = '#/'; return; }
  rute();
}

// ---------------- router ----------------
function rute() {
  clearSubs();
  if (!S.user) { halamanMasuk(location.hash === '#/daftar' ? 'daftar' : 'masuk'); return; }
  const [p1, p2] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  try {
    if (p1 === 'keluar') { signOut(auth); return; }
    if (p1 === 'atlet' && p2 && isStaff()) return halamanAtlet(p2, 'staf');
    if (p1 === 'atlet' && isStaff()) return halamanDaftarAtlet();
    if (p1 === 'tes' && isStaff()) return halamanInputTes();
    if (p1 === 'kontingen' && isStaff()) return halamanKontingen();
    if (p1 === 'admin' && isAdmin()) return halamanAdmin(p2 || 'ranting');
    return halamanBeranda();
  } catch (e) { toast(pesanError(e), true); }
}
window.addEventListener('hashchange', rute);

// ---------------- beranda ----------------
async function halamanBeranda() {
  if (isStaff()) {
    kerangka(`${bannerNorma()}<h1>Beranda</h1><div class="grid g3">
      <a class="tile" href="#/atlet"><b>Atlet</b>Daftar atlet, radar, dan saran</a>
      <a class="tile" href="#/tes"><b>Input tes</b>Catat hasil tes satu sesi</a>
      <a class="tile" href="#/kontingen"><b>Kontingen</b>Radar rata-rata dan program latihan bersama</a>
      ${isAdmin() ? '<a class="tile" href="#/admin"><b>Admin</b>Ranting, pengguna, norma, bank latihan</a>' : ''}</div>
      ${isAdmin() || S.prof.ranting ? '' : '<div class="ban err">Akun Anda belum ditetapkan ke ranting. Hubungi admin.</div>'}`, '');
    return;
  }
  // atlet
  kerangka('<p class="loading">Memuat...</p>', '');
  const q = query(collection(db, 'anggota'), where('uid', '==', S.user.uid));
  sub(onSnapshot(q, (s) => {
    if (s.empty) {
      $('#main').innerHTML = `<div class="card"><h1>Hubungkan akun</h1><p>Minta <b>kode atlet</b> dari pelatih atau operator, lalu masukkan di sini.</p>
        <form id="kl"><label>Kode atlet</label><input id="kode" required maxlength="20" autocomplete="off" style="text-transform:uppercase"><button type="submit">Hubungkan</button></form></div>`;
      $('#kl').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await updateDoc(doc(db, 'anggota', $('#kode').value.trim().toUpperCase()), { uid: S.user.uid }); toast('Akun terhubung.'); }
        catch (err) { toast('Kode tidak valid atau sudah dipakai. ' + pesanError(err), true); }
      });
    } else {
      clearSubs(); halamanAtlet(s.docs[0].id, 'sendiri');
    }
  }, (e) => toast(pesanError(e), true)));
}

// ---------------- daftar atlet ----------------
function pilihRantingHtml() {
  if (!isAdmin()) return '';
  return `<label>Ranting</label><select id="rp">${S.ranting.map((r) => `<option value="${esc(r.id)}" ${r.id === rantingAktif() ? 'selected' : ''}>${esc(r.nama)}</option>`).join('')}</select>`;
}
function bindRantingPilih() {
  const el = $('#rp'); if (el) el.addEventListener('change', () => { S.rantingPilih = el.value; rute(); });
}

async function halamanDaftarAtlet() {
  const r = rantingAktif();
  kerangka(`<h1>Atlet</h1>${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'atlet');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = '<div class="ban err">Ranting belum tersedia. Admin perlu membuat ranting dan menetapkannya ke akun Anda.</div>'; return; }
  sub(onSnapshot(query(collection(db, 'anggota'), where('ranting', '==', r)), (s) => {
    const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    $('#isi').innerHTML = `<div class="card"><h3>Tambah atlet</h3><form id="fa"><div class="row">
      <div><label>Nama</label><input id="an" required maxlength="80"></div>
      <div><label>Tanggal lahir</label><input id="at" type="date" required max="${hariIni()}"></div>
      <div><label>Jenis kelamin</label><select id="aj"><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></div></div>
      <button>Simpan</button></form></div>
      <div class="card"><table><tr><th>Nama</th><th>Usia</th><th>JK</th><th>Kode atlet</th><th>Akun</th></tr>
      ${list.map((a) => `<tr><td><a href="#/atlet/${esc(a.id)}">${esc(a.nama)}</a></td><td>${hitungUmur(a.tglLahir, hariIni()) ?? '-'}</td><td>${esc(a.jk)}</td><td><code>${esc(a.id)}</code></td><td>${a.uid ? 'terhubung' : '-'}</td></tr>`).join('') || '<tr><td colspan="5">Belum ada atlet.</td></tr>'}</table>
      <p class="muted">Berikan kode atlet kepada atlet atau orang tua agar akun mereka bisa dihubungkan. Gunakan nama atau inisial sesuai persetujuan orang tua.</p></div>`;
    $('#fa').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const id = kodeAcak();
        await setDoc(doc(db, 'anggota', id), { nama: $('#an').value.trim(), tglLahir: $('#at').value, jk: $('#aj').value, ranting: r, uid: null, dibuatOleh: S.user.uid, dibuatPada: serverTimestamp() });
        toast('Atlet ditambahkan.');
      } catch (err) { toast(pesanError(err), true); }
    });
  }, (e) => toast(pesanError(e), true)));
}

// ---------------- input tes ----------------
async function halamanInputTes() {
  const r = rantingAktif();
  kerangka(`<h1>Input hasil tes</h1>${bannerNorma()}${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'tes');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = '<div class="ban err">Ranting belum tersedia.</div>'; return; }
  const s = await getDocs(query(collection(db, 'anggota'), where('ranting', '==', r)));
  const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
  const pre = location.hash.split('?a=')[1] || '';
  $('#isi').innerHTML = `<div class="card"><form id="ft"><div class="row">
    <div><label>Atlet</label><select id="ia" required>${list.map((a) => `<option value="${esc(a.id)}" ${a.id === pre ? 'selected' : ''}>${esc(a.nama)}</option>`).join('')}</select></div>
    <div><label>Tanggal tes</label><input id="itg" type="date" required value="${hariIni()}" max="${hariIni()}"></div></div>
    <table><tr><th>Tes</th><th>Hasil</th></tr>${S.tes.map((t) => `<tr><td>${esc(t.nama)} <span class="muted">(${esc(t.satuan)}${t.arah === 'rendah' ? ', makin kecil makin baik' : ''})</span></td>
      <td>${t.sisi ? `<div class="row"><input type="number" step="any" min="0" data-t="${esc(t.id)}" data-s="kiri" placeholder="kiri"><input type="number" step="any" min="0" data-t="${esc(t.id)}" data-s="kanan" placeholder="kanan"></div>` : `<input type="number" step="any" min="0" data-t="${esc(t.id)}">`}</td></tr>`).join('')}</table>
    <button ${list.length ? '' : 'disabled'}>Simpan hasil tes</button> <span class="muted">Kosongkan tes yang tidak dilakukan.</span></form></div>`;
  $('#ft').addEventListener('submit', async (e) => {
    e.preventDefault();
    const aid = $('#ia').value; const nilai = {}; const sisi = {};
    S.tes.forEach((t) => {
      if (t.sisi) {
        const k = $(`[data-t="${t.id}"][data-s="kiri"]`).value, n = $(`[data-t="${t.id}"][data-s="kanan"]`).value;
        if (k !== '' && n !== '') { sisi[t.id] = { kiri: Number(k), kanan: Number(n) }; nilai[t.id] = Number(k) + Number(n); }
      } else {
        const v = $(`[data-t="${t.id}"]`).value; if (v !== '') nilai[t.id] = Number(v);
      }
    });
    if (!Object.keys(nilai).length) { toast('Isi minimal satu hasil tes (tes kiri/kanan perlu kedua sisi).', true); return; }
    try {
      await addDoc(collection(db, 'anggota', aid, 'hasil_tes'), { anggotaId: aid, ranting: r, tanggal: $('#itg').value, nilai, sisi, dibuatOleh: S.user.uid, dibuatPada: serverTimestamp() });
      toast('Hasil tes tersimpan. Radar dan saran diperbarui otomatis.');
      location.hash = `#/atlet/${aid}`;
    } catch (err) { toast(pesanError(err), true); }
  });
}

// ---------------- halaman atlet (staf & atlet sendiri) ----------------
function payloadGeminiAtlet(a, profil, saran) {
  const terakhir = profil.sesi[0];
  return {
    scope: 'atlet', anggotaId: a.id, ranting: a.ranting, jk: a.jk, usia: terakhir ? terakhir.umur : null,
    kelompok: Object.fromEntries(KELOMPOK.map((k) => [k.id, profil.kelompok[k.id] == null ? null : Math.round(profil.kelompok[k.id] * 100) / 100])),
    akhir: profil.akhir == null ? null : Math.round(profil.akhir * 100) / 100, huruf: profil.huruf, jumlahSesi: profil.jumlahSesi,
    prioritas: saran.prioritas,
  };
}

async function panggilGemini(payload, tombol) {
  tombol.disabled = true; const teks = tombol.textContent; tombol.textContent = 'Meminta Gemini...';
  try {
    await httpsCallable(fns, 'saranGemini')(payload);
    toast('Draf Gemini diterima. Tinjau lalu setujui.');
  } catch (e) {
    toast('Saran Gemini belum tersedia saat ini. Saran Otomatis tetap dapat dipakai. (' + ((e && e.message) || 'error') + ')', true);
  } finally { tombol.disabled = false; tombol.textContent = teks; }
}

function geminiDaftarHtml(list, mode, jalur) {
  if (!list.length) return `<p class="muted">${mode === 'staf' ? 'Belum ada draf Gemini.' : 'Belum ada saran Gemini yang disetujui pelatih.'}</p>`;
  return list.map((g) => `<div class="draf"><span class="badge">${esc(g.status)}</span> <span class="muted">${esc(g.model || '')}</span>
    <div>${esc(g.teks)}</div>${mode === 'staf' && isPelatih() ? `<button class="alt" data-gs="${esc(jalur)}/${esc(g.id)}" data-st="disetujui">Setujui</button> <button class="alt" data-gs="${esc(jalur)}/${esc(g.id)}" data-st="disembunyikan">Sembunyikan</button>` : ''}</div>`).join('');
}
function bindGeminiReview() {
  document.querySelectorAll('[data-gs]').forEach((b) => b.addEventListener('click', async () => {
    const [col, id, sid] = b.dataset.gs.split('/');
    try { await updateDoc(doc(db, col, id, 'saran_gemini', sid), { status: b.dataset.st, ditinjauOleh: S.user.uid, ditinjauPada: serverTimestamp() }); toast('Status diperbarui.'); }
    catch (e) { toast(pesanError(e), true); }
  }));
}

function halamanAtlet(aid, mode) {
  kerangka('<p class="loading">Memuat...</p>', mode === 'staf' ? 'atlet' : '');
  const st = { a: null, h: [], cat: null, gem: [], tunda: false };
  const err = (e) => toast(pesanError(e), true);
  const gambar = () => {
    if (!st.a) return;
    const a = st.a;
    const profil = hitungProfil(a, st.h, S.tes, S.usia);
    const u = profil.sesi[0] ? profil.sesi[0].usia : cariUsia(hitungUmur(a.tglLahir, hariIni()), S.usia);
    const saran = saranAtlet(profil, usiaDini(u), S.bank, S.cfg, S.tes);
    const sembunyiOto = mode === 'sendiri' && st.cat && st.cat.sembunyikanOtomatis;
    const sembunyiGem = mode === 'sendiri' && st.cat && st.cat.sembunyikanGemini;
    const terakhir = profil.sesi[0];
    const baris = S.tes.map((t) => {
      const v = terakhir ? terakhir.nilai[t.id] : null; const p = terakhir ? terakhir.poin[t.id] : null; const k = kategoriDariPoin(p);
      const sisi = terakhir && terakhir.sisi[t.id] ? ` <span class="muted">(kiri ${esc(terakhir.sisi[t.id].kiri)}, kanan ${esc(terakhir.sisi[t.id].kanan)})</span>` : '';
      return `<tr><td>${esc(t.nama)}</td><td>${v == null ? '-' : esc(v) + ' ' + esc(t.satuan) + sisi}</td><td>${k ? `<span class="badge ${k.kode}">${k.kode}</span> ${p}` : (v == null ? '-' : '<span class="muted">tanpa norma</span>')}</td></tr>`;
    }).join('');
    const geminiOk = S.fitur.gemini !== false;
    const nilaiCat = st.cat ? st.cat.teks || '' : '';
    $('#main').innerHTML = `${bannerNorma()}
      ${mode === 'staf' ? '<p><a href="#/atlet">&larr; Daftar atlet</a></p>' : ''}
      <h1>${esc(a.nama)}</h1><p class="muted">${hitungUmur(a.tglLahir, hariIni()) ?? '-'} tahun, ${a.jk === 'L' ? 'laki-laki' : 'perempuan'}, ranting ${esc(namaRanting(a.ranting))}${mode === 'staf' ? `, kode atlet <code>${esc(a.id)}</code>` : ''}</p>
      <div class="grid g2"><div class="card"><div><span class="huruf">${esc(profil.huruf)}</span><b>Nilai akhir ${f1(profil.akhir)}</b><div class="muted">rata-rata ${profil.jumlahSesi} sesi terakhir</div></div>
        <canvas id="radar" height="260"></canvas></div>
      <div class="card"><h3>Hasil tes terakhir ${terakhir ? '(' + esc(terakhir.tanggal) + ')' : ''}</h3>
        <table><tr><th>Tes</th><th>Hasil</th><th>Kategori</th></tr>${baris}</table>
        ${mode === 'staf' ? `<a class="btn" href="#/tes?a=${esc(a.id)}" style="display:inline-block">Input tes baru</a>` : ''}</div></div>
      <div class="card"><h2>Saran Otomatis ${mode === 'sendiri' ? '(latihan mandiri di rumah)' : ''}</h2>
        ${sembunyiOto ? '<p class="muted">Saran disembunyikan oleh pelatih. Tanyakan kepada pelatih Anda.</p>' : daftarSaran(saran)}</div>
      ${st.cat && st.cat.teks && mode === 'sendiri' ? `<div class="card"><h3>Catatan pelatih</h3><p style="white-space:pre-wrap">${esc(st.cat.teks)}</p></div>` : ''}
      ${mode === 'staf' && isPelatih() ? `<div class="card"><h3>Catatan pelatih dan pengaman</h3><form id="fc">
        <label>Catatan untuk atlet</label><textarea id="ct" rows="3" maxlength="1000">${esc(nilaiCat)}</textarea>
        <label><input type="checkbox" id="so" ${st.cat && st.cat.sembunyikanOtomatis ? 'checked' : ''}> Sembunyikan Saran Otomatis dari atlet</label>
        <label><input type="checkbox" id="sg" ${st.cat && st.cat.sembunyikanGemini ? 'checked' : ''}> Sembunyikan saran Gemini dari atlet</label>
        <button>Simpan catatan</button></form></div>` : ''}
      ${(mode === 'staf' && isPelatih()) || (mode === 'sendiri' && st.gem.length && !sembunyiGem) ? `<div class="card"><h2>Saran Gemini</h2>
        ${mode === 'staf' && isPelatih() ? `<button id="bg" ${geminiOk ? '' : 'disabled'}>Saran Gemini</button> ${geminiOk ? '' : '<span class="muted">Fitur dimatikan admin.</span>'} <span class="muted">Data dikirim tanpa nama. Draf perlu Anda tinjau.</span>` : ''}
        ${geminiDaftarHtml(st.gem, mode, 'anggota/' + a.id)}</div>` : ''}
      <div class="card"><h3>Riwayat nilai</h3><table><tr><th>Tanggal</th>${KELOMPOK.map((k) => `<th>${esc(k.nama)}</th>`).join('')}</tr>
        ${profil.sesi.map((s) => `<tr><td>${esc(s.tanggal)}</td>${KELOMPOK.map((k) => `<td>${f1(s.kelompok[k.id])}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="7">Belum ada hasil tes.</td></tr>'}</table></div>`;
    gambarRadar('radar', KELOMPOK.map((k) => k.nama), [dsRadar(a.nama, profil.kelompok, '#1f6f54')]);
    if (mode === 'staf') {
      const fc = $('#fc');
      if (fc) fc.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await setDoc(doc(db, 'catatan_pelatih', a.id), { teks: $('#ct').value, sembunyikanOtomatis: $('#so').checked, sembunyikanGemini: $('#sg').checked, ranting: a.ranting, oleh: S.user.uid, diperbarui: serverTimestamp() });
          toast('Catatan tersimpan.');
        } catch (er) { err(er); }
      });
      const bg = $('#bg'); if (bg) bg.addEventListener('click', () => panggilGemini(payloadGeminiAtlet(a, profil, saran), bg));
      bindGeminiReview();
    }
  };
  const aman = () => {
    const f = document.activeElement;
    if (f && $('#main').contains(f) && /^(TEXTAREA|INPUT)$/.test(f.tagName)) { st.tunda = true; return; }
    st.tunda = false; gambar();
  };
  $('#main').addEventListener('focusout', () => { if (st.tunda) setTimeout(aman, 50); });
  sub(onSnapshot(doc(db, 'anggota', aid), (s) => { st.a = s.exists() ? { id: s.id, ...s.data() } : null; if (!st.a) $('#main').innerHTML = '<p>Atlet tidak ditemukan atau akses ditolak.</p>'; else aman(); }, err));
  sub(onSnapshot(collection(db, 'anggota', aid, 'hasil_tes'), (s) => { st.h = s.docs.map((d) => ({ id: d.id, ...d.data() })); aman(); }, err));
  sub(onSnapshot(doc(db, 'catatan_pelatih', aid), (s) => { st.cat = s.exists() ? s.data() : null; aman(); }, () => { st.cat = null; }));
  const gq = mode === 'sendiri' ? query(collection(db, 'anggota', aid, 'saran_gemini'), where('status', '==', 'disetujui')) : collection(db, 'anggota', aid, 'saran_gemini');
  sub(onSnapshot(gq, (s) => { st.gem = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.dibuatPada?.seconds ?? 0) - (a.dibuatPada?.seconds ?? 0)); aman(); }, () => { st.gem = []; }));
}

// ---------------- kontingen ----------------
function halamanKontingen() {
  const r = rantingAktif();
  kerangka(`<h1>Kontingen: ${esc(namaRanting(r))}</h1>${bannerNorma()}${pilihRantingHtml()}<div id="isi"><p class="loading">Memuat...</p></div>`, 'kontingen');
  bindRantingPilih();
  if (!r) { $('#isi').innerHTML = '<div class="ban err">Ranting belum tersedia.</div>'; return; }
  const st = { ang: [], h: [], gem: [], tunda: false };
  const err = (e) => toast(pesanError(e), true);
  const gambar = () => {
    const profils = st.ang.map((a) => ({ a, p: hitungProfil(a, st.h.filter((x) => x.anggotaId === a.id), S.tes, S.usia) }));
    const ada = profils.filter((x) => x.p.sesi.length);
    const saran = saranKontingen(ada.map((x) => x.p), S.bank, S.cfg);
    const rataObj = Object.fromEntries(KELOMPOK.map((k) => [k.id, saran.rata[k.id]]));
    const payload = { scope: 'ranting', ranting: r, jumlahAtlet: ada.length, rata: Object.fromEntries(KELOMPOK.map((k) => [k.id, saran.rata[k.id] == null ? null : Math.round(saran.rata[k.id] * 100) / 100])), bawahCukup: saran.bawah, prioritas: saran.prioritas };
    const geminiOk = S.fitur.gemini !== false;
    $('#isi').innerHTML = `<div class="grid g2"><div class="card"><b>${ada.length} atlet dengan data tes</b> dari ${st.ang.length} atlet<canvas id="rk" height="260"></canvas></div>
      <div class="card"><h2>Saran Otomatis: program latihan bersama</h2>${daftarSaran(saran)}</div></div>
      <div class="card"><h3>Nilai tiap atlet</h3><table><tr><th>Atlet</th><th>Nilai</th>${KELOMPOK.map((k) => `<th>${esc(k.nama)}</th>`).join('')}</tr>
        ${profils.map((x) => `<tr><td><a href="#/atlet/${esc(x.a.id)}">${esc(x.a.nama)}</a></td><td>${esc(x.p.huruf)} (${f1(x.p.akhir)})</td>${KELOMPOK.map((k) => `<td>${f1(x.p.kelompok[k.id])}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="8">Belum ada atlet.</td></tr>'}</table></div>
      ${isPelatih() ? `<div class="card"><h2>Saran Gemini untuk kontingen</h2><button id="bg" ${geminiOk && ada.length ? '' : 'disabled'}>Saran Gemini</button> <span class="muted">Hanya berisi rata-rata dan jumlah atlet, tanpa nama.</span>${geminiDaftarHtml(st.gem, 'staf', 'ranting/' + r)}</div>` : ''}`;
    gambarRadar('rk', KELOMPOK.map((k) => k.nama), [dsRadar('Rata-rata ranting', rataObj, '#d9a21b')]);
    const bg = $('#bg'); if (bg) bg.addEventListener('click', () => panggilGemini(payload, bg));
    bindGeminiReview();
  };
  const aman = () => { const f = document.activeElement; if (f && $('#isi') && $('#isi').contains(f) && /^(TEXTAREA|INPUT)$/.test(f.tagName)) return; gambar(); };
  sub(onSnapshot(query(collection(db, 'anggota'), where('ranting', '==', r)), (s) => { st.ang = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nama).localeCompare(String(b.nama))); aman(); }, err));
  sub(onSnapshot(query(collectionGroup(db, 'hasil_tes'), where('ranting', '==', r)), (s) => { st.h = s.docs.map((d) => ({ id: d.id, ...d.data() })); aman(); }, err));
  sub(onSnapshot(collection(db, 'ranting', r, 'saran_gemini'), (s) => { st.gem = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.dibuatPada?.seconds ?? 0) - (a.dibuatPada?.seconds ?? 0)); aman(); }, () => { st.gem = []; }));
}

// ---------------- admin ----------------
async function halamanAdmin(tab) {
  const tabs = [['ranting', 'Ranting'], ['pengguna', 'Pengguna'], ['norma', 'Norma'], ['bank', 'Bank latihan'], ['pengaturan', 'Pengaturan']];
  kerangka(`<h1>Admin</h1><p>${tabs.map(([k, n]) => `<a href="#/admin/${k}" class="btn ${tab === k ? '' : 'alt'}" style="display:inline-block;margin-right:.3rem;${tab === k ? '' : 'color:var(--hijau);background:#fff;border:1px solid var(--hijau)'}">${n}</a>`).join('')}</p><div id="isi"><p class="loading">Memuat...</p></div>`, 'admin');
  const isi = $('#isi');
  const tolakJikaBelumMuat = () => { if (!S.seeded) { isi.innerHTML = '<div class="ban">Muat data contoh dulu di tab Pengaturan agar norma dan bank latihan tersimpan di database.</div>'; return true; } return false; };
  try {
    if (tab === 'ranting') {
      const gambar = () => {
        isi.innerHTML = `<div class="card"><form id="fr"><label>Nama ranting baru</label><input id="rn" required maxlength="80"><button>Tambah</button></form></div>
          <div class="card"><table><tr><th>Nama</th><th>ID</th></tr>${S.ranting.map((r) => `<tr><td>${esc(r.nama)}</td><td><code>${esc(r.id)}</code></td></tr>`).join('') || '<tr><td colspan="2">Belum ada ranting.</td></tr>'}</table></div>`;
        $('#fr').addEventListener('submit', async (e) => { e.preventDefault(); try { await addDoc(collection(db, 'ranting'), { nama: $('#rn').value.trim() }); await muatRef(); toast('Ranting ditambahkan.'); gambar(); } catch (er) { toast(pesanError(er), true); } });
      };
      gambar();
    } else if (tab === 'pengguna') {
      const s = await getDocs(collection(db, 'users'));
      const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
      isi.innerHTML = `<div class="card"><table><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Ranting</th><th></th></tr>${list.map((u) => `<tr data-u="${esc(u.id)}"><td>${esc(u.nama)}</td><td>${esc(u.email)}</td>
        <td><select class="pr">${['anggota', 'operator', 'pelatih', 'admin'].map((x) => `<option ${u.role === x ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
        <td><select class="pg"><option value="">-</option>${S.ranting.map((r) => `<option value="${esc(r.id)}" ${u.ranting === r.id ? 'selected' : ''}>${esc(r.nama)}</option>`).join('')}</select></td>
        <td><button class="alt sv">Simpan</button></td></tr>`).join('')}</table>
        <p class="muted">Pelatih dan operator wajib punya ranting. Admin tidak dibatasi ranting.</p></div>`;
      isi.querySelectorAll('.sv').forEach((b) => b.addEventListener('click', async () => {
        const tr = b.closest('tr'); const rl = $('.pr', tr).value, rg = $('.pg', tr).value || null;
        if (['pelatih', 'operator'].includes(rl) && !rg) { toast('Pelatih dan operator harus punya ranting.', true); return; }
        try { await updateDoc(doc(db, 'users', tr.dataset.u), { role: rl, ranting: rg }); toast('Tersimpan.'); } catch (e) { toast(pesanError(e), true); }
      }));
    } else if (tab === 'norma') {
      if (tolakJikaBelumMuat()) return;
      const gambar = (ti = S.tes[0].id, ui = S.usia[0].id, jk = 'L') => {
        const t = S.tes.find((x) => x.id === ti); const cut = (t.norma && t.norma[`${ui}_${jk}`]) || ['', '', '', ''];
        const label = t.arah === 'tinggi' ? ['K mulai dari', 'C mulai dari', 'B mulai dari', 'SB mulai dari'] : ['SB paling lambat/kecil', 'B paling', 'C paling', 'K paling'];
        isi.innerHTML = `<div class="card"><h3>Edit norma</h3><div class="row"><div><label>Tes</label><select id="nt">${S.tes.map((x) => `<option value="${esc(x.id)}" ${x.id === ti ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></div>
          <div><label>Kelompok usia</label><select id="nu">${S.usia.map((x) => `<option value="${esc(x.id)}" ${x.id === ui ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></div>
          <div><label>Jenis kelamin</label><select id="nj"><option value="L" ${jk === 'L' ? 'selected' : ''}>Laki-laki</option><option value="P" ${jk === 'P' ? 'selected' : ''}>Perempuan</option></select></div></div>
          <p class="muted">${t.arah === 'tinggi' ? 'Makin besar makin baik: isi batas bawah kategori Kurang, Cukup, Baik, Sangat Baik (naik).' : 'Makin kecil makin baik: isi batas atas kategori Sangat Baik, Baik, Cukup, Kurang (naik). Di atas batas terakhir = Sangat Kurang.'} Satuan: ${esc(t.satuan)}.</p>
          <form id="fn"><div class="row">${cut.map((c, i) => `<div><label>${label[i]}</label><input type="number" step="any" id="c${i}" required value="${esc(c)}"></div>`).join('')}</div><button>Simpan norma</button></form></div>`;
        const ganti = () => gambar($('#nt').value, $('#nu').value, $('#nj').value);
        ['nt', 'nu', 'nj'].forEach((id) => $('#' + id).addEventListener('change', ganti));
        $('#fn').addEventListener('submit', async (e) => {
          e.preventDefault();
          const arr = [0, 1, 2, 3].map((i) => Number($('#c' + i).value));
          if (arr.some((x, i) => i && x <= arr[i - 1])) { toast('Angka harus naik (setiap batas lebih besar dari sebelumnya).', true); return; }
          try {
            await setDoc(doc(db, 'norma_tes', ti), { norma: { [`${ui}_${jk}`]: arr } }, { merge: true });
            t.norma = { ...(t.norma || {}), [`${ui}_${jk}`]: arr }; toast('Norma tersimpan.');
          } catch (er) { toast(pesanError(er), true); }
        });
      };
      gambar();
    } else if (tab === 'bank') {
      if (tolakJikaBelumMuat()) return;
      const gambar = () => {
        isi.innerHTML = `<div class="card"><h3>Tambah latihan</h3><form id="fb"><div class="row"><div><label>Kelompok</label><select id="bk">${KELOMPOK.map((k) => `<option value="${k.id}">${k.nama}</option>`).join('')}</select></div>
          <div><label>Nama latihan</label><input id="bn" required maxlength="100"></div><div><label>Takaran</label><input id="bd" required maxlength="120"></div></div>
          <label><input type="checkbox" id="bu"> Untuk usia dini (bentuk permainan)</label><label><input type="checkbox" id="bb"> Cocok untuk latihan bersama</label><button>Tambah</button></form></div>
          <div class="card"><table><tr><th>Kelompok</th><th>Latihan</th><th>Takaran</th><th>Dini</th><th>Bersama</th><th></th></tr>${S.bank.map((b) => `<tr><td>${esc(KELOMPOK.find((k) => k.id === b.kelompok)?.nama)}</td><td>${esc(b.nama)}</td><td>${esc(b.dosis)}</td><td>${b.untukUsiaDini ? 'ya' : ''}</td><td>${b.bersama ? 'ya' : ''}</td><td><button class="bahaya hp" data-id="${esc(b.id)}">Hapus</button></td></tr>`).join('')}</table></div>`;
        $('#fb').addEventListener('submit', async (e) => { e.preventDefault(); try { await addDoc(collection(db, 'bank_latihan'), { kelompok: $('#bk').value, nama: $('#bn').value.trim(), dosis: $('#bd').value.trim(), untukUsiaDini: $('#bu').checked, bersama: $('#bb').checked }); await muatRef(); toast('Ditambahkan.'); gambar(); } catch (er) { toast(pesanError(er), true); } });
        isi.querySelectorAll('.hp').forEach((b) => b.addEventListener('click', async () => { if (!confirm('Hapus latihan ini?')) return; try { await deleteDoc(doc(db, 'bank_latihan', b.dataset.id)); await muatRef(); gambar(); } catch (er) { toast(pesanError(er), true); } }));
      };
      gambar();
    } else {
      isi.innerHTML = `<div class="card"><h3>Muat data contoh</h3><p>Menyimpan 12 tes beserta norma <b>contoh</b>, kelompok usia contoh, dan bank latihan contoh ke database. ${S.seeded ? '<b>Data sudah ada; menekan tombol ini akan menimpa norma, usia, dan ambang.</b>' : ''}</p><button id="sd" class="${S.seeded ? 'bahaya' : ''}">Muat data contoh</button></div>
        <div class="card"><h3>Ambang Saran Otomatis dan Gemini</h3><form id="fp"><div class="row">
          <div><label>Prioritas jika di bawah</label><input id="p1" type="number" step="0.1" value="${S.cfg.prioritas}"></div>
          <div><label>Baik jika sekurangnya</label><input id="p2" type="number" step="0.1" value="${S.cfg.baik}"></div>
          <div><label>Profil tidak seimbang jika selisih</label><input id="p3" type="number" step="0.1" value="${S.cfg.seimbang}"></div>
          <div><label>Naik/turun jika berubah</label><input id="p4" type="number" step="0.1" value="${S.cfg.perkembangan}"></div></div>
          <label><input type="checkbox" id="g1" ${S.fitur.gemini !== false ? 'checked' : ''}> Aktifkan tombol Saran Gemini</label>
          <label>Nama model Gemini</label><input id="g2" value="${esc(S.fitur.model || '')}" placeholder="contoh: gemini-2.5-flash">
          <button>Simpan pengaturan</button></form></div>`;
      $('#sd').addEventListener('click', async () => {
        if (S.seeded && !confirm('Ini menimpa norma, kelompok usia, dan ambang. Lanjutkan?')) return;
        try {
          const b = writeBatch(db);
          TES_DEFAULT.forEach((t, i) => { const { base, ...meta } = t; b.set(doc(db, 'norma_tes', t.id), { ...meta, urutan: i, norma: buatNormaContoh(t, USIA_DEFAULT) }); });
          if (!S.seeded) BANK_DEFAULT.forEach((x) => b.set(doc(collection(db, 'bank_latihan')), x));
          b.set(doc(db, 'pengaturan', 'umum'), { kelompokUsia: USIA_DEFAULT, ambang: CFG_DEFAULT });
          b.set(doc(db, 'pengaturan', 'fitur'), { gemini: true, model: S.fitur.model || 'gemini-2.5-flash' }, { merge: true });
          await b.commit(); await muatRef(); toast('Data contoh dimuat.'); rute();
        } catch (e) { toast(pesanError(e), true); }
      });
      $('#fp').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const ambang = { ...S.cfg, prioritas: Number($('#p1').value), baik: Number($('#p2').value), seimbang: Number($('#p3').value), perkembangan: Number($('#p4').value) };
          await setDoc(doc(db, 'pengaturan', 'umum'), { kelompokUsia: S.usia, ambang }, { merge: true });
          await setDoc(doc(db, 'pengaturan', 'fitur'), { gemini: $('#g1').checked, model: $('#g2').value.trim() }, { merge: true });
          await muatRef(); toast('Pengaturan tersimpan.');
        } catch (er) { toast(pesanError(er), true); }
      });
    }
  } catch (e) { isi.innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------------- mulai ----------------
if (!configured) {
  halamanMasuk('masuk');
} else {
  onAuthStateChanged(auth, async (u) => {
    if (S.mendaftar) return;
    if (!u) { S.user = null; S.prof = null; clearSubs(); halamanMasuk(location.hash === '#/daftar' ? 'daftar' : 'masuk'); return; }
    await mulai(u);
  });
}
void KATEGORI;
