// Akun: masuk dengan email/NIK/nama/username, peta login, dan pembuatan akun orang lain lewat aplikasi kedua.
import { F, auth, db, S } from './state.js';
import { kunciLogin, emailSintetis, NIK_OK } from './util.js';

const { doc, getDoc, setDoc, serverTimestamp } = F;
export const SANDI_AWAL = 'MSatlet123'; // sandi bawaan akun yang dibuatkan pelatih; wajib diganti saat masuk pertama.

// Menulis kunci peta login yang belum ada (hanya create; tidak menimpa milik orang lain).
export async function tulisPeta(dbX, uid, email, { nama, nik, username } = {}) {
  email = String(email || '').toLowerCase();
  const daftar = [['e', email]];
  if (nama) daftar.push(['m', nama]);
  if (NIK_OK(nik)) daftar.push(['n', nik]);
  if (username) daftar.push(['u', username]);
  for (const [jenis, nilai] of daftar) {
    try {
      const ref = doc(dbX, 'login_map', await kunciLogin(jenis, nilai));
      const ada = await getDoc(ref);
      if (!ada.exists()) await setDoc(ref, { uid, email });
    } catch (e) { /* abaikan: peta hanya kemudahan, bukan syarat */ }
  }
}

async function cariEmail(jenis, nilai) {
  try { const d = await getDoc(doc(db, 'login_map', await kunciLogin(jenis, nilai))); return d.exists() ? d.data().email : null; } catch (e) { return null; }
}

// Masuk dengan salah satu: email, NIK (16 digit), nama pengguna atau nama lengkap.
export async function masukDengan(pengenal, sandi) {
  const id = String(pengenal || '').trim();
  const kandidat = [];
  const tambah = (e) => { if (e && !kandidat.includes(e)) kandidat.push(String(e).toLowerCase()); };
  if (id.includes('@')) tambah(id);
  else if (NIK_OK(id)) { tambah(await cariEmail('n', id)); tambah(`${id}@msclub.invalid`); }
  else { tambah(await cariEmail('u', id)); tambah(await cariEmail('m', id)); tambah(emailSintetis(id)); }
  let galat = null;
  for (const em of kandidat) {
    try { return await F.signInWithEmailAndPassword(auth, em, sandi); } catch (e) {
      galat = e; if (String(e.code).includes('too-many-requests')) break;
    }
  }
  throw galat || Object.assign(new Error('Data masuk atau kata sandi salah.'), { code: 'auth/invalid-credential' });
}

// Membuat akun Firebase Auth untuk orang lain tanpa mengeluarkan pembuat dari sesinya.
// Akun baru menulis dokumen users dan peta login-nya sendiri (sesuai aturan keamanan), lalu keluar dari aplikasi kedua.
export async function buatAkunOrang({ email, sandi = SANDI_AWAL, nama, nik, username, wajibGanti = true }) {
  const k = F.appSekunder();
  email = String(email).toLowerCase();
  const cred = await F.createUserWithEmailAndPassword(k.auth, email, sandi);
  const uid = cred.user.uid;
  try {
    await setDoc(doc(k.db, 'users', uid), { nama, email, role: 'anggota', dibuatPada: serverTimestamp(), wajibGantiSandi: wajibGanti });
    await tulisPeta(k.db, uid, email, { nama, nik, username });
  } catch (e) {
    e.uid = uid; throw e;
  } finally {
    try { await F.signOut(k.auth); } catch (e2) { /* abaikan */ }
  }
  return uid;
}

export function emailUntukAtlet(email, nik) {
  const e = String(email || '').trim().toLowerCase();
  if (e) return e;
  return NIK_OK(nik) ? `${nik}@msclub.invalid` : '';
}
void S;
