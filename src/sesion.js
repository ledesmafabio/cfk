import {
  GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut,
} from 'firebase/auth';
import { auth, esApk, esLocal } from './firebase.js';

// Todo el login vive acá. Dentro de una app de Android Google no permite el popup: el APK usa el login nativo.

export function entrar() {
  if (esLocal) {
    const cuenta = JSON.stringify({ sub: 'mecanico', email: 'mecanico@prueba.local', email_verified: true });
    return signInWithCredential(auth, GoogleAuthProvider.credential(cuenta));
  }
  if (esApk) return entrarNativo();
  const proveedor = new GoogleAuthProvider();
  proveedor.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, proveedor);
}

/** Android muestra las cuentas del celular y devuelve un token, con el que se abre la sesión de siempre. */
async function entrarNativo() {
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
  const { credential } = await FirebaseAuthentication.signInWithGoogle();
  return signInWithCredential(auth, GoogleAuthProvider.credential(credential.idToken));
}

export const salir = () => signOut(auth);
export const alCambiarSesion = (avisar) => onAuthStateChanged(auth, async (usuario) => {
  if (esLocal && usuario) await autorizarEnSimulador(usuario.uid);
  avisar(usuario);
});

/** Con Firebase simulado no hay consola: la cuenta de prueba se autoriza sola, como administrador. */
function autorizarEnSimulador(uid) {
  const url = `http://127.0.0.1:8080/v1/projects/demo-taller-cfk/databases/(default)/documents/autorizados/${uid}`;
  return fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner' }, body: '{"fields":{}}' }).catch(console.error);
}

/** Texto para mostrar, o null si el mecánico cerró la ventana a propósito. */
export function explicarErrorDeLogin(error) {
  switch (error.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'SIGN_IN_CANCELED':
      return null;
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana de Google. Permití las ventanas emergentes y probá de nuevo.';
    case 'auth/network-request-failed':
      return 'No hay conexión. Para entrar la primera vez hace falta internet.';
    case 'auth/unauthorized-domain':
      return 'Falta autorizar esta dirección en Firebase: Authentication → Configuración → Dominios autorizados.';
    case 'CREDENTIAL_NOT_AVAILABLE':
      return 'Google no devolvió ninguna cuenta. Revisá que el celular tenga una cuenta de Google y que la app Android esté registrada en Firebase con su huella SHA-1.';
    default:
      return `No se pudo entrar (${error.code ?? error.message}).`;
  }
}
