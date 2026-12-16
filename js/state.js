// Keadaan bersama, fungsi bantu, dan kerangka halaman.
import * as F from './firebase.js';
import { KELOMPOK, USIA_DEFAULT, BANK_DEFAULT, tesLengkapDefault } from './norms.js';
import { CFG_DEFAULT } from './engine.js';

export { F };
export const { auth, db, fns, configured } = F;

// ---------------- util ----------------
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const f1 = (x) => (x == null ? '-' : Number(x).toFixed(1));
export const hariIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const kodeAcak = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
// Hanya izinkan alamat https:// untuk tautan dan gambar yang diisi pengguna.
export const urlAman = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '');
export const tgl = (ts) => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : ''; };
export const urutNama = (a, b) => String(a.nama).localeCompare(String(b.nama));

let toastT;
export function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = err ? 'err' : 'ok';
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; t.style.display = 'none'; }, 4500);
  t.style.display = 'block';
}
export const pesanError = (e) => {
  const c = e && e.code ? String(e.code) : '';
  if (c.includes('permission-denied')) return 'Akses ditolak oleh aturan keamanan. Periksa peran, ranting, dan status akun Anda.';
  if (c.includes('unavailable') || c.includes('network')) return 'Tidak ada koneksi atau layanan sedang tidak tersedia.';
  if (c.includes('auth/invalid-credential') || c.includes('auth/wrong-password') || c.includes('auth/user-not-found')) return 'Email atau kata sandi salah.';
  if (c.includes('auth/email-already-in-use')) return 'Email sudah terdaftar.';
  if (c.includes('auth/weak-password')) return 'Kata sandi terlalu pendek (minimal 6 karakter).';
  if (c.includes('auth/operation-not-allowed')) return 'Login Email/Password belum diaktifkan di Firebase Authentication.';
  if (c.includes('auth/too-many-requests')) return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.';
  return (e && e.message) || 'Terjadi kesalahan.';
};

// ---------------- state ----------------
export const S = {
  user: null, prof: null, tes: [], usia: USIA_DEFAULT, bank: BANK_DEFAULT, cfg: CFG_DEFAULT,
  fitur: { gemini: true, model: '' }, seeded: false, subs: [], ranting: [], rantingPilih: null,
  web: { namaTim: 'MS CLUB', profil: '', footer: '', instagram: '', facebook: '', youtube: '', logoUrl: '' },
  rute: () => {}, mendaftar: false,
};
export const sub = (u) => S.subs.push(u);
export const clearSubs = () => { S.subs.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } }); S.subs = []; };
export const charts = {};

export const role = () => (S.prof ? S.prof.role : null);
export const isAdmin = () => role() === 'admin';
export const isStaff = () => ['admin', 'pelatih', 'operator'].includes(role());
export const isPelatih = () => ['admin', 'pelatih'].includes(role());
export const isOperator = () => ['admin', 'operator'].includes(role());
export const daftarRantingSaya = () => (isAdmin() ? S.ranting.map((r) => r.id) : (S.prof && Array.isArray(S.prof.rantingList) ? S.prof.rantingList : []));
export const rantingAktif = () => {
  const ds = daftarRantingSaya();
  if (S.rantingPilih && ds.includes(S.rantingPilih)) return S.rantingPilih;
  return ds[0] || null;
};
export const namaRanting = (id) => (S.ranting.find((r) => r.id === id) || {}).nama || id || '-';
export const usiaDini = (u) => !!(u && u.dini);

// ---------------- data ----------------
const { collection, doc, getDoc, getDocs } = F;

// Data publik (boleh dibaca tanpa login): ranting dan pengaturan web.
export async function muatPublik() {
  try {
    const [rt, wb] = await Promise.all([getDocs(collection(db, 'ranting')), getDoc(doc(db, 'pengaturan_web', 'utama'))]);
    S.ranting = rt.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urutNama);
    if (wb.exists()) S.web = { ...S.web, ...wb.data() };
  } catch (e) { /* halaman tetap tampil dengan isian bawaan */ }
}

// Data acuan (perlu login): norma, bank latihan, pengaturan.
export async function muatRef() {
  const [nt, pu, pf, bk] = await Promise.all([
    getDocs(collection(db, 'norma_tes')), getDoc(doc(db, 'pengaturan', 'umum')),
    getDoc(doc(db, 'pengaturan', 'fitur')), getDocs(collection(db, 'bank_latihan')),
  ]);
  S.seeded = !nt.empty;
  S.tes = nt.empty ? tesLengkapDefault() : nt.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
  const u = pu.exists() ? pu.data() : {};
  S.usia = Array.isArray(u.kelompokUsia) && u.kelompokUsia.length ? u.kelompokUsia : USIA_DEFAULT;
  S.cfg = { ...CFG_DEFAULT, ...(u.ambang || {}) };
  S.fitur = { gemini: true, model: '', ...(pf.exists() ? pf.data() : {}) };
  S.bank = bk.empty ? BANK_DEFAULT : bk.docs.map((d) => ({ id: d.id, ...d.data() }));
  await muatPublik();
}

// ---------------- kerangka halaman ----------------
export function kerangka(isi, aktif) {
  const link = (h, t) => `<a href="#/${h}" class="${aktif === h ? 'on' : ''}">${t}</a>`;
  let menu = link('', 'Beranda') + link('profil', 'Profil') + link('berita', 'Berita') + link('keanggotaan', 'Keanggotaan');
  let kanan = '<a href="#/masuk" class="on">Masuk / Daftar</a>';
  if (S.user && S.prof) {
    if (isStaff()) menu += link('atlet', 'Atlet') + link('tes', 'Input tes') + link('kontingen', 'Kontingen');
    if (isOperator()) menu += link('web', 'Kelola web');
    if (isAdmin()) menu += link('admin', 'Admin');
    kanan = `<small>${esc(S.prof.nama)} (${esc(role())})</small><a href="#/keluar" id="keluar">Keluar</a>`;
  }
  const logo = urlAman(S.web.logoUrl);
  const sosial = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube']]
    .filter(([k]) => urlAman(S.web[k])).map(([k, n]) => `<a href="${esc(urlAman(S.web[k]))}" target="_blank" rel="noopener noreferrer">${n}</a>`).join(' · ');
  $('#app').innerHTML = `<header class="nav"><span class="brand">${logo ? `<img src="${esc(logo)}" alt="" class="logo">` : ''}${esc(S.web.namaTim || 'MS CLUB')}</span>${menu}${kanan}</header>
    <main id="main">${isi || ''}</main>
    <footer class="foot"><div>${esc(S.web.footer || '')}</div><div>${sosial}</div></footer>`;
}
export const bannerNorma = () => (S.seeded ? '' : '<div class="ban">Norma masih berupa <b>contoh</b> dan belum tersimpan di database. Admin: buka <a href="#/admin/pengaturan">Admin &gt; Pengaturan</a>, muat data contoh, lalu ganti dengan norma resmi.</div>');

export function gambarRadar(id, label, datasets) {
  const el = document.getElementById(id);
  if (!el || typeof Chart === 'undefined') return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(el, {
    type: 'radar',
    data: { labels: label, datasets },
    options: { scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } }, plugins: { legend: { display: datasets.length > 1 } } },
  });
}
export const dsRadar = (nama, skor, warna) => ({ label: nama, data: KELOMPOK.map((k) => skor[k.id] ?? 0), borderColor: warna, backgroundColor: warna + '33', pointBackgroundColor: warna });

export const daftarSaran = (s) => `<ul class="saran">${s.ringkasan.map((r) => `<li>${esc(r.teks)}</li>`).join('')}</ul>` +
  (s.latihan.length ? `<h3>Program latihan</h3><ul class="saran">${s.latihan.map((l) => `<li><b>${esc(l.nama)}</b> (${esc(KELOMPOK.find((k) => k.id === l.kelompok)?.nama || l.kelompok)}): ${esc(l.dosis)}</li>`).join('')}</ul>` : '') +
  `<p class="muted">${esc(s.keselamatan)}</p>`;

// Pilihan ranting untuk staf yang memegang lebih dari satu ranting (dan admin).
export function pilihRantingHtml() {
  const ds = daftarRantingSaya();
  if (ds.length < 2) return '';
  return `<label>Ranting</label><select id="rp">${ds.map((id) => `<option value="${esc(id)}" ${id === rantingAktif() ? 'selected' : ''}>${esc(namaRanting(id))}</option>`).join('')}</select>`;
}
export function bindRantingPilih() {
  const el = $('#rp'); if (el) el.addEventListener('change', () => { S.rantingPilih = el.value; S.rute(); });
}
