import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore';
import { firebaseConfig } from './firebase-config.js';

/** `npm run dev:local` trabaja contra Firebase simulado en la computadora, sin tocar datos reales. */
export const esLocal = import.meta.env.MODE === 'simulado';
export const hayConfiguracion = esLocal || Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export let auth;
export let db;

if (hayConfiguracion) {
  const app = initializeApp(esLocal ? { apiKey: 'demo', projectId: 'demo-taller-cfk' } : firebaseConfig);
  // El popup de Google se carga recién al tocar el botón (sesion.js), no al abrir la app.
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (esLocal) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}
