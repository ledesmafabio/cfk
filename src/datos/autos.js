import { doc, getDocsFromServer, query, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase.js';
import { normalizarPatente } from '../logica/patente.js';
import { anotar } from './auditoria.js';
import { datos, eliminado, refColeccion, refDoc } from './taller.js';

// Sin conexión, Firestore guarda en el teléfono y sincroniza después, pero la promesa recién se
// cumple al llegar al servidor. Por eso las pantallas no esperan estas funciones para seguir.

/** Guarda un cliente nuevo o existente. Devuelve el id y la promesa del guardado. */
export function guardarCliente(id, cliente) {
  const lote = writeBatch(db);
  const ref = id ? refDoc('clientes', id) : doc(refColeccion('clientes'));
  lote.set(ref, cliente, { merge: true });
  anotar(id ? 'Editó un cliente' : 'Cargó un cliente');
  return { id: ref.id, guardado: lote.commit() };
}

/** Guarda el auto y, si `clienteNuevo` viene, crea el cliente en la misma operación. */
export function guardarAuto(auto, clienteNuevo) {
  const lote = writeBatch(db);
  const patente = normalizarPatente(auto.patente);
  let { clienteId } = auto;
  if (clienteNuevo) {
    const ref = doc(refColeccion('clientes'));
    lote.set(ref, clienteNuevo);
    clienteId = ref.id;
  }
  anotar(datos.autos.has(patente) ? 'Editó un auto' : 'Cargó un auto');
  lote.set(refDoc('autos', patente), { ...auto, patente, clienteId }, { merge: datos.autos.has(patente) });
  return { id: patente, guardado: lote.commit() };
}

/**
 * Corrige la patente junto con los demás datos. Como la patente es el id del auto, se crea el documento
 * nuevo, se marca eliminado el anterior y se cambian sus órdenes. Necesita conexión para encontrarlas todas.
 */
export async function cambiarPatente(patenteAnterior, auto, clienteNuevo) {
  const patente = normalizarPatente(auto.patente);
  const { id: _, ...anterior } = datos.autos.get(patenteAnterior);
  const ordenes = await getDocsFromServer(query(refColeccion('ordenes'), where('autoId', '==', patenteAnterior)));
  const lote = writeBatch(db);
  let { clienteId } = auto;
  if (clienteNuevo) {
    const ref = doc(refColeccion('clientes'));
    lote.set(ref, clienteNuevo);
    clienteId = ref.id;
  }
  lote.set(refDoc('autos', patente), { ...anterior, ...auto, patente, clienteId });
  lote.update(refDoc('autos', patenteAnterior), eliminado());
  ordenes.forEach((o) => lote.update(o.ref, { autoId: patente, patente }));
  await lote.commit();
  anotar('Cambió una patente');
  return patente;
}

/** Busca por patente (aunque esté incompleta), nombre o teléfono del cliente, marca o modelo. */
export function buscarAutos(texto) {
  const plano = sinTildes(texto).trim();
  if (!plano) return [];
  const patente = normalizarPatente(texto);
  const numero = texto.replace(/\D/g, '');
  return [...datos.autos.values()].filter((auto) => {
    const cliente = datos.clientes.get(auto.clienteId);
    return (patente && auto.patente.includes(patente))
      || (numero.length >= 4 && cliente?.telefonoWhatsApp?.includes(numero))
      || sinTildes(`${cliente?.nombre ?? ''} ${auto.marca} ${auto.modelo}`).includes(plano);
  });
}

const sinTildes = (t) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export const nombreAuto = (auto) => [auto?.marca, auto?.modelo].filter(Boolean).join(' ');
