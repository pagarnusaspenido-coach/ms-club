// Konfigurasi Web App Firebase milik proyek MS CLUB.
// Konfigurasi ini BOLEH publik. Yang melindungi data adalah aturan Firestore (firestore.rules).
// Jangan menaruh kata sandi, kunci Gemini, atau data atlet di file ini atau di repositori.
export const firebaseConfig = {
  apiKey: 'AIzaSyCFQi2yHe7SllH9GqlFYTAdAfI-o9LImqA',
  authDomain: 'ms-club-af0c3.firebaseapp.com',
  projectId: 'ms-club-af0c3',
  storageBucket: 'ms-club-af0c3.firebasestorage.app',
  messagingSenderId: '482479242357',
  appId: '1:482479242357:web:f0e3763b4029eaf87a4c3c',
  measurementId: 'G-6LZ2W803H3',
};

// Opsional tetapi disarankan: kunci situs reCAPTCHA v3 untuk Firebase App Check.
export const appCheckSiteKey = '';

// Wilayah Cloud Functions (harus sama dengan wilayah di functions/index.js).
export const functionsRegion = 'us-central1';
