// Halaman publik (tanpa login): beranda, profil, berita, keanggotaan. Dan "Kelola web" untuk operator/admin.
import { F, S, $, $$, esc, toast, pesanError, kerangka, urlAman, tgl, db, isOperator, gambarRadar } from './state.js';

const { collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, orderBy, limit, serverTimestamp } = F;

const paragraf = (s) => `<div class="konten-artikel">${esc(s)}</div>`;
async function muatBerita(n) {
  const q = n ? query(collection(db, 'berita'), orderBy('dibuatPada', 'desc'), limit(n)) : query(collection(db, 'berita'), orderBy('dibuatPada', 'desc'));
  const s = await getDocs(q);
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}
const cuplikan = (b, n = 140) => esc(String(b.konten || '').replace(/\s+/g, ' ').slice(0, n)) + (String(b.konten || '').length > n ? '...' : '');
const kartuBerita = (b) => `<div class="card"><a href="#/berita/${esc(b.id)}"><b>${esc(b.judul)}</b></a><div class="muted">${esc(tgl(b.dibuatPada))}</div><p>${cuplikan(b)}</p></div>`;

export async function halamanPublikBeranda() {
  kerangka(`<div class="card" style="text-align:center"><h1>Selamat datang di ${esc(S.web.namaTim || 'MS CLUB')}</h1>
    <p>${esc(S.web.profil || 'Sistem evaluasi performa biomotorik atlet pencak silat.')}</p>
    ${S.user ? '' : '<p><a class="btn" href="#/masuk" style="display:inline-block">Masuk / Daftar</a></p>'}</div>
    <h2>Berita terbaru</h2><div id="bt"><p class="loading">Memuat...</p></div>`, '');
  try { const b = await muatBerita(3); $('#bt').innerHTML = b.map(kartuBerita).join('') || '<p class="muted">Belum ada berita.</p>'; }
  catch (e) { $('#bt').innerHTML = '<p class="muted">Berita belum dapat dimuat.</p>'; }
}

export function halamanProfil() {
  kerangka(`<div class="card"><h1>Profil ${esc(S.web.namaTim || 'MS CLUB')}</h1>${S.web.profil ? paragraf(S.web.profil) : '<p class="muted">Profil belum diatur oleh operator.</p>'}</div>`, 'profil');
}

export async function halamanBerita(id) {
  kerangka('<p class="loading">Memuat...</p>', 'berita');
  try {
    if (id) {
      const d = await getDoc(doc(db, 'berita', id));
      $('#main').innerHTML = d.exists()
        ? `<div class="card"><h1>${esc(d.data().judul)}</h1><div class="muted">${esc(tgl(d.data().dibuatPada))}${d.data().penulis ? ' · ' + esc(d.data().penulis) : ''}</div><hr>${paragraf(d.data().konten)}</div><p><a href="#/berita">&larr; Semua berita</a></p>`
        : '<div class="card"><h2>Berita tidak ditemukan.</h2></div><p><a href="#/berita">&larr; Semua berita</a></p>';
    } else {
      const b = await muatBerita(0);
      $('#main').innerHTML = `<h1>Berita</h1>${b.map(kartuBerita).join('') || '<p class="muted">Belum ada berita.</p>'}`;
    }
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

export async function halamanKeanggotaan() {
  kerangka('<h1>Data Keanggotaan</h1><p class="muted">Jumlah ranting, pelatih, dan atlet aktif. Tanpa nama atau data pribadi.</p><div id="isi"><p class="loading">Memuat...</p></div>', 'keanggotaan');
  try {
    const d = await getDoc(doc(db, 'statistik', 'publik'));
    if (!d.exists()) { $('#isi').innerHTML = '<p class="muted">Angka belum diperbarui oleh admin.</p>'; return; }
    const x = d.data();
    $('#isi').innerHTML = `<div class="grid g3"><div class="card"><b style="font-size:2rem">${esc(x.ranting)}</b><br>Ranting</div><div class="card"><b style="font-size:2rem">${esc(x.pelatih)}</b><br>Pelatih</div><div class="card"><b style="font-size:2rem">${esc(x.anggota)}</b><br>Atlet aktif</div></div>
      <div class="card" style="max-width:480px;margin:0 auto"><canvas id="pie"></canvas></div><p class="muted">Diperbarui ${esc(tgl(x.diperbarui))}</p>`;
    if (typeof Chart !== 'undefined') new Chart($('#pie'), { type: 'pie', data: { labels: ['Ranting', 'Pelatih', 'Atlet aktif'], datasets: [{ data: [x.ranting, x.pelatih, x.anggota], backgroundColor: ['#212121', '#c4553a', '#9e9e9e'], borderColor: '#fff', borderWidth: 2 }] }, options: { plugins: { legend: { position: 'bottom' } } } });
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
void gambarRadar;

// ---------------- kelola web (operator dan admin) ----------------
export async function halamanKelolaWeb() {
  kerangka('<h1>Kelola web</h1><div id="isi"><p class="loading">Memuat...</p></div>', 'web');
  if (!isOperator()) { $('#isi').innerHTML = '<div class="ban err">Hanya operator dan admin.</div>'; return; }
  try {
    const b = await muatBerita(0);
    const w = S.web;
    $('#isi').innerHTML = `<div class="card"><h3>Profil tim dan footer</h3><form id="fw">
      <div class="row"><div><label>Nama tim</label><input id="w_nama" maxlength="80" value="${esc(w.namaTim)}"></div><div><label>Alamat logo (https://...)</label><input id="w_logo" maxlength="300" value="${esc(w.logoUrl)}" placeholder="https://..."></div></div>
      <label>Profil tim</label><textarea id="w_profil" rows="5" maxlength="5000">${esc(w.profil)}</textarea>
      <label>Teks footer</label><input id="w_foot" maxlength="500" value="${esc(w.footer)}">
      <div class="row"><div><label>Instagram (https://...)</label><input id="w_ig" maxlength="200" value="${esc(w.instagram)}"></div><div><label>Facebook (https://...)</label><input id="w_fb" maxlength="200" value="${esc(w.facebook)}"></div><div><label>YouTube (https://...)</label><input id="w_yt" maxlength="200" value="${esc(w.youtube)}"></div></div>
      <button>Simpan</button> <span class="muted">Tautan dan logo hanya diterima jika diawali https://</span></form></div>
      <div class="card"><h3 id="jb">Tulis berita</h3><form id="fb"><input type="hidden" id="b_id"><label>Judul</label><input id="b_judul" required maxlength="150">
        <label>Isi berita (teks biasa; baris kosong memisahkan paragraf)</label><textarea id="b_isi" rows="8" required maxlength="10000"></textarea><button>Simpan berita</button> <button type="button" class="alt" id="b_batal" style="display:none">Batal ubah</button></form></div>
      <div class="card"><h3>Daftar berita</h3><table><tr><th>Tanggal</th><th>Judul</th><th></th></tr>${b.map((x) => `<tr><td>${esc(tgl(x.dibuatPada))}</td><td>${esc(x.judul)}</td><td><button class="alt eb" data-id="${esc(x.id)}">Ubah</button> <button class="bahaya hb" data-id="${esc(x.id)}">Hapus</button></td></tr>`).join('') || '<tr><td colspan="3">Belum ada berita.</td></tr>'}</table></div>`;
    $('#fw').addEventListener('submit', async (e) => {
      e.preventDefault();
      const baru = { namaTim: $('#w_nama').value.trim() || 'MS CLUB', profil: $('#w_profil').value, footer: $('#w_foot').value.trim(), instagram: urlAman($('#w_ig').value), facebook: urlAman($('#w_fb').value), youtube: urlAman($('#w_yt').value), logoUrl: urlAman($('#w_logo').value) };
      try { await setDoc(doc(db, 'pengaturan_web', 'utama'), baru); S.web = { ...S.web, ...baru }; toast('Tersimpan.'); halamanKelolaWeb(); } catch (er) { toast(pesanError(er), true); }
    });
    $('#fb').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#b_id').value;
      try {
        if (id) await updateDoc(doc(db, 'berita', id), { judul: $('#b_judul').value.trim(), konten: $('#b_isi').value, diubahPada: serverTimestamp() });
        else await addDoc(collection(db, 'berita'), { judul: $('#b_judul').value.trim(), konten: $('#b_isi').value, penulis: S.prof.nama, dibuatPada: serverTimestamp() });
        toast('Berita tersimpan.'); halamanKelolaWeb();
      } catch (er) { toast(pesanError(er), true); }
    });
    $$('.eb').forEach((x) => x.addEventListener('click', () => {
      const d = b.find((y) => y.id === x.dataset.id);
      $('#b_id').value = d.id; $('#b_judul').value = d.judul; $('#b_isi').value = d.konten; $('#jb').textContent = 'Ubah berita'; $('#b_batal').style.display = 'inline-block';
      $('#fb').scrollIntoView();
    }));
    $('#b_batal').addEventListener('click', () => halamanKelolaWeb());
    $$('.hb').forEach((x) => x.addEventListener('click', async () => {
      if (!confirm('Hapus berita ini?')) return;
      try { await deleteDoc(doc(db, 'berita', x.dataset.id)); toast('Dihapus.'); halamanKelolaWeb(); } catch (er) { toast(pesanError(er), true); }
    }));
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
