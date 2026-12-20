// Berita (artikel lengkap dengan gambar dan tautan media sosial) dan Poster/pamflet. Operator menulis dan mengunggah; pengunjung hanya membaca.
import {
  F, S, $, $$, esc, toast, pesanError, kerangka, db, judul, tgl, urlAman, gambarAman, kompresGambar, modal, sub,
} from './state.js';

const { collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, serverTimestamp } = F;
const MAKS_GAMBAR = 8; const MAKS_BLOK = 40; const MAKS_KARAKTER = 900000; // batas aman dokumen Firestore (1 MiB)
const paragraf = (s) => `<div class="konten-artikel">${esc(s)}</div>`;

// ---------- bantu: jenis tautan media sosial ----------
export function jenisTautan(url) {
  const u = String(url || '').toLowerCase();
  if (/instagram\.com|instagr\.am/.test(u)) return { nama: 'Instagram', ikon: '📸' };
  if (/facebook\.com|fb\.watch|fb\.com/.test(u)) return { nama: 'Facebook', ikon: '👍' };
  if (/youtube\.com|youtu\.be/.test(u)) return { nama: 'YouTube', ikon: '▶️' };
  if (/tiktok\.com/.test(u)) return { nama: 'TikTok', ikon: '🎵' };
  if (/(^|\/\/|\.)x\.com|twitter\.com/.test(u)) return { nama: 'X', ikon: '✖️' };
  if (/forms\.gle|docs\.google\.com\/forms/.test(u)) return { nama: 'Formulir', ikon: '📝' };
  if (/wa\.me|whatsapp\.com/.test(u)) return { nama: 'WhatsApp', ikon: '💬' };
  return { nama: 'Tautan', ikon: '🔗' };
}
const tombolTautan = (url, label) => {
  const u = urlAman(url); if (!u) return '';
  const j = jenisTautan(u);
  const teks = label && String(label).trim() ? String(label).trim() : (j.nama === 'Formulir' ? 'Buka formulir pendaftaran' : j.nama === 'Tautan' ? 'Buka tautan' : `Lihat di ${j.nama}`);
  return `<a class="btn tautan-sosial" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${j.ikon} ${esc(teks)}</a>`;
};

// ---------- tampilan isi artikel ----------
export function isiArtikel(b) {
  const blok = Array.isArray(b.blok) ? b.blok : [];
  if (!blok.length) return paragraf(b.konten || '');
  return blok.map((x) => {
    if (x.t === 'teks') return paragraf(x.v || '');
    if (x.t === 'sub') return `<h3 class="sub-artikel">${esc(x.v || '')}</h3>`;
    if (x.t === 'gambar') { const g = gambarAman(x.src); return g ? `<figure class="fig"><img src="${g}" alt="${esc(x.ket || 'Gambar artikel')}" loading="lazy">${x.ket ? `<figcaption>${esc(x.ket)}</figcaption>` : ''}</figure>` : ''; }
    if (x.t === 'tautan') return `<p class="blok-tautan">${tombolTautan(x.url, x.label)}</p>`;
    return '';
  }).join('');
}

// ---------- data ----------
export async function muatBerita(n) {
  const q = n ? query(collection(db, 'berita'), orderBy('dibuatPada', 'desc'), limit(n)) : query(collection(db, 'berita'), orderBy('dibuatPada', 'desc'));
  const s = await getDocs(q);
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}
const cuplikan = (b, n = 150) => { const t = String(b.ringkasan || b.konten || '').replace(/\s+/g, ' '); return esc(t.slice(0, n)) + (t.length > n ? '...' : ''); };
export const kartuBerita = (b, dasar) => `<a class="tile card hover kartu-berita" href="#/${dasar}/${esc(b.id)}" style="margin-bottom:1rem">${gambarAman(b.cover) ? `<img class="cover-kecil" src="${gambarAman(b.cover)}" alt="" loading="lazy">` : ''}<div><b>${esc(b.judul)}</b><div class="muted">${esc(tgl(b.dibuatPada))}${b.penulis ? ' · ' + esc(b.penulis) : ''}</div><p style="margin:.4rem 0 0">${cuplikan(b)}</p></div></a>`;

// ---------- halaman baca (publik / atlet) ----------
// dasar: 'berita' (publik) atau 'a/berita' (atlet)
export async function halamanBerita(id, dasar = 'berita') {
  kerangka('<p class="loading">Memuat...</p>', dasar);
  try {
    if (id) {
      const d = await getDoc(doc(db, 'berita', id));
      if (!d.exists()) { $('#main').innerHTML = `<div class="card"><h2>Berita tidak ditemukan.</h2></div><p><a href="#/${dasar}">&larr; Semua berita</a></p>`; return; }
      const b = d.data(); const cv = gambarAman(b.cover);
      $('#main').innerHTML = `<article class="card artikel"><h1>${esc(b.judul)}</h1><div class="muted">${esc(tgl(b.dibuatPada))}${b.penulis ? ' · ' + esc(b.penulis) : ''}</div>
        ${cv ? `<figure class="fig cover"><img src="${cv}" alt="${esc(b.judul)}"></figure>` : ''}${b.ringkasan ? `<p class="lead">${esc(b.ringkasan)}</p>` : ''}<hr>${isiArtikel(b)}</article><p><a href="#/${dasar}">&larr; Semua berita</a></p>`;
    } else {
      const b = await muatBerita(0);
      $('#main').innerHTML = `${judul('Berita')}${b.map((x) => kartuBerita(x, dasar)).join('') || '<p class="muted">Belum ada berita.</p>'}`;
    }
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------- operator: editor artikel ----------
const hitungUkuran = (cover, blok, judulT, ringkasan) => String(cover || '').length + String(judulT || '').length + String(ringkasan || '').length
  + blok.reduce((t, x) => t + String(x.v || '').length + String(x.src || '').length + String(x.ket || '').length + String(x.url || '').length + String(x.label || '').length, 0);

export async function halamanKelolaBerita() {
  kerangka(`${judul('Kelola berita', 'Tulis artikel lengkap dengan gambar dan tautan media sosial. Artikel tampil di halaman Berita.')}<div id="isi"><p class="loading">Memuat...</p></div>`, 'op/berita');
  try {
    const daftar = await muatBerita(0);
    let blok = []; let cover = ''; let editId = '';
    $('#isi').innerHTML = `<div class="card"><h3 id="jb">Tulis artikel</h3><form id="fb" novalidate>
        <label for="b_judul">Judul</label><input id="b_judul" required maxlength="150" placeholder="Judul artikel">
        <label for="b_ring">Ringkasan singkat (opsional, tampil di daftar berita)</label><input id="b_ring" maxlength="300" placeholder="Satu atau dua kalimat">
        <label>Gambar utama (opsional)</label><div class="aksi"><div class="pratinjau lebar" id="b_cv"><span class="muted">belum ada gambar</span></div><div><input type="file" id="b_cvf" accept="image/png,image/jpeg,image/webp"><button type="button" class="kecil alt" id="b_cvh">Hapus gambar</button></div></div>
        <h4 style="margin:1rem 0 .3rem">Isi artikel</h4><div id="editor"></div>
        <div class="aksi tambah-blok"><button type="button" class="alt kecil" data-tb="teks">+ Paragraf</button><button type="button" class="alt kecil" data-tb="sub">+ Subjudul</button><button type="button" class="alt kecil" data-tb="gambar">+ Gambar</button><button type="button" class="alt kecil" data-tb="tautan">+ Tautan media sosial</button></div>
        <p class="muted" id="ukuran"></p>
        <div class="aksi"><button type="submit">Terbitkan artikel</button><button type="button" class="alt" id="b_pra">Pratinjau</button><button type="button" class="alt" id="b_batal" style="display:none">Batal ubah</button></div></form></div>
      <div class="card"><h3>Daftar artikel (${daftar.length})</h3><div class="gulir"><table><tr><th>Tanggal</th><th>Judul</th><th></th></tr>${daftar.map((x) => `<tr><td>${esc(tgl(x.dibuatPada))}</td><td>${esc(x.judul)}</td><td><div class="aksi"><a class="btn kecil alt" href="#/berita/${esc(x.id)}">Lihat</a><button class="kecil alt eb" data-id="${esc(x.id)}">Ubah</button><button class="kecil bahaya hb" data-id="${esc(x.id)}">Hapus</button></div></td></tr>`).join('') || '<tr><td colspan="3">Belum ada artikel.</td></tr>'}</table></div></div>`;

    const hitungInfo = () => { const n = hitungUkuran(cover, blok, $('#b_judul').value, $('#b_ring').value); const g = blok.filter((x) => x.t === 'gambar').length + (cover ? 1 : 0); $('#ukuran').textContent = `Gambar: ${g}/${MAKS_GAMBAR} · Ukuran artikel: ${Math.round((n / MAKS_KARAKTER) * 100)}% dari batas`; };
    const pratinjauCover = () => { $('#b_cv').innerHTML = gambarAman(cover) ? `<img src="${gambarAman(cover)}" alt="Gambar utama">` : '<span class="muted">belum ada gambar</span>'; };
    const gambarEditor = () => {
      $('#editor').innerHTML = blok.map((x, i) => {
        const ctrl = `<div class="ctrl-blok"><button type="button" class="kecil alt" data-a="naik" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Naikkan">↑</button><button type="button" class="kecil alt" data-a="turun" data-i="${i}" ${i === blok.length - 1 ? 'disabled' : ''} aria-label="Turunkan">↓</button><button type="button" class="kecil bahaya alt" data-a="hapus" data-i="${i}" aria-label="Hapus blok">✕</button></div>`;
        if (x.t === 'teks') return `<div class="blok" data-i="${i}"><label>Paragraf</label><textarea rows="5" data-f="v" data-i="${i}" maxlength="5000" placeholder="Tulis paragraf...">${esc(x.v || '')}</textarea>${ctrl}</div>`;
        if (x.t === 'sub') return `<div class="blok" data-i="${i}"><label>Subjudul</label><input data-f="v" data-i="${i}" maxlength="150" value="${esc(x.v || '')}">${ctrl}</div>`;
        if (x.t === 'gambar') return `<div class="blok" data-i="${i}"><label>Gambar</label><div class="aksi"><div class="pratinjau lebar">${gambarAman(x.src) ? `<img src="${gambarAman(x.src)}" alt="">` : '<span class="muted">pilih gambar</span>'}</div><input type="file" accept="image/png,image/jpeg,image/webp" data-gf="${i}"></div><label>Keterangan gambar (opsional)</label><input data-f="ket" data-i="${i}" maxlength="200" value="${esc(x.ket || '')}">${ctrl}</div>`;
        return `<div class="blok" data-i="${i}"><label>Tautan media sosial / link</label><input data-f="url" data-i="${i}" maxlength="500" inputmode="url" placeholder="https://www.instagram.com/p/..." value="${esc(x.url || '')}"><label>Tulisan tombol (opsional)</label><input data-f="label" data-i="${i}" maxlength="80" placeholder="contoh: Lihat postingan di Instagram" value="${esc(x.label || '')}">${ctrl}</div>`;
      }).join('') || '<p class="muted">Belum ada isi. Tambahkan paragraf, gambar, atau tautan dengan tombol di bawah.</p>';
      $$('#editor [data-f]').forEach((el) => el.addEventListener('input', () => { blok[Number(el.dataset.i)][el.dataset.f] = el.value; hitungInfo(); }));
      $$('#editor [data-a]').forEach((el) => el.addEventListener('click', () => {
        const i = Number(el.dataset.i); const a = el.dataset.a;
        if (a === 'hapus') blok.splice(i, 1); else if (a === 'naik' && i > 0) [blok[i - 1], blok[i]] = [blok[i], blok[i - 1]]; else if (a === 'turun' && i < blok.length - 1) [blok[i + 1], blok[i]] = [blok[i], blok[i + 1]];
        gambarEditor(); hitungInfo();
      }));
      $$('#editor [data-gf]').forEach((el) => el.addEventListener('change', async () => {
        const f = el.files && el.files[0]; if (!f) return;
        try { blok[Number(el.dataset.gf)].src = await kompresGambar(f, { maxDim: 900, maksChar: 120000 }); gambarEditor(); hitungInfo(); } catch (e) { toast(e.message, true); el.value = ''; }
      }));
    };
    $$('[data-tb]').forEach((b) => b.addEventListener('click', () => {
      if (blok.length >= MAKS_BLOK) { toast(`Maksimal ${MAKS_BLOK} blok isi.`, true); return; }
      if (b.dataset.tb === 'gambar' && blok.filter((x) => x.t === 'gambar').length + (cover ? 1 : 0) >= MAKS_GAMBAR) { toast(`Maksimal ${MAKS_GAMBAR} gambar per artikel.`, true); return; }
      blok.push(b.dataset.tb === 'teks' ? { t: 'teks', v: '' } : b.dataset.tb === 'sub' ? { t: 'sub', v: '' } : b.dataset.tb === 'gambar' ? { t: 'gambar', src: '', ket: '' } : { t: 'tautan', url: '', label: '' });
      gambarEditor(); hitungInfo();
    }));
    $('#b_cvf').addEventListener('change', async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; try { cover = await kompresGambar(f, { maxDim: 1000, maksChar: 150000 }); pratinjauCover(); hitungInfo(); } catch (er) { toast(er.message, true); e.target.value = ''; } });
    $('#b_cvh').addEventListener('click', () => { cover = ''; $('#b_cvf').value = ''; pratinjauCover(); hitungInfo(); });
    $('#b_judul').addEventListener('input', hitungInfo); $('#b_ring').addEventListener('input', hitungInfo);

    const kumpul = () => {
      const j = $('#b_judul').value.trim();
      const bersih = blok.map((x) => (x.t === 'tautan' ? { t: 'tautan', url: String(x.url || '').trim(), label: String(x.label || '').trim() } : x.t === 'gambar' ? { t: 'gambar', src: x.src || '', ket: String(x.ket || '').trim() } : { t: x.t, v: String(x.v || '') }))
        .filter((x) => (x.t === 'gambar' ? x.src : x.t === 'tautan' ? x.url : String(x.v).trim()));
      return { j, ring: $('#b_ring').value.trim(), bersih };
    };
    const periksa = ({ j, bersih }) => {
      if (!j) return 'Judul wajib diisi.';
      if (!bersih.some((x) => x.t === 'teks')) return 'Tulis minimal satu paragraf.';
      const salah = bersih.find((x) => x.t === 'tautan' && !urlAman(x.url));
      if (salah) return 'Tautan harus diawali https:// (contoh: https://www.instagram.com/...).';
      if (hitungUkuran(cover, bersih, j, $('#b_ring').value) > MAKS_KARAKTER) return 'Artikel terlalu besar. Kurangi jumlah atau ukuran gambar.';
      return '';
    };
    $('#b_pra').addEventListener('click', () => {
      const k = kumpul(); const m = modal(`<article class="artikel"><h1>${esc(k.j || '(tanpa judul)')}</h1>${gambarAman(cover) ? `<figure class="fig cover"><img src="${gambarAman(cover)}" alt=""></figure>` : ''}${k.ring ? `<p class="lead">${esc(k.ring)}</p>` : ''}<hr>${isiArtikel({ blok: k.bersih, konten: '' })}</article><div class="aksi"><button type="button" class="alt" id="pt">Tutup pratinjau</button></div>`, { lebar: 760 });
      $('#pt', m.kotak).addEventListener('click', m.tutup);
    });
    $('#fb').addEventListener('submit', async (e) => {
      e.preventDefault();
      const k = kumpul(); const err = periksa(k); if (err) { toast(err, true); return; }
      const konten = k.bersih.filter((x) => x.t === 'teks').map((x) => x.v).join('\n\n').slice(0, 10000);
      const data = { judul: k.j, ringkasan: k.ring, cover, blok: k.bersih, konten };
      const btn = $('#fb button[type=submit]'); btn.disabled = true;
      try {
        if (editId) await updateDoc(doc(db, 'berita', editId), { ...data, diubahPada: serverTimestamp() });
        else await addDoc(collection(db, 'berita'), { ...data, penulis: S.prof.nama, dibuatPada: serverTimestamp() });
        toast('Artikel tersimpan.'); halamanKelolaBerita();
      } catch (er) { toast(pesanError(er), true); btn.disabled = false; }
    });
    $$('.eb').forEach((x) => x.addEventListener('click', () => {
      const d = daftar.find((y) => y.id === x.dataset.id); editId = d.id; cover = d.cover || '';
      blok = Array.isArray(d.blok) && d.blok.length ? d.blok.map((y) => ({ ...y })) : String(d.konten || '').split(/\n\s*\n/).filter((t) => t.trim()).map((v) => ({ t: 'teks', v }));
      $('#b_judul').value = d.judul; $('#b_ring').value = d.ringkasan || ''; pratinjauCover(); gambarEditor(); hitungInfo();
      $('#jb').textContent = 'Ubah artikel'; $('#b_batal').style.display = 'inline-block'; $('#fb button[type=submit]').textContent = 'Simpan perubahan'; $('#fb').scrollIntoView({ behavior: 'smooth' });
    }));
    $('#b_batal').addEventListener('click', () => halamanKelolaBerita());
    $$('.hb').forEach((x) => x.addEventListener('click', async () => { if (!window.confirm('Hapus artikel ini?')) return; try { await deleteDoc(doc(db, 'berita', x.dataset.id)); toast('Artikel dihapus.'); halamanKelolaBerita(); } catch (er) { toast(pesanError(er), true); } }));
    gambarEditor(); hitungInfo();
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

// ---------- poster / pamflet ----------
const kartuPoster = (p) => { const g = gambarAman(p.gambar); return `<div class="card poster"><button type="button" class="poster-img" data-id="${esc(p.id)}" aria-label="Perbesar ${esc(p.judul)}">${g ? `<img src="${g}" alt="${esc(p.judul)}" loading="lazy">` : ''}</button><div class="poster-isi"><b>${esc(p.judul)}</b><div class="muted">${esc(tgl(p.dibuatPada))}</div>${p.tautan ? tombolTautan(p.tautan, p.label) : ''}</div></div>`; };
function pasangPerbesar(daftar) {
  $$('.poster-img').forEach((b) => b.addEventListener('click', () => {
    const p = daftar.find((x) => x.id === b.dataset.id); if (!p) return; const g = gambarAman(p.gambar); if (!g) return;
    const m = modal(`<img src="${g}" alt="${esc(p.judul)}" style="width:100%;border-radius:12px"><h3>${esc(p.judul)}</h3>${p.tautan ? `<p>${tombolTautan(p.tautan, p.label)}</p>` : ''}<div class="aksi"><button type="button" class="alt" id="pt">Tutup</button></div>`, { lebar: 720 });
    $('#pt', m.kotak).addEventListener('click', m.tutup);
  }));
}
async function muatPoster(n) {
  const q = n ? query(collection(db, 'poster'), orderBy('dibuatPada', 'desc'), limit(n)) : query(collection(db, 'poster'), orderBy('dibuatPada', 'desc'));
  const s = await getDocs(q); return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}
// Bagian poster di beranda (maksimal 3 terbaru). Mengisi elemen wadah; kosong bila belum ada poster.
export async function isiPosterBeranda(el) {
  try {
    const p = await muatPoster(3); if (!p.length || !el) return;
    el.innerHTML = `<h2>Poster</h2><div class="grid g3 poster-grid">${p.map(kartuPoster).join('')}</div><p style="text-align:center"><a href="#/poster">Lihat semua poster &rarr;</a></p>`;
    pasangPerbesar(p);
  } catch (e) { /* bagian tambahan */ }
}

export async function halamanPoster(dasar = 'poster') {
  kerangka('<p class="loading">Memuat...</p>', dasar);
  try {
    const p = await muatPoster(0);
    $('#main').innerHTML = `${judul('Poster', 'Pamflet dan informasi kegiatan terbaru.')}<div class="grid g3 poster-grid">${p.map(kartuPoster).join('') || '<p class="muted">Belum ada poster.</p>'}</div>`;
    pasangPerbesar(p);
  } catch (e) { $('#main').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}

export async function halamanKelolaPoster() {
  kerangka(`${judul('Kelola poster', 'Unggah gambar pamflet, tulis judul, dan tambahkan tautan terkait (media sosial atau formulir pendaftaran).')}<div id="isi"><p class="loading">Memuat...</p></div>`, 'op/poster');
  try {
    const daftar = await muatPoster(0); let gambar = ''; let editId = '';
    $('#isi').innerHTML = `<div class="card"><h3 id="jp">Tambah poster</h3><form id="fpo" novalidate>
      <label for="p_judul">Judul poster</label><input id="p_judul" required maxlength="150" placeholder="contoh: Pendaftaran Anggota Baru 2027">
      <label>Gambar pamflet</label><div class="aksi"><div class="pratinjau lebar" id="p_prev"><span class="muted">belum ada gambar</span></div><div><input type="file" id="p_file" accept="image/png,image/jpeg,image/webp"></div></div>
      <label for="p_url">Tautan terkait (opsional)</label><input id="p_url" maxlength="500" inputmode="url" placeholder="https://forms.gle/... atau https://www.instagram.com/...">
      <label for="p_lbl">Tulisan tombol (opsional)</label><input id="p_lbl" maxlength="80" placeholder="contoh: Daftar sekarang">
      <div class="aksi"><button type="submit">Simpan poster</button><button type="button" class="alt" id="p_batal" style="display:none">Batal ubah</button></div></form></div>
      <div class="card"><h3>Daftar poster (${daftar.length})</h3><div class="gulir"><table><tr><th>Poster</th><th>Judul</th><th>Tautan</th><th></th></tr>${daftar.map((x) => `<tr><td>${gambarAman(x.gambar) ? `<img src="${gambarAman(x.gambar)}" alt="" style="height:60px;border-radius:8px">` : ''}</td><td>${esc(x.judul)}</td><td class="muted">${x.tautan ? esc(jenisTautan(x.tautan).nama) : '-'}</td><td><div class="aksi"><button class="kecil alt ep" data-id="${esc(x.id)}">Ubah</button><button class="kecil bahaya hp" data-id="${esc(x.id)}">Hapus</button></div></td></tr>`).join('') || '<tr><td colspan="4">Belum ada poster.</td></tr>'}</table></div></div>`;
    const prev = () => { $('#p_prev').innerHTML = gambarAman(gambar) ? `<img src="${gambarAman(gambar)}" alt="Pratinjau">` : '<span class="muted">belum ada gambar</span>'; };
    $('#p_file').addEventListener('change', async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; try { gambar = await kompresGambar(f, { maxDim: 1100, maksChar: 320000 }); prev(); } catch (er) { toast(er.message, true); e.target.value = ''; } });
    $('#fpo').addEventListener('submit', async (e) => {
      e.preventDefault();
      const j = $('#p_judul').value.trim(), url = $('#p_url').value.trim(), lbl = $('#p_lbl').value.trim();
      if (!j) { toast('Judul poster wajib diisi.', true); return; }
      if (!gambar) { toast('Pilih gambar pamflet.', true); return; }
      if (url && !urlAman(url)) { toast('Tautan harus diawali https:// (contoh: https://forms.gle/...).', true); return; }
      const data = { judul: j, gambar, tautan: url, label: lbl };
      const btn = $('#fpo button[type=submit]'); btn.disabled = true;
      try {
        if (editId) await updateDoc(doc(db, 'poster', editId), { ...data, diubahPada: serverTimestamp() });
        else await addDoc(collection(db, 'poster'), { ...data, penulis: S.prof.nama, dibuatPada: serverTimestamp() });
        toast('Poster tersimpan.'); halamanKelolaPoster();
      } catch (er) { toast(pesanError(er), true); btn.disabled = false; }
    });
    $$('.ep').forEach((x) => x.addEventListener('click', () => {
      const d = daftar.find((y) => y.id === x.dataset.id); editId = d.id; gambar = d.gambar || '';
      $('#p_judul').value = d.judul; $('#p_url').value = d.tautan || ''; $('#p_lbl').value = d.label || ''; prev();
      $('#jp').textContent = 'Ubah poster'; $('#p_batal').style.display = 'inline-block'; $('#fpo').scrollIntoView({ behavior: 'smooth' });
    }));
    $('#p_batal').addEventListener('click', () => halamanKelolaPoster());
    $$('.hp').forEach((x) => x.addEventListener('click', async () => { if (!window.confirm('Hapus poster ini?')) return; try { await deleteDoc(doc(db, 'poster', x.dataset.id)); toast('Poster dihapus.'); halamanKelolaPoster(); } catch (er) { toast(pesanError(er), true); } }));
  } catch (e) { $('#isi').innerHTML = `<div class="ban err">${esc(pesanError(e))}</div>`; }
}
void sub; void onSnapshot;
