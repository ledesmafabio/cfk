import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore';
import { firebaseConfig } from './firebase-config.js';

/** `npm run dev:local` trabaja contra Firebase simulado en la computadora, sin tocar datos reales. */
export const esLocal = import.meta.env.MODE === 'simulado';
/** Compilada con `npm run build:apk`, para la app de Android. */
export const esApk = import.meta.env.MODE === 'apk';
export const hayConfiguracion = esLocal || Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export let auth;
export let db;

if (hayConfiguracion) {
  const app = initializeApp(esLocal ? { apiKey: 'demo', projectId: 'demo-taller-cfk' } : firebaseConfig);
  auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    // En celulares se prepara al abrir la app: si se cargara recién al tocar "Entrar", el navegador
    // podría bloquear la ventana de Google.
    popupRedirectResolver: esLocal || esApk ? undefined : browserPopupRedirectResolver,
  });
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (esLocal) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}
