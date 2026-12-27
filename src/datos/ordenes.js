import {
  doc, onSnapshot, orderBy, query, runTransaction, Timestamp, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase.js';
import { puedePasar } from '../logica/estados.js';
import { calcularGarantiaHasta } from '../logica/garantia.js';
import { datos, refColeccion, refDoc, refTaller } from './taller.js';

/** Crea la orden con el número siguiente del taller. Necesita conexión para no repetir números. */
export function crearOrden({ auto, cliente, enTaller, estimacionDias, ...campos }) {
  const ahora = Timestamp.now();
  const estado = enTaller ? 'ingresado' : 'consulta';
  const ref = doc(refColeccion('ordenes'));

  return runTransaction(db, async (tx) => {
    const numero = ((await tx.get(refTaller())).data().contadorOrdenes ?? 0) + 1;
    tx.update(refTaller(), { contadorOrdenes: numero });
    tx.set(ref, {
      ...campos,
      numero,
      estado,
      autoId: auto.id,
      patente: auto.patente,
      clienteId: cliente.id,
      clienteNombre: cliente.nombre,
      diagnosticoInicial: '',
      estimacionDias,
      fechas: {
        consulta: enTaller ? null : ahora,
        ingreso: enTaller ? ahora : null,
        entregaEstimada: enTaller ? sumarDias(ahora, estimacionDias) : null,
        entrega: null,
      },
      totales: { manoObra: 0, repuestos: 0, total: 0, pagado: 0, saldo: 0 },
      estadoCobro: 'pendiente',
      garantiaHasta: null,
    });
    tx.set(doc(refColeccion('ordenes', ref.id, 'eventos')), evento(null, estado, ahora));
    return ref.id;
  });
}

/** Pasa la orden a otro estado y lo deja anotado en `eventos`. */
export function cambiarEstado(orden, estadoNuevo, { kmEgreso } = {}) {
  if (!puedePasar(orden, estadoNuevo)) {
    throw new Error(`Una orden no puede pasar de ${orden.estado} a ${estadoNuevo}`);
  }
  const ahora = Timestamp.now();
  const cambios = { estado: estadoNuevo };
  if (estadoNuevo === 'ingresado') {
    cambios['fechas.ingreso'] = ahora;
    cambios['fechas.entregaEstimada'] = sumarDias(ahora, orden.estimacionDias);
  }
  if (estadoNuevo === 'entregada' || estadoNuevo === 'devueltaSinReparar') cambios['fechas.entrega'] = ahora;
  if (estadoNuevo === 'entregada') {
    cambios.garantiaHasta = Timestamp.fromDate(calcularGarantiaHasta(ahora.toDate(), datos.taller.plazoGarantiaDias));
    if (kmEgreso) cambios.kmEgreso = kmEgreso;
  }

  const lote = writeBatch(db);
  lote.update(refDoc('ordenes', orden.id), cambios);
  lote.set(doc(refColeccion('ordenes', orden.id, 'eventos')), evento(orden.estado, estadoNuevo, ahora));
  return lote.commit();
}

export function seguirOrden(id, avisar, fallo) {
  return onSnapshot(refDoc('ordenes', id), (d) => avisar(d.exists() ? { id: d.id, ...d.data() } : null), fallo);
}

export function seguirHistorial(autoId, avisar, fallo) {
  const consulta = query(refColeccion('ordenes'), where('autoId', '==', autoId), orderBy('fechas.ingreso', 'desc'));
  return onSnapshot(consulta, (foto) => avisar(foto.docs.map((d) => ({ id: d.id, ...d.data() }))), fallo);
}

const evento = (estadoAnterior, estadoNuevo, fecha) => ({ estadoAnterior, estadoNuevo, fecha, nota: '' });

function sumarDias(marca, dias) {
  return dias ? Timestamp.fromMillis(marca.toMillis() + dias * 86_400_000) : null;
}
