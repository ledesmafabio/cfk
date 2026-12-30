import {
  addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { auth, db, esApk } from '../firebase.js';
import { describirError } from '../logica/errores.js';

const MAXIMO_ERRORES = 20;
const errores = new Set();

/**
 * Anota qué se hizo, para que el administrador pueda rastrear un problema. Nunca van nombres, teléfonos,
 * patentes ni montos. Se guarda aparte del cambio: si falla, el trabajo del taller sigue igual.
 */
export function anotar(accion, { orden, error } = {}) {
  const uid = auth?.currentUser?.uid;
  if (!uid) return;
  addDoc(collection(db, 'auditoria'), {
    uid,
    accion,
    orden: orden?.numero ?? null,
    error: error ?? null,
    version: __VERSION__,
    plataforma: esApk ? 'apk' : 'web',
    fecha: Timestamp.now(), // cuándo pasó, según el dispositivo
    recibido: serverTimestamp(), // cuándo llegó, según Firebase
  }).catch(() => {});
}

/** Anota un error una sola vez por sesión, para no llenar el registro si se repite. */
export function anotarError(donde, error) {
  console.error(error);
  const texto = describirError(error);
  const clave = `${donde} ${texto}`;
  if (errores.has(clave) || errores.size >= MAXIMO_ERRORES) return;
  errores.add(clave);
  anotar(donde, { error: texto });
}

/** Las reglas son las que protegen la auditoría; esto solo decide si se muestra el acceso. */
export async function esAdministrador() {
  try {
    const cuenta = await getDoc(doc(db, 'autorizados', auth.currentUser.uid));
    return cuenta.data()?.admin === true;
  } catch {
    return false;
  }
}

/** Últimos registros, del más nuevo al más viejo, con el nombre de cada cuenta. */
export async function leerAuditoria(cantidad) {
  const [registros, cuentas] = await Promise.all([
    getDocs(query(collection(db, 'auditoria'), orderBy('recibido', 'desc'), limit(cantidad))),
    getDocs(collection(db, 'autorizados')),
  ]);
  const nombres = new Map(cuentas.docs.map((d) => [d.id, d.data().nombre]));
  return registros.docs.map((d) => ({ ...d.data(), cuenta: nombres.get(d.data().uid) || d.data().uid }));
}
