import { leerCopia, sobranCopias, tocaCopia } from '../logica/respaldo.js';
import { contarTodo } from '../logica/restaurar.js';
import { anotar, anotarError } from './auditoria.js';
import { aArchivo, leerTodo } from './respaldo.js';
import { datos } from './taller.js';

// Las copias quedan en este dispositivo, en una base aparte de la de Firestore: tienen que servir aunque falle
// Firebase, y siguen estando después de cerrar sesión. Cada cuenta ve solo las suyas.
const ESPERA_AL_ABRIR = 15_000;
const CADA_HORA = 3_600_000;

const promesa = (pedido) => new Promise((listo, fallo) => {
  pedido.onsuccess = () => listo(pedido.result);
  pedido.onerror = () => fallo(pedido.error);
});

/** Abre la base, hace la operación y espera a que quede guardada. */
async function conCopias(modo, operacion) {
  const pedido = indexedDB.open('cfk-copias', 1);
  pedido.onupgradeneeded = () => pedido.result.createObjectStore('copias', { keyPath: 'id', autoIncrement: true });
  const base = await promesa(pedido);
  try {
    const transaccion = base.transaction('copias', modo);
    const guardada = new Promise((listo, fallo) => {
      transaccion.oncomplete = listo;
      transaccion.onabort = () => fallo(transaccion.error);
    });
    const [resultado] = await Promise.all([promesa(operacion(transaccion.objectStore('copias'))), guardada]);
    return resultado;
  } finally {
    base.close();
  }
}

/** Copias de esta cuenta guardadas en el dispositivo, de la más nueva a la más vieja. */
export async function listarCopias() {
  const todas = await conCopias('readonly', (copias) => copias.getAll());
  return todas.filter((c) => c.uid === datos.taller?.duenioUid).sort((a, b) => b.creado.localeCompare(a.creado));
}

/** Guarda una copia en el dispositivo. `tipo`: 'automatica' o 'previa' (antes de una restauración). */
export async function guardarCopia(contenido, tipo) {
  const { creado, taller: { duenioUid: uid } } = contenido;
  await conCopias('readwrite', (copias) => copias.add({ uid, creado, tipo, ...contarTodo(contenido), texto: aArchivo(contenido) }));
  // Sin esto el navegador puede borrarlas si al dispositivo le falta espacio. Si no lo concede, igual quedan guardadas.
  navigator.storage?.persist?.().catch(() => {});
  for (const id of sobranCopias(await listarCopias())) await conCopias('readwrite', (copias) => copias.delete(id));
}

export const abrirCopia = ({ texto }) => leerCopia(texto);

let haciendo = false;
/** Hace la copia automática si ya corresponde. No hay servidor propio: pasa mientras la app está abierta. */
async function copiarSiToca() {
  if (haciendo || !datos.taller || datos.taller.restaurando || !navigator.onLine) return;
  haciendo = true;
  try {
    const ultima = (await listarCopias()).find((c) => c.tipo === 'automatica');
    if (!tocaCopia(datos.taller.frecuenciaCopia, ultima && Date.parse(ultima.creado), Date.now())) return;
    await guardarCopia(await leerTodo(), 'automatica');
    anotar('Se guardó una copia automática');
  } catch (error) {
    if (error.message !== 'sin-subir') anotarError('No se pudo guardar la copia automática', error);
  } finally {
    haciendo = false;
  }
}

/** Revisa al abrir la app, sin demorar la primera pantalla, al volver a ella y cada hora. */
export function vigilarCopias() {
  setTimeout(copiarSiToca, ESPERA_AL_ABRIR);
  setInterval(copiarSiToca, CADA_HORA);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) copiarSiToca(); });
}
