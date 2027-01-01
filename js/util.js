// Fungsi bantu umum (tanpa Firebase): DOM, format, hash, gambar, kamera, tanda tangan, kekuatan sandi.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const f1 = (x) => (x == null || Number.isNaN(x) ? '-' : Number(x).toFixed(1));
export const urutNama = (a, b) => String(a.nama).localeCompare(String(b.nama));
export const rupiah = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');

const dua = (n) => String(n).padStart(2, '0');
export const tglIso = (d) => `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
export const hariIni = () => tglIso(new Date());
export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const hariDari = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return HARI[new Date(y, m - 1, d).getDay()]; };
export const tglPanjang = (iso) => { if (!iso) return '-'; const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }); };
export const tgl = (ts) => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : ''; };
export const jam = (ts) => { const d = ts && ts.toDate ? ts.toDate() : null; return d ? `${dua(d.getHours())}:${dua(d.getMinutes())}` : ''; };
export const tglJam = (ts) => (ts && ts.toDate ? `${tgl(ts)} ${jam(ts)}` : '');
export const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);

// Hanya izinkan alamat https:// untuk tautan yang diisi pengguna.
export const urlAman = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '');
// Hanya izinkan data:image yang dibuat aplikasi (hasil kompres) untuk atribut src.
export const gambarAman = (u) => (/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(String(u || '')) ? String(u) : '');

// ---------- normalisasi dan hash (untuk login dengan nama/NIK) ----------
export const normNama = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
export const slugNama = (s) => normNama(s).replace(/ /g, '');
export const emailSintetis = (nama) => `${slugNama(nama)}@msclub.invalid`;
export async function sha256(teks) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teks));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}
export const kunciLogin = (jenis, nilai) => sha256(`msclub|${jenis}|${jenis === 'm' ? normNama(nilai) : jenis === 'u' ? slugNama(nilai) : String(nilai).trim().toLowerCase()}`);

// ---------- kekuatan sandi ----------
export function kekuatanSandi(pw) {
  const p = String(pw || '');
  let skor = 0;
  if (p.length >= 8) skor++;
  if (p.length >= 12) skor++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) skor++;
  if (/\d/.test(p)) skor++;
  if (/[^A-Za-z0-9]/.test(p)) skor++;
  if (/^(password|12345678|qwerty|msatlet123|pelatihms|msclub)/i.test(p)) skor = Math.min(skor, 1);
  const label = ['Sangat lemah', 'Lemah', 'Cukup', 'Kuat', 'Sangat kuat', 'Sangat kuat'][p.length ? skor : 0];
  const ok = p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p) && skor >= 2 && !/^(msatlet123|pelatihms)$/i.test(p);
  return { skor: Math.min(skor, 4), label: p.length ? label : '', ok };
}
export function pasangSandi(inputId, { meter = true } = {}) {
  const el = document.getElementById(inputId); if (!el) return;
  const bungkus = document.createElement('div'); bungkus.className = 'pw-wrap';
  el.parentNode.insertBefore(bungkus, el); bungkus.appendChild(el);
  const tbl = document.createElement('button'); tbl.type = 'button'; tbl.className = 'pw-toggle'; tbl.textContent = 'Lihat'; tbl.setAttribute('aria-label', 'Tampilkan atau sembunyikan kata sandi');
  tbl.addEventListener('click', () => { const t = el.type === 'password'; el.type = t ? 'text' : 'password'; tbl.textContent = t ? 'Sembunyi' : 'Lihat'; });
  bungkus.appendChild(tbl);
  if (!meter) return;
  const m = document.createElement('div'); m.className = 'pw-meter'; m.innerHTML = '<div class="pw-bar"><i></i></div><small></small>';
  bungkus.after(m);
  const upd = () => { const k = kekuatanSandi(el.value); $('i', m).style.width = (el.value ? (k.skor + 1) * 20 : 0) + '%'; m.dataset.k = el.value ? k.skor : ''; $('small', m).textContent = el.value ? `${k.label}${k.ok ? '' : ' (minimal 8 karakter, ada huruf dan angka)'}` : ''; };
  el.addEventListener('input', upd);
}

// ---------- toast ----------
let toastT;
export function toast(msg, err = false) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.className = (err ? 'err' : 'ok') + ' tampil';
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, err ? 7000 : 4000);
}
export function pesanError(e) {
  const c = e && e.code ? String(e.code) : '';
  if (c.includes('permission-denied')) return 'Akses ditolak oleh aturan keamanan. Periksa peran, ranting, status akun, atau batas waktu.';
  if (c.includes('unavailable') || c.includes('network')) return 'Tidak ada koneksi atau layanan sedang tidak tersedia.';
  if (c.includes('auth/invalid-credential') || c.includes('auth/wrong-password') || c.includes('auth/user-not-found') || c.includes('auth/invalid-email')) return 'Data masuk atau kata sandi salah.';
  if (c.includes('auth/email-already-in-use')) return 'Email sudah terdaftar.';
  if (c.includes('auth/weak-password')) return 'Kata sandi terlalu lemah (minimal 6 karakter).';
  if (c.includes('auth/operation-not-allowed')) return 'Login Email/Password belum diaktifkan di Firebase Authentication.';
  if (c.includes('auth/too-many-requests')) return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.';
  if (c.includes('auth/requires-recent-login')) return 'Demi keamanan, silakan keluar lalu masuk lagi sebelum mengganti kata sandi.';
  if (c.includes('failed-precondition') && /index/i.test(String(e.message))) return 'Index database belum dibuat. Buka tautan di konsol browser (F12) untuk membuatnya, atau lihat README.';
  return (e && e.message) || 'Terjadi kesalahan.';
}

// ---------- modal sederhana ----------
export function modal(html, { lebar = 560 } = {}) {
  const lap = document.createElement('div'); lap.className = 'modal-lap';
  lap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" style="max-width:${lebar}px">${html}</div>`;
  document.body.appendChild(lap);
  const tutup = () => lap.remove();
  lap.addEventListener('mousedown', (e) => { if (e.target === lap) tutup(); });
  return { el: lap, kotak: lap.firstElementChild, tutup };
}
export const konfirmasi = (teks) => window.confirm(teks);

// ---------- gambar: ambil dari berkas, kecilkan, simpan sebagai data URL ----------
function muatGambar(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Berkas bukan gambar yang valid.')); };
    img.src = url;
  });
}
// Mengecilkan gambar sampai ukurannya (panjang teks) di bawah batas. Hasil: data URL jpeg/png.
export async function kompresGambar(file, { maxDim = 360, maksChar = 90000, png = false } = {}) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Pilih berkas gambar PNG atau JPG.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Ukuran berkas terlalu besar (maksimal 12 MB).');
  const img = await muatGambar(file);
  let dim = maxDim, q = 0.85;
  for (let i = 0; i < 12; i++) {
    const sk = Math.min(1, dim / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * sk)); c.height = Math.max(1, Math.round(img.height * sk));
    const g = c.getContext('2d');
    if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(img, 0, 0, c.width, c.height);
    const out = png && i < 4 ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', q);
    if (out.length <= maksChar) return out;
    if (i >= 3 || !png) { q = Math.max(0.4, q - 0.1); dim = Math.round(dim * 0.85); } else dim = Math.round(dim * 0.8);
  }
  throw new Error('Gambar masih terlalu besar setelah dikecilkan. Pilih gambar lain.');
}
// Komponen unggah foto: input file + pratinjau. Mengembalikan fungsi ambil() untuk nilai terakhir.
export function pasangUnggahFoto(idInput, idPratinjau, awal = '', opsi = {}) {
  const inp = document.getElementById(idInput), pr = document.getElementById(idPratinjau);
  let nilai = awal || '';
  const tampil = () => { pr.innerHTML = nilai ? `<img src="${gambarAman(nilai)}" alt="Pratinjau">` : '<span class="muted">belum ada foto</span>'; };
  tampil();
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try { nilai = await kompresGambar(f, opsi); tampil(); } catch (e) { toast(e.message, true); inp.value = ''; }
  });
  return { ambil: () => nilai, hapus: () => { nilai = ''; inp.value = ''; tampil(); } };
}

// ---------- kamera langsung (tanpa galeri) dengan stempel waktu ----------
export function ambilFotoKamera() {
  return new Promise((resolve, reject) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { reject(new Error('Kamera tidak tersedia di perangkat atau browser ini. Gunakan HP dengan HTTPS.')); return; }
    const m = modal(`<h3>Ambil foto</h3><p class="muted">Foto diambil langsung dari kamera dan diberi tanggal serta jam. Unggah dari galeri tidak tersedia.</p>
      <div class="kamera"><video autoplay playsinline muted></video></div>
      <div class="aksi"><button type="button" id="kmJepret">Ambil foto</button> <button type="button" class="alt" id="kmBatal">Batal</button></div>`, { lebar: 480 });
    const v = $('video', m.kotak); let strm = null; let selesai = false;
    const bersih = () => { selesai = true; if (strm) strm.getTracks().forEach((t) => t.stop()); m.tutup(); };
    $('#kmBatal', m.kotak).addEventListener('click', () => { bersih(); reject(new Error('Pengambilan foto dibatalkan.')); });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1024 } }, audio: false }).then((s) => {
      if (selesai) { s.getTracks().forEach((t) => t.stop()); return; }
      strm = s; v.srcObject = s;
    }).catch((e) => { bersih(); reject(new Error('Kamera tidak bisa dibuka. Izinkan akses kamera di browser. (' + (e.name || 'error') + ')')); });
    $('#kmJepret', m.kotak).addEventListener('click', () => {
      if (!v.videoWidth) { toast('Kamera belum siap, tunggu sebentar.', true); return; }
      const sk = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * sk); c.height = Math.round(v.videoHeight * sk);
      const g = c.getContext('2d'); g.drawImage(v, 0, 0, c.width, c.height);
      const cap = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' });
      g.font = `${Math.max(14, Math.round(c.width / 28))}px sans-serif`;
      const w = g.measureText(cap).width + 16, h = Math.max(14, Math.round(c.width / 28)) + 12;
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, c.height - h, w, h);
      g.fillStyle = '#fff'; g.fillText(cap, 8, c.height - 8);
      let q = 0.6, out = c.toDataURL('image/jpeg', q);
      while (out.length > 110000 && q > 0.3) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      bersih(); resolve(out);
    });
  });
}

// ---------- papan tanda tangan ----------
export function papanTtd(idCanvas) {
  const c = document.getElementById(idCanvas); const g = c.getContext('2d');
  let gambar = false, ada = false, terakhir = null;
  const atur = () => { g.lineWidth = 2.2; g.lineCap = 'round'; g.strokeStyle = '#10223a'; };
  atur();
  const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.style.touchAction = 'none';
  c.addEventListener('pointerdown', (e) => { gambar = true; terakhir = pos(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
  c.addEventListener('pointermove', (e) => {
    if (!gambar) return; const p = pos(e); g.beginPath(); g.moveTo(...terakhir); g.lineTo(...p); g.stroke(); terakhir = p; ada = true; e.preventDefault();
  });
  const stop = () => { gambar = false; };
  c.addEventListener('pointerup', stop); c.addEventListener('pointercancel', stop); c.addEventListener('pointerleave', stop);
  return {
    ada: () => ada,
    hapus: () => { g.clearRect(0, 0, c.width, c.height); ada = false; },
    ambil: () => {
      const t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const x = t.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); x.drawImage(c, 0, 0);
      return t.toDataURL('image/png');
    },
  };
}

// ---------- Excel (SheetJS dimuat saat dibutuhkan) ----------
let xlsxMuat = null;
export function muatXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxMuat) {
    xlsxMuat = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = () => res(window.XLSX); s.onerror = () => { xlsxMuat = null; rej(new Error('Pustaka Excel gagal dimuat. Periksa koneksi internet.')); };
      document.head.appendChild(s);
    });
  }
  return xlsxMuat;
}

// ---------- usia dan data ----------
export const hitungUmurIso = (lahir, acuan = hariIni()) => {
  if (!lahir) return null; const [y1, m1, d1] = lahir.split('-').map(Number); const [y2, m2, d2] = acuan.split('-').map(Number);
  let u = y2 - y1; if (m2 < m1 || (m2 === m1 && d2 < d1)) u--; return u;
};
export const NIK_OK = (s) => /^\d{16}$/.test(String(s || '').trim());
export const WA_OK = (s) => !s || /^[0-9+][0-9 \-]{7,18}$/.test(String(s).trim());
export function ubahAsuransi(v) { const t = String(v || '').trim(); if (!t) return 'TIDAK'; if (/^bpjs/i.test(t) || /^ya$/i.test(t)) return 'YA'; if (/^(tidak|tdk|no|-)$/i.test(t)) return 'TIDAK'; return t; }
export function unduhTeks(nama, teks, tipe = 'text/csv') {
  const b = new Blob([teks], { type: tipe + ';charset=utf-8' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = nama; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const SABUK = ['Dasar', 'Putih', 'Kuning', 'Merah', 'Biru', 'Cokelat', 'Hitam I', 'Hitam II', 'Hitam III'];
export const optSabuk = (v) => `<option value="">-- pilih --</option>${SABUK.map((s) => `<option ${s === v ? 'selected' : ''}>${s}</option>`).join('')}${v && !SABUK.includes(v) ? `<option selected>${esc(v)}</option>` : ''}`;

// ---------- lokasi (untuk bukti izin/sakit) ----------
// Mengembalikan teks "lintang,bujur,akurasi" atau '' bila tidak tersedia. Tidak pernah melempar error.
export function ambilLokasi() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { resolve({ lokasi: '', pesan: 'Browser ini tidak mendukung lokasi.' }); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lokasi: `${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)},${Math.round(p.coords.accuracy || 0)}`, pesan: '' }),
      (e) => resolve({ lokasi: '', pesan: e && e.code === 1 ? 'Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini.' : 'Lokasi tidak dapat dibaca. Pastikan GPS/lokasi HP menyala.' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}
const POLA_LOKASI = /^(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)(?:,(\d+))?$/;
// Tautan Google Maps dari teks lokasi, atau null bila tidak sah.
export function tautanPeta(lokasi) {
  const m = POLA_LOKASI.exec(String(lokasi || '')); if (!m) return null;
  const la = Number(m[1]), lo = Number(m[2]); if (Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  return `https://www.google.com/maps?q=${la},${lo}`;
}
export const akurasiLokasi = (lokasi) => { const m = POLA_LOKASI.exec(String(lokasi || '')); return m && m[3] ? Number(m[3]) : null; };
export const htmlLokasi = (lokasi) => { const u = tautanPeta(lokasi); if (!u) return ''; const ak = akurasiLokasi(lokasi); return `<a href="${u}" target="_blank" rel="noopener noreferrer">📍 Lihat lokasi di Google Maps</a>${ak ? ` <span class="muted">(akurasi sekitar ${ak} m)</span>` : ''}`; };
