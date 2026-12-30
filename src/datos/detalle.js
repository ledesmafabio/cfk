import { collection, doc, onSnapshot, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase.js';
import { calcularEstadoCobro, calcularTotales } from '../logica/totales.js';
import { congelar, itemsPendientes, totalDe, ultimoPresupuesto } from '../logica/presupuesto.js';
import { cambioParaDeshacer, DESHECHO, ESTADOS, ESTADOS_FINALES } from '../logica/estados.js';
import { anotar, anotarError } from './auditoria.js';
import { anotarCambioEstado, anotarKm, evento } from './ordenes.js';
import { eliminado, refDoc, vigentes } from './taller.js';

const SUBCOLECCIONES = ['items', 'pagos', 'presupuestos', 'tickets', 'eventos'];
const refOrden = (id) => refDoc('ordenes', id);

/**
 * Sigue una orden con sus ítems, pagos, presupuestos, tickets y eventos. Avisa cuando está todo cargado, con
 * `{ orden, items, pagos, presupuestos, tickets, eventos }`, o con null si la orden no existe.
 */
export function seguirDetalle(ordenId, avisar, fallo) {
  const partes = {};
  const alDia = {};
  const huellas = {};
  const recibir = (nombre, valor, foto) => {
    // La confirmación del servidor llega como otro aviso con los mismos datos. Volver a dibujar ahí
    // sacaría el foco del campo que se está escribiendo.
    const huella = JSON.stringify(valor);
    const cambio = huellas[nombre] !== huella;
    huellas[nombre] = huella;
    partes[nombre] = ORDENAR[nombre]?.(valor) ?? valor;
    alDia[nombre] = !foto.metadata.fromCache && !foto.metadata.hasPendingWrites;
    if (partes.orden === null) avisar(null);
    else if (['orden', ...SUBCOLECCIONES].every((n) => partes[n])) {
      if (cambio) avisar({ ...partes });
      if (Object.values(alDia).every(Boolean)) corregirTotales(partes).catch((e) => anotarError('Corregir totales', e));
    }
  };
  const opciones = { includeMetadataChanges: true };
  const cortes = [
    onSnapshot(refOrden(ordenId), opciones, (d) => recibir('orden', d.exists() && !d.data().eliminado ? { id: d.id, ...d.data() } : null, d), fallo),
    ...SUBCOLECCIONES.map((nombre) => onSnapshot(collection(refOrden(ordenId), nombre), opciones, (foto) => (
      recibir(nombre, vigentes(foto), foto)), fallo)),
  ];
  return () => cortes.forEach((c) => c());
}

// El mismo orden en la pantalla y en el mensaje al cliente.
const ORDEN_TIPOS = ['manoObra', 'repuesto', 'insumo', 'tercero', 'revision'];
const ORDENAR = {
  items: (items) => items.sort((a, b) => (
    ORDEN_TIPOS.indexOf(a.tipo) - ORDEN_TIPOS.indexOf(b.tipo) || a.descripcion.localeCompare(b.descripcion, 'es'))),
  pagos: (pagos) => pagos.sort((a, b) => a.numeroEntrega - b.numeroEntrega),
  eventos: (eventos) => eventos.sort((a, b) => a.fecha.toMillis() - b.fecha.toMillis()),
  tickets: (tickets) => tickets.sort((a, b) => a.fecha.toMillis() - b.fecha.toMillis()),
};

function camposDeCobro(items, pagos) {
  const totales = calcularTotales(items, pagos);
  return { totales, estadoCobro: calcularEstadoCobro(totales) };
}

/** Si se cargó algo sin conexión o desde otro dispositivo, los totales guardados pueden quedar viejos. */
async function corregirTotales({ orden, items, pagos }) {
  const campos = camposDeCobro(items, pagos);
  const iguales = campos.estadoCobro === orden.estadoCobro
    && Object.keys(campos.totales).every((k) => campos.totales[k] === orden.totales[k]);
  if (!iguales) await updateDoc(refOrden(orden.id), campos);
}

/** Crea o reemplaza un ítem y recalcula los totales en la misma operación. */
export function guardarItem({ orden, items, pagos }, { id, ...item }) {
  const lote = writeBatch(db);
  const ref = id ? doc(refOrden(orden.id), 'items', id) : doc(collection(refOrden(orden.id), 'items'));
  lote.set(ref, item);
  lote.update(refOrden(orden.id), camposDeCobro([...items.filter((i) => i.id !== id), item], pagos));
  anotar(id ? 'Editó un ítem' : 'Agregó un ítem', { orden });
  return lote.commit();
}

export function borrarItem({ orden, items, pagos }, id) {
  const lote = writeBatch(db);
  lote.update(doc(refOrden(orden.id), 'items', id), eliminado());
  lote.update(refOrden(orden.id), camposDeCobro(items.filter((i) => i.id !== id), pagos));
  anotar('Borró un ítem', { orden });
  return lote.commit();
}

/** Registra dinero recibido. Puede ser en cualquier momento, incluso con el auto entregado. */
export function guardarPago({ orden, items, pagos }, { monto, medio, fecha, nota }) {
  const lote = writeBatch(db);
  const todos = [...pagos, { monto }];
  const campos = camposDeCobro(items, todos);
  lote.set(doc(collection(refOrden(orden.id), 'pagos')), {
    monto, medio, nota, fecha: Timestamp.fromDate(fecha), numeroEntrega: todos.length, saldoDespues: campos.totales.saldo,
  });
  lote.update(refOrden(orden.id), campos);
  anotar('Registró un pago', { orden });
  return lote.commit();
}

/** Solo se borra el último pago: así la numeración y el saldo de los anteriores siguen siendo ciertos. */
export function borrarUltimoPago({ orden, items, pagos }) {
  const lote = writeBatch(db);
  lote.update(doc(refOrden(orden.id), 'pagos', pagos.at(-1).id), eliminado());
  lote.update(refOrden(orden.id), camposDeCobro(items, pagos.slice(0, -1)));
  anotar('Borró el último pago', { orden });
  return lote.commit();
}

/**
 * Registra un presupuesto enviado con los ítems elegidos. Si había otro esperando respuesta,
 * lo reemplaza: el anterior queda como rechazado.
 */
export function registrarPresupuesto({ orden, items, presupuestos }, elegidos) {
  const lote = writeBatch(db);
  const ahora = Timestamp.now();
  const anterior = ultimoPresupuesto(presupuestos);
  const ref = doc(collection(refOrden(orden.id), 'presupuestos'));

  lote.set(ref, {
    version: (anterior?.version ?? 0) + 1,
    total: totalDe(elegidos),
    detalle: congelar(elegidos),
    estado: 'enviado',
    enviadoEn: ahora,
    respondidoEn: null,
    canal: 'whatsapp',
  });
  if (anterior?.estado === 'enviado') {
    lote.update(doc(refOrden(orden.id), 'presupuestos', anterior.id), { estado: 'rechazado', respondidoEn: ahora });
  }
  const ids = new Set(elegidos.map((i) => i.id));
  for (const item of itemsPendientes(items, presupuestos)) {
    lote.update(doc(refOrden(orden.id), 'items', item.id), { presupuestoId: ids.has(item.id) ? ref.id : null });
  }
  if (orden.estado !== 'presupuestoEnviado') anotarCambioEstado(lote, orden, 'presupuestoEnviado');
  anotar('Envió un presupuesto', { orden });
  return lote.commit();
}

/**
 * Anota la respuesta del cliente. Si rechaza, los ítems de ese presupuesto salen de la orden para no
 * cobrarlos (quedan en el detalle del presupuesto); la revisión se cobra igual.
 */
export function responderPresupuesto({ orden, items, pagos }, presupuesto, { aceptado, estadoNuevo }) {
  const lote = writeBatch(db);
  lote.update(doc(refOrden(orden.id), 'presupuestos', presupuesto.id), {
    estado: aceptado ? 'aceptado' : 'rechazado', respondidoEn: Timestamp.now(),
  });
  if (!aceptado) {
    const salen = items.filter((i) => i.presupuestoId === presupuesto.id && i.tipo !== 'revision');
    salen.forEach((i) => lote.update(doc(refOrden(orden.id), 'items', i.id), eliminado()));
    lote.update(refOrden(orden.id), camposDeCobro(items.filter((i) => !salen.includes(i)), pagos));
  }
  anotarCambioEstado(lote, orden, estadoNuevo);
  anotar(`Presupuesto ${aceptado ? 'aceptado' : 'rechazado'}, pasó a ${ESTADOS[estadoNuevo].toLowerCase()}`, { orden });
  return lote.commit();
}

/** Crea o reemplaza un ticket y deja vinculados a él solo los ítems de `itemIds`. */
export function guardarTicket({ orden, items }, { id, fecha, ...ticket }, itemIds) {
  const lote = writeBatch(db);
  const tickets = collection(refOrden(orden.id), 'tickets');
  const ref = id ? doc(tickets, id) : doc(tickets);
  lote.set(ref, { ...ticket, fecha: Timestamp.fromDate(fecha) });
  for (const item of items) {
    const ticketId = itemIds.includes(item.id) ? ref.id : null;
    if (ticketId || item.ticketId === ref.id) lote.update(doc(refOrden(orden.id), 'items', item.id), { ticketId });
  }
  anotar(id ? 'Editó un ticket' : 'Agregó un ticket', { orden });
  return lote.commit();
}

export function borrarTicket({ orden, items }, id) {
  const lote = writeBatch(db);
  lote.update(doc(refOrden(orden.id), 'tickets', id), eliminado());
  items.filter((i) => i.ticketId === id).forEach((i) => lote.update(doc(refOrden(orden.id), 'items', i.id), { ticketId: null }));
  anotar('Borró un ticket', { orden });
  return lote.commit();
}

/** Guarda el registro de service y actualiza los kilómetros del auto. */
export function guardarService(orden, { fecha, ...service }) {
  const lote = writeBatch(db);
  lote.update(refOrden(orden.id), { service: { ...service, fecha: Timestamp.fromDate(fecha) } });
  lote.update(refDoc('autos', orden.autoId), { kmUltimo: service.km, proximoCambioKm: service.kmProximoCambio });
  anotar('Guardó el registro de service', { orden });
  return lote.commit();
}

/** Vuelve atrás el último cambio de estado, con todo lo que ese cambio había hecho (CONTEXTO.md, sección 5). */
export function deshacerCambio({ orden, items, pagos, presupuestos, eventos }) {
  const { estadoAnterior, estadoNuevo } = cambioParaDeshacer(eventos);
  const lote = writeBatch(db);
  const cambios = { estado: estadoAnterior };

  if (estadoNuevo === 'ingresado') {
    cambios['fechas.ingreso'] = null;
    cambios['fechas.entregaEstimada'] = null;
  }
  if (ESTADOS_FINALES.includes(estadoNuevo)) {
    Object.assign(cambios, { 'fechas.entrega': null, garantiaHasta: null, kmEgreso: null });
    anotarKm(lote, orden.autoId, orden, { ...orden, kmEgreso: null });
  }

  const presupuesto = ultimoPresupuesto(presupuestos);
  const refPresupuesto = presupuesto && doc(refOrden(orden.id), 'presupuestos', presupuesto.id);
  if (estadoNuevo === 'presupuestoEnviado' && presupuesto) lote.update(refPresupuesto, { estado: 'borrador' });
  if (estadoAnterior === 'presupuestoEnviado' && presupuesto) {
    lote.update(refPresupuesto, { estado: 'enviado', respondidoEn: null });
    if (presupuesto.estado === 'rechazado') {
      const vuelven = presupuesto.detalle.filter((d) => !items.some((i) => i.id === d.id))
        .map((d) => ({ ...d, estadoRepuesto: null, ticketId: null, presupuestoId: presupuesto.id }));
      vuelven.forEach(({ id, ...item }) => lote.set(doc(refOrden(orden.id), 'items', id), item));
      Object.assign(cambios, camposDeCobro([...items, ...vuelven], pagos));
    }
  }

  lote.update(refOrden(orden.id), cambios);
  lote.set(doc(collection(refOrden(orden.id), 'eventos')), evento(estadoNuevo, estadoAnterior, Timestamp.now(), DESHECHO));
  anotar(`Deshizo un cambio, volvió a ${ESTADOS[estadoAnterior].toLowerCase()}`, { orden });
  return lote.commit();
}
