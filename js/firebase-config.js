// ISI file ini dengan konfigurasi Web App dari Firebase Console:
// Project settings > General > Your apps > Web app > SDK setup and configuration.
// Konfigurasi ini BOLEH publik. Yang melindungi data adalah aturan Firestore (firestore.rules).
export const firebaseConfig = {
  apiKey: 'ISI_API_KEY',
  authDomain: 'ISI_PROJECT_ID.firebaseapp.com',
  projectId: 'ISI_PROJECT_ID',
  storageBucket: 'ISI_PROJECT_ID.appspot.com',
  messagingSenderId: 'ISI',
  appId: 'ISI',
};

// Opsional tetapi disarankan: kunci situs reCAPTCHA v3 untuk Firebase App Check.
export const appCheckSiteKey = '';

// Wilayah Cloud Functions (harus sama dengan wilayah di functions/index.js).
export const functionsRegion = 'us-central1';
