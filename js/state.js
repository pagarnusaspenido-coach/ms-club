// Keadaan bersama aplikasi, pemuat data, dan kerangka halaman (navbar per peran).
import * as F from './firebase.js';
import * as U from './util.js';
import { KELOMPOK, USIA_DEFAULT, BANK_DEFAULT, tesLengkapDefault } from './norms.js';
import { CFG_DEFAULT } from './engine.js';

export { F };
export * from './util.js';
export const { auth, db, fns, configured } = F;
const { esc, $, gambarAman } = U;

// Lambang bawaan (dipakai sebelum admin mengunggah logo MS CLUB asli).
export const LOGO_BAWAAN = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#g)"/><text x="32" y="41" font-family="Arial,sans-serif" font-weight="800" font-size="25" text-anchor="middle" fill="#fff">MS</text></svg>');

export const S = {
  user: null, prof: null, atlet: null, pelatihDoc: null, kedudukan: null, // kedudukan: admin|operator|pelatih|atlet|tertunda
  tes: [], usia: USIA_DEFAULT, bank: BANK_DEFAULT, cfg: CFG_DEFAULT, fitur: { gemini: true, model: '' },
  seeded: false, subs: [], ranting: [], rantingPilih: null, belumBaca: 0,
  web: { namaTim: 'MS CLUB', profil: '', footer: '', instagram: '', facebook: '', youtube: '', logo: '', alamat: '', kontak: '' },
  rute: () => {}, sibuk: false,
};
export const sub = (u) => S.subs.push(u);
export const clearSubs = () => { S.subs.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } }); S.subs = []; };
export const charts = {};
export const bersihGrafik = () => Object.keys(charts).forEach((k) => { try { charts[k].destroy(); } catch (e) { /* abaikan */ } delete charts[k]; });

export const role = () => (S.prof ? S.prof.role : null);
export const kedudukan = () => S.kedudukan;
export const rantingSaya = () => (S.kedudukan === 'atlet' && S.atlet ? [S.atlet.ranting] : (S.prof && Array.isArray(S.prof.rantingList) ? S.prof.rantingList : []));
export const rantingAktif = () => {
  const ds = rantingSaya();
  if (S.rantingPilih && ds.includes(S.rantingPilih)) return S.rantingPilih;
  return ds[0] || null;
};
export const namaRanting = (id) => (S.ranting.find((r) => r.id === id) || {}).nama || id || '-';
export const usiaDini = (u) => !!(u && u.dini);
export const logoUrl = () => gambarAman(S.web.logo) || LOGO_BAWAAN;

// ---------------- pemuat data ----------------
const { collection, doc, getDoc, getDocs, query, where, collectionGroup, setDoc, serverTimestamp } = F;

export async function muatPublik() {
  try {
    const [rt, wb] = await Promise.all([getDocs(collection(db, 'ranting')), getDoc(doc(db, 'pengaturan_web', 'utama'))]);
    S.ranting = rt.docs.map((d) => ({ id: d.id, ...d.data() })).sort(U.urutNama);
    if (wb.exists()) S.web = { ...S.web, ...wb.data() };
  } catch (e) { /* halaman tetap tampil dengan isian bawaan */ }
}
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
export async function muatAtletRanting(r) {
  const s = await getDocs(query(collection(db, 'anggota'), where('ranting', '==', r)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(U.urutNama);
}
// Hasil tes satu ranting. Dibaca per atlet (subkoleksi hasil_tes) sehingga TIDAK memerlukan indeks collection-group di Firebase.
export async function muatHasilRanting(r) {
  const at = await getDocs(query(collection(db, 'anggota'), where('ranting', '==', r)));
  const ids = at.docs.filter((d) => d.data().status !== 'pending').map((d) => d.id);
  const hasil = [];
  for (let i = 0; i < ids.length; i += 10) {
    const bagian = await Promise.all(ids.slice(i, i + 10).map((id) => getDocs(collection(db, 'anggota', id, 'hasil_tes')).catch(() => null)));
    bagian.forEach((sn) => { if (sn) sn.docs.forEach((d) => { const x = d.data(); if (x.ranting === r) hasil.push({ id: d.id, ...x }); }); });
  }
  return hasil;
}
// Perbarui angka ringkas ranting untuk halaman Keanggotaan publik (jumlah saja, tanpa nama).
export async function sinkronStatistik(r, daftar) {
  const a = daftar.filter((x) => x.status === 'aktif');
  try {
    await setDoc(doc(db, 'statistik', r), {
      aktifL: a.filter((x) => x.jk === 'L').length, aktifP: a.filter((x) => x.jk === 'P').length,
      nonaktif: daftar.filter((x) => x.status === 'nonaktif').length, pending: daftar.filter((x) => x.status === 'pending').length,
      total: daftar.filter((x) => x.status !== 'blacklist').length, diperbarui: serverTimestamp(),
    });
  } catch (e) { /* statistik bersifat tambahan, jangan ganggu pekerjaan utama */ }
}

// ---------------- menu per peran ----------------
export function menuPeran() {
  // sebelum biodata dilengkapi / syarat disetujui, tidak ada menu lain yang dapat dibuka
  if ((S.kedudukan === 'atlet' || S.kedudukan === 'pelatih') && (S.lengkap === false || (S.kedudukan === 'atlet' && S.persetujuan === false))) return [];
  switch (S.kedudukan) {
    case 'admin': return [['admin/keanggotaan', 'Keanggotaan'], ['admin/norma', 'Norma tes'], ['admin/kas', 'Kas'], ['admin/kastim', 'Kas team'], ['admin/inventaris', 'Inventaris'], ['admin/ai', 'Konfigurasi AI'], ['admin/web', 'Kelola web']];
    case 'operator': return [['op/berita', 'Berita'], ['op/poster', 'Poster'], ...(S.prof && S.prof.kasTim ? [['op/kas', 'Kas team']] : [])];
    case 'pelatih': return [['p/profil', 'Profil'], ['p/atlet', 'Atlet'], ['p/kontingen', 'Kontingen'], ['p/tes', 'Input tes'], ['p/nilai', 'Nilai tes'], ['p/absensi', 'Absensi'], ['p/kas', 'Kas'], ['p/inventaris', 'Inventaris']];
    case 'atlet': return [['a/profil', 'Profil'], ['a/nilai', 'Hasil nilai'], ['a/absensi', 'Absensi'], ['a/kas', 'Kas'], ['a/inventaris', 'Inventaris'], ['a/notif', 'Notifikasi'], ['a/berita', 'Berita'], ['a/poster', 'Poster']];
    default: return [];
  }
}
export const berandaPeran = () => ({ admin: '#/admin/keanggotaan', operator: '#/op/berita', pelatih: '#/p/atlet', atlet: '#/a/nilai' }[S.kedudukan] || '#/');

export function kerangka(isi, aktif = '') {
  bersihGrafik();
  const publik = !S.user;
  let menu = '';
  if (publik) {
    const link = (h, t) => `<a href="#/${h}" class="${aktif === h ? 'on' : ''}">${t}</a>`;
    menu = link('', 'Beranda') + link('profil', 'Profil') + link('berita', 'Berita') + link('poster', 'Poster') + link('keanggotaan', 'Keanggotaan');
  } else {
    menu = menuPeran().map(([h, t]) => `<a href="#/${h}" class="${aktif === h || (aktif && h.startsWith(aktif + '/')) ? 'on' : ''}">${t}${h === 'a/notif' && S.belumBaca ? `<span class="lencana">${S.belumBaca}</span>` : ''}</a>`).join('');
  }
  const kanan = publik
    ? '<a href="#/masuk" class="btn-nav">Masuk</a><a href="#/daftar" class="btn-nav alt">Daftar</a>'
    : `<span class="pengguna">${esc(S.prof ? S.prof.nama : '')}<small>${esc({ admin: 'Admin', operator: 'Operator', pelatih: (S.prof && S.prof.jabatan === 'aspel' ? 'Aspel' : 'Pelatih'), atlet: 'Atlet', tertunda: 'Menunggu persetujuan' }[S.kedudukan] || '')}</small></span><a href="#/keluar" class="btn-nav alt">Keluar</a>`;
  const sosial = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube']]
    .filter(([k]) => U.urlAman(S.web[k])).map(([k, n]) => `<a href="${esc(U.urlAman(S.web[k]))}" target="_blank" rel="noopener noreferrer">${n}</a>`).join(' · ');
  $('#app').innerHTML = `<header class="nav"><div class="nav-in">
      <a class="brand" href="${publik ? '#/' : berandaPeran()}"><img src="${esc(logoUrl())}" alt="Logo ${esc(S.web.namaTim || 'MS CLUB')}" class="logo"><span>${esc(S.web.namaTim || 'MS CLUB')}</span></a>
      <button type="button" class="burger" id="burger" aria-label="Menu" aria-expanded="false"><i></i><i></i><i></i></button>
      <nav class="menu" id="menu">${menu}<div class="kanan">${kanan}</div></nav></div></header>
    <main id="main" class="muncul">${isi || ''}</main>
    <footer class="foot"><div>${esc(S.web.footer || '')}</div><div>${sosial}</div></footer>`;
  const b = $('#burger'), m = $('#menu');
  b.addEventListener('click', () => { const buka = m.classList.toggle('buka'); b.setAttribute('aria-expanded', buka); });
  m.addEventListener('click', (e) => { if (e.target.closest('a')) m.classList.remove('buka'); });
  window.scrollTo(0, 0);
}
export const bannerNorma = () => (S.seeded ? '' : '<div class="ban">Norma masih berupa <b>contoh</b> dan belum tersimpan di database. Admin: buka menu <b>Norma tes</b>, muat data contoh, lalu ganti dengan norma resmi.</div>');
export const judul = (t, sub2 = '') => `<div class="judul"><h1>${esc(t)}</h1>${sub2 ? `<p class="muted">${sub2}</p>` : ''}</div>`;

// ---------------- grafik ----------------
export function gambarRadar(id, label, datasets) {
  const el = document.getElementById(id);
  if (!el || typeof Chart === 'undefined') return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(el, {
    type: 'radar', data: { labels: label, datasets },
    options: { responsive: true, scales: { r: { min: 0, max: 5, ticks: { stepSize: 1, backdropColor: 'transparent' }, pointLabels: { font: { size: 12 } } } }, plugins: { legend: { display: datasets.length > 1 } } },
  });
}
export const dsRadar = (nama, skor, warna) => ({ label: nama, data: KELOMPOK.map((k) => skor[k.id] ?? 0), borderColor: warna, backgroundColor: warna + '40', pointBackgroundColor: warna, borderWidth: 2 });
export const daftarSaran = (s) => `<ul class="saran">${s.ringkasan.map((r) => `<li>${esc(r.teks)}</li>`).join('')}</ul>` +
  (s.latihan.length ? `<h3>Program latihan</h3><ul class="saran">${s.latihan.map((l) => `<li><b>${esc(l.nama)}</b> (${esc(KELOMPOK.find((k) => k.id === l.kelompok)?.nama || l.kelompok)}): ${esc(l.dosis)}</li>`).join('')}</ul>` : '') +
  `<p class="muted">${esc(s.keselamatan)}</p>`;
export function teksSaranAtlet(s) {
  return s.ringkasan.map((r) => '- ' + r.teks).join('\n') + (s.latihan.length ? '\n\nProgram latihan mandiri:\n' + s.latihan.map((l) => `- ${l.nama}: ${l.dosis}`).join('\n') : '') + '\n\n' + s.keselamatan;
}

// Pilihan ranting untuk pelatih yang membina lebih dari satu ranting.
export function pilihRantingHtml(label = 'Ranting') {
  const ds = rantingSaya();
  if (ds.length < 2) return ds.length ? `<p class="chip">Ranting: <b>${esc(namaRanting(ds[0]))}</b></p>` : '';
  return `<div class="pilih-ranting"><label for="rp">${esc(label)}</label><select id="rp">${ds.map((id) => `<option value="${esc(id)}" ${id === rantingAktif() ? 'selected' : ''}>${esc(namaRanting(id))}</option>`).join('')}</select></div>`;
}
export function bindRantingPilih() { const el = $('#rp'); if (el) el.addEventListener('change', () => { S.rantingPilih = el.value; S.rute(); }); }
export const tanpaRanting = () => '<div class="ban err">Akun Anda belum ditetapkan ke ranting. Hubungi admin.</div>';

// Peta status atlet.
export const LABEL_STATUS = { pending: 'Menunggu', aktif: 'Aktif', nonaktif: 'Nonaktif', blacklist: 'Blacklist' };
export const lencanaStatus = (s) => `<span class="st st-${esc(s)}">${esc(LABEL_STATUS[s] || s)}</span>`;
export const batas30 = (sesi) => (U.ms(sesi.dibuatPada) || Date.now()) + 30 * 86400000;
export const kedaluwarsa = (sesi) => Date.now() > batas30(sesi);
