import {
  browserPopupRedirectResolver, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut,
} from 'firebase/auth';
import { auth, esLocal } from './firebase.js';

// Todo el login vive acá. Para el APK hay que cambiar solo `entrar`: dentro de una app de Android
// Google no permite el popup y se usa el login nativo.

export function entrar() {
  if (esLocal) {
    const cuenta = JSON.stringify({ sub: 'mecanico', email: 'mecanico@prueba.local', email_verified: true });
    return signInWithCredential(auth, GoogleAuthProvider.credential(cuenta));
  }
  const proveedor = new GoogleAuthProvider();
  proveedor.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, proveedor, browserPopupRedirectResolver);
}

export const salir = () => signOut(auth);
export const alCambiarSesion = (avisar) => onAuthStateChanged(auth, avisar);

/** Texto para mostrar, o null si el mecánico cerró la ventana a propósito. */
export function explicarErrorDeLogin(error) {
  switch (error.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana de Google. Permití las ventanas emergentes y probá de nuevo.';
    case 'auth/network-request-failed':
      return 'No hay conexión. Para entrar la primera vez hace falta internet.';
    case 'auth/unauthorized-domain':
      return 'Falta autorizar esta dirección en Firebase: Authentication → Configuración → Dominios autorizados.';
    default:
      return `No se pudo entrar (${error.code ?? error.message}).`;
  }
}
