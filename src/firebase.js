import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  terminate, waitForPendingWrites,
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

const esperar = (ms) => new Promise((listo) => { setTimeout(listo, ms); });

/** ¿Ya llegó todo al servidor? Sin conexión y con cambios guardados en el dispositivo, da false. */
export const todoSubido = (ms = 5000) => Promise.race([waitForPendingWrites(db).then(() => true), esperar(ms).then(() => false)]);

export const cerrarBase = () => terminate(db);

/** Borra lo que Firestore guardó en este dispositivo. Otra pestaña abierta lo traba un momento, hasta que se recarga. */
export async function borrarDatosLocales() {
  await cerrarBase();
  for (let intento = 1; ; intento += 1) {
    try {
      await clearIndexedDbPersistence(db);
      return;
    } catch (error) {
      if (intento === 10) throw error;
      await esperar(300);
    }
  }
}
