import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { initializeAppCheck, ReCaptchaV3Provider } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getFunctions } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js';
import { firebaseConfig, appCheckSiteKey, functionsRegion } from './firebase-config.js';

export const app = initializeApp(firebaseConfig);
if (appCheckSiteKey) {
  initializeAppCheck(app, { provider: new ReCaptchaV3Provider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
}
export const auth = getAuth(app);
export const db = getFirestore(app);
export const fns = getFunctions(app, functionsRegion);
export const configured = !String(firebaseConfig.apiKey).startsWith('ISI');

// Aplikasi kedua (terpisah) dipakai pelatih/admin untuk membuatkan akun orang lain
// tanpa mengeluarkan dirinya sendiri dari sesi login.
let sekunder = null;
export function appSekunder() {
  if (!sekunder) {
    const a2 = initializeApp(firebaseConfig, 'sekunder');
    if (appCheckSiteKey) initializeAppCheck(a2, { provider: new ReCaptchaV3Provider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
    sekunder = { app: a2, auth: getAuth(a2), db: getFirestore(a2) };
  }
  return sekunder;
}

export * from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
export * from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
export { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js';
