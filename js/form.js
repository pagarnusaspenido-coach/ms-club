// Isian biodata yang dipakai bersama: pendaftaran, profil, tambah atlet manual (kamus data atlet dan pelatih).
import { esc, optSabuk, hariIni, NIK_OK, WA_OK, $, hitungUmurIso } from './util.js';

const adaNilai = (v) => (v == null ? '' : v);

export function asuransiHtml(p, nilai) {
  const v = String(nilai || '').trim();
  const jenis = v === 'YA' ? 'bpjs' : (!v || v === 'TIDAK') ? 'tidak' : 'lain';
  return `<div class="row"><div><label for="${p}_asj">Asuransi kesehatan aktif</label><select id="${p}_asj">
    <option value="tidak" ${jenis === 'tidak' ? 'selected' : ''}>Tidak ada (TIDAK)</option><option value="bpjs" ${jenis === 'bpjs' ? 'selected' : ''}>BPJS Kesehatan (YA)</option><option value="lain" ${jenis === 'lain' ? 'selected' : ''}>Asuransi lain (tulis namanya)</option></select></div>
    <div id="${p}_asbox" style="${jenis === 'lain' ? '' : 'display:none'}"><label for="${p}_asn">Nama asuransi</label><input id="${p}_asn" maxlength="80" value="${jenis === 'lain' ? esc(v) : ''}"></div></div>`;
}
export function pasangAsuransi(p) {
  const s = $('#' + p + '_asj'); if (!s) return;
  const atur = () => { $('#' + p + '_asbox').style.display = s.value === 'lain' ? '' : 'none'; };
  s.addEventListener('change', atur); atur();
}
export function bacaAsuransi(p) {
  const j = $('#' + p + '_asj').value;
  if (j === 'bpjs') return { nilai: 'YA' };
  if (j === 'tidak') return { nilai: 'TIDAK' };
  const n = $('#' + p + '_asn').value.trim();
  return n ? { nilai: n } : { error: 'Tulis nama asuransi lain, atau pilih BPJS/TIDAK.' };
}

// Bidang atlet. opsi: {rantingList:[{id,nama}], kunciRanting:boolean, emailBaca:boolean, tampilFoto:boolean}
export function formAtletHtml(p, v = {}, opsi = {}) {
  const rl = opsi.rantingList || [];
  return `
  ${opsi.tampilFoto === false ? '' : `<div class="foto-kotak"><div class="pratinjau" id="${p}_prev"></div><div><label for="${p}_foto">Foto (PNG/JPG, dari perangkat)</label><input type="file" id="${p}_foto" accept="image/png,image/jpeg"><div class="muted">Otomatis dikecilkan agar hemat penyimpanan.</div></div></div>`}
  <div class="row">
    <div><label for="${p}_nama">Nama lengkap</label><input id="${p}_nama" required maxlength="80" value="${esc(v.nama)}" autocomplete="name"></div>
    <div><label for="${p}_nik">NIK (16 digit)</label><input id="${p}_nik" inputmode="numeric" maxlength="16" placeholder="16 digit angka" value="${esc(v.nik)}"></div>
    <div><label for="${p}_nia">NIA (opsional)</label><input id="${p}_nia" maxlength="30" value="${esc(v.nia)}"></div>
  </div>
  <div class="row">
    <div><label for="${p}_email">Email</label><input id="${p}_email" type="email" maxlength="120" value="${esc(v.email)}" ${opsi.emailBaca ? 'readonly' : ''} autocomplete="email"></div>
    <div><label for="${p}_noWa">No. WhatsApp</label><input id="${p}_noWa" inputmode="tel" maxlength="20" value="${esc(v.noWa)}"></div>
  </div>
  <div class="row">
    <div><label for="${p}_tempat">Tempat lahir</label><input id="${p}_tempat" maxlength="60" value="${esc(v.tempatLahir)}"></div>
    <div><label for="${p}_tgl">Tanggal lahir</label><input id="${p}_tgl" type="date" max="${hariIni()}" value="${esc(v.tglLahir)}"></div>
    <div><label for="${p}_jk">Jenis kelamin</label><select id="${p}_jk"><option value="L" ${v.jk !== 'P' ? 'selected' : ''}>Laki-laki</option><option value="P" ${v.jk === 'P' ? 'selected' : ''}>Perempuan</option></select></div>
  </div>
  <div class="row">
    <div><label for="${p}_tb">Tinggi badan (cm)</label><input id="${p}_tb" type="number" min="30" max="250" step="any" inputmode="decimal" value="${esc(adaNilai(v.tinggi))}"></div>
    <div><label for="${p}_bb">Berat badan (kg)</label><input id="${p}_bb" type="number" min="5" max="250" step="any" inputmode="decimal" value="${esc(adaNilai(v.berat))}"></div>
    <div><label for="${p}_sabuk">Tingkat sabuk</label><select id="${p}_sabuk">${optSabuk(v.sabuk)}</select></div>
  </div>
  <div class="row"><div><label for="${p}_ranting">Asal ranting/rayon</label>
    ${rl.length ? `<select id="${p}_ranting" ${opsi.kunciRanting ? 'disabled' : ''}><option value="">-- pilih ranting --</option>${rl.map((r) => `<option value="${esc(r.id)}" ${r.id === v.ranting ? 'selected' : ''}>${esc(r.nama)}${r.lokasi ? ' (' + esc(r.lokasi) + ')' : ''}</option>`).join('')}</select>` : '<p class="muted">Belum ada ranting terdaftar.</p>'}
    ${opsi.kunciRanting ? '<div class="muted">Ranting hanya dapat diubah oleh pelatih/admin.</div>' : ''}</div></div>
  <label for="${p}_alamat">Alamat domisili</label><input id="${p}_alamat" maxlength="200" value="${esc(v.alamat)}" autocomplete="street-address">
  <div class="row">
    <div><label for="${p}_ortu">Nama orang tua/wali</label><input id="${p}_ortu" maxlength="80" value="${esc(v.namaOrtu)}"></div>
    <div><label for="${p}_waortu">No. WhatsApp orang tua/wali</label><input id="${p}_waortu" inputmode="tel" maxlength="20" value="${esc(v.noWaOrtu)}"></div>
  </div>
  ${asuransiHtml(p, v.asuransi)}`;
}

// Membaca dan memeriksa isian. opsi: {perluEmail, perluRanting}
export function bacaFormAtlet(p, opsi = {}) {
  const g = (k) => ($('#' + p + '_' + k) ? $('#' + p + '_' + k).value.trim() : '');
  const nama = g('nama'), nik = g('nik'), tgl = g('tgl');
  const err = (m) => ({ error: m });
  if (!nama) return err('Nama lengkap wajib diisi.');
  if (!NIK_OK(nik)) return err('NIK harus 16 digit angka.');
  if (!tgl) return err('Tanggal lahir wajib diisi.');
  if (opsi.perluEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g('email'))) return err('Email tidak valid.');
  if (opsi.perluRanting && !g('ranting')) return err('Pilih ranting/rayon.');
  if (!WA_OK(g('noWa')) || !WA_OK(g('waortu'))) return err('Nomor WhatsApp tidak valid.');
  const tb = g('tb'), bb = g('bb');
  if (tb && (Number(tb) < 30 || Number(tb) > 250)) return err('Tinggi badan di luar rentang (30-250 cm).');
  if (bb && (Number(bb) < 5 || Number(bb) > 250)) return err('Berat badan di luar rentang (5-250 kg).');
  const as = bacaAsuransi(p); if (as.error) return err(as.error);
  if (opsi.lengkapSemua) { // biodata wajib lengkap saat pertama masuk (hanya NIA yang opsional)
    const kurang = [['tempat', 'Tempat lahir'], ['tb', 'Tinggi badan'], ['bb', 'Berat badan'], ['noWa', 'No. WhatsApp'], ['sabuk', 'Tingkat sabuk'], ['alamat', 'Alamat domisili'], ['ortu', 'Nama orang tua/wali'], ['waortu', 'No. WhatsApp orang tua/wali']].filter(([k]) => !g(k)).map(([, n]) => n);
    if (kurang.length) return err('Lengkapi dahulu: ' + kurang.join(', ') + '.');
  }
  return {
    data: {
      nama, nik, nia: g('nia'), email: g('email').toLowerCase(), noWa: g('noWa'), tempatLahir: g('tempat'), tglLahir: tgl, jk: g('jk') === 'P' ? 'P' : 'L',
      tinggi: tb ? Number(tb) : null, berat: bb ? Number(bb) : null, sabuk: g('sabuk'), ranting: g('ranting'), alamat: g('alamat'),
      namaOrtu: g('ortu'), noWaOrtu: g('waortu'), asuransi: as.nilai,
    },
  };
}
export const umurDari = (tglLahir) => hitungUmurIso(tglLahir);

// Bidang pelatih.
export function formPelatihHtml(p, v = {}, opsi = {}) {
  return `
  <div class="foto-kotak"><div class="pratinjau" id="${p}_prev"></div><div><label for="${p}_foto">Foto (PNG/JPG, dari perangkat)</label><input type="file" id="${p}_foto" accept="image/png,image/jpeg"></div></div>
  <div class="row">
    <div><label for="${p}_nama">Nama lengkap</label><input id="${p}_nama" required maxlength="80" value="${esc(v.nama)}"></div>
    <div><label for="${p}_nik">NIK (16 digit)</label><input id="${p}_nik" inputmode="numeric" maxlength="16" value="${esc(v.nik)}"></div>
    <div><label for="${p}_nia">NIA</label><input id="${p}_nia" maxlength="30" value="${esc(v.nia)}"></div>
  </div>
  <div class="row">
    <div><label for="${p}_email">Email</label><input id="${p}_email" type="email" maxlength="120" value="${esc(v.email)}" ${opsi.emailBaca ? 'readonly' : ''}></div>
    <div><label for="${p}_noWa">No. WhatsApp</label><input id="${p}_noWa" inputmode="tel" maxlength="20" value="${esc(v.noWa)}"></div>
  </div>
  <div class="row">
    <div><label for="${p}_tempat">Tempat lahir</label><input id="${p}_tempat" maxlength="60" value="${esc(v.tempatLahir)}"></div>
    <div><label for="${p}_tgl">Tanggal lahir</label><input id="${p}_tgl" type="date" max="${hariIni()}" value="${esc(v.tglLahir)}"></div>
    <div><label for="${p}_jk">Jenis kelamin</label><select id="${p}_jk"><option value="L" ${v.jk !== 'P' ? 'selected' : ''}>Laki-laki</option><option value="P" ${v.jk === 'P' ? 'selected' : ''}>Perempuan</option></select></div>
  </div>
  <div class="row">
    <div><label for="${p}_sabuk">Tingkat sabuk</label><select id="${p}_sabuk">${optSabuk(v.sabuk)}</select></div>
    ${opsi.rantingMinta ? `<div><label for="${p}_rm">Ranting/rayon yang dibina</label><input id="${p}_rm" maxlength="100" value="${esc(v.rantingMinta)}" placeholder="contoh: Ranting Penido"></div>` : ''}
  </div>
  <label for="${p}_alamat">Alamat domisili</label><input id="${p}_alamat" maxlength="200" value="${esc(v.alamat)}">`;
}
export function bacaFormPelatih(p, opsi = {}) {
  const g = (k) => ($('#' + p + '_' + k) ? $('#' + p + '_' + k).value.trim() : '');
  const err = (m) => ({ error: m });
  if (!g('nama')) return err('Nama lengkap wajib diisi.');
  if (!NIK_OK(g('nik'))) return err('NIK harus 16 digit angka.');
  if (!g('tgl')) return err('Tanggal lahir wajib diisi.');
  if (opsi.perluEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g('email'))) return err('Email tidak valid.');
  if (!WA_OK(g('noWa'))) return err('Nomor WhatsApp tidak valid.');
  if (opsi.rantingMinta && !g('rm')) return err('Isi ranting/rayon yang dibina.');
  if (opsi.lengkapSemua) {
    const kurang = [['tempat', 'Tempat lahir'], ['noWa', 'No. WhatsApp'], ['sabuk', 'Tingkat sabuk'], ['alamat', 'Alamat domisili']].filter(([k]) => !g(k)).map(([, n]) => n);
    if (kurang.length) return err('Lengkapi dahulu: ' + kurang.join(', ') + '.');
  }
  return { data: { nama: g('nama'), nik: g('nik'), nia: g('nia'), email: g('email').toLowerCase(), noWa: g('noWa'), tempatLahir: g('tempat'), tglLahir: g('tgl'), jk: g('jk') === 'P' ? 'P' : 'L', sabuk: g('sabuk'), alamat: g('alamat'), rantingMinta: g('rm') } };
}
