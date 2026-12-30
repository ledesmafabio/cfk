import {
  getDocsFromServer, serverTimestamp, Timestamp, updateDoc, writeBatch,
} from 'firebase/firestore';
import { db, todoSubido } from '../firebase.js';
import { aTextoPlano, DE_LA_ORDEN, FECHAS } from '../logica/respaldo.js';
import { planearRestauracion } from '../logica/restaurar.js';
import { anotar } from './auditoria.js';
import { datos, eliminado, refColeccion, refDoc, refTaller } from './taller.js';

const A_LA_VEZ = 10;
const POR_LOTE = 50;

const leer = async (...ruta) => (await getDocsFromServer(refColeccion(...ruta))).docs.map((d) => ({ id: d.id, ...d.data() }));

/** Todo lo guardado del taller, leído del servidor, con las fechas como texto. */
export async function leerTodo() {
  // Lo que todavía no se subió no está en el servidor y faltaría en la copia.
  if (!await todoSubido()) throw new Error('sin-subir');
  const [clientes, autos, ordenes] = await Promise.all([leer('clientes'), leer('autos'), leer('ordenes')]);
  for (let i = 0; i < ordenes.length; i += A_LA_VEZ) {
    await Promise.all(ordenes.slice(i, i + A_LA_VEZ).map(async (orden) => {
      const partes = await Promise.all(DE_LA_ORDEN.map((nombre) => leer('ordenes', orden.id, nombre)));
      DE_LA_ORDEN.forEach((nombre, n) => { orden[nombre] = partes[n]; });
    }));
  }
  const { restaurando: _, ...taller } = datos.taller;
  return aTextoPlano({ formato: 1, creado: new Date(), taller, clientes, autos, ordenes });
}

export const aArchivo = (contenido) => JSON.stringify(contenido, null, 1);

export async function armarRespaldo() {
  const todo = await leerTodo();
  anotar('Descargó una copia de seguridad');
  return aArchivo(todo);
}

/** Vuelve a pasar a Timestamp los campos de fecha de un documento de esa colección. */
function conFechas(coleccion, documento) {
  const copia = structuredClone(documento);
  for (const campo of FECHAS[coleccion] ?? []) {
    const partes = campo.split('.');
    const ultimo = partes.pop();
    const lugar = partes.reduce((o, p) => o?.[p], copia);
    if (lugar?.[ultimo]) lugar[ultimo] = Timestamp.fromDate(new Date(lugar[ultimo]));
  }
  return copia;
}

/** Las reglas tienen un tope de cuentas por pedido: si un lote grande no pasa, se prueba por mitades. */
async function guardarPasos(pasos) {
  const lote = writeBatch(db);
  pasos.forEach((paso) => paso(lote));
  try {
    await lote.commit();
  } catch (error) {
    if (error.code !== 'permission-denied' || pasos.length === 1) throw error;
    const mitad = Math.ceil(pasos.length / 2);
    await guardarPasos(pasos.slice(0, mitad));
    await guardarPasos(pasos.slice(mitad));
  }
}

/**
 * Deja el taller según la copia. No se puede hacer en una sola operación: si se corta la conexión no se pierde
 * nada, porque lo que sobra solo se marca como eliminado, y se completa restaurando de nuevo.
 * `actual` es lo que había al empezar, de leerTodo().
 */
export async function restaurar(copia, actual, modo, avance) {
  const plan = planearRestauracion(copia, actual, modo);
  anotar(`Empezó una restauración ${modo}`);
  // Las reglas permiten eliminar y corregir el historial solo mientras este permiso está puesto, y vence en una hora.
  // Los datos del taller van en el mismo paso, por si están dañados: sin arreglarlos, las reglas no dejan guardar nada.
  await updateDoc(refTaller(), { ...plan.taller, restaurando: serverTimestamp() });

  const pasos = [
    ...plan.escribir.map(({ ruta, datos: d }) => (lote) => lote.set(refDoc(...ruta), conFechas(ruta.at(-2), d))),
    ...plan.eliminar.map((ruta) => (lote) => lote.update(refDoc(...ruta), eliminado())),
  ];
  for (let i = 0; i < pasos.length; i += POR_LOTE) {
    avance(i, pasos.length);
    await guardarPasos(pasos.slice(i, i + POR_LOTE));
  }
  await updateDoc(refTaller(), { restaurando: null });
  anotar(`Terminó una restauración ${modo}`);
}
