import {
  doc, onSnapshot, query, runTransaction, Timestamp, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase.js';
import { ESTADOS, ESTADOS_FINALES, puedePasar } from '../logica/estados.js';
import { calcularGarantiaHasta } from '../logica/garantia.js';
import { kmUltimoDelAuto } from '../logica/kilometros.js';
import { anotar } from './auditoria.js';
import { datos, refColeccion, refDoc, refTaller } from './taller.js';

/** Crea la orden con el número siguiente del taller. Necesita conexión para no repetir números. */
export async function crearOrden({ auto, cliente, enTaller, estimacionDias, ...campos }) {
  const ahora = Timestamp.now();
  const estado = enTaller ? 'ingresado' : 'consulta';
  const ref = doc(refColeccion('ordenes'));

  const numero = await runTransaction(db, async (tx) => {
    const siguiente = ((await tx.get(refTaller())).data().contadorOrdenes ?? 0) + 1;
    tx.update(refTaller(), { contadorOrdenes: siguiente });
    tx.set(ref, {
      ...campos,
      numero: siguiente,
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
    anotarKm(tx, auto.id, null, campos);
    return siguiente;
  });
  anotar('Abrió una orden', { orden: { numero } });
  return ref.id;
}

/** Pasa la orden a otro estado. `datosExtra` son campos de la orden que se guardan junto con el cambio. */
export function cambiarEstado(orden, estadoNuevo, datosExtra) {
  const lote = writeBatch(db);
  anotarCambioEstado(lote, orden, estadoNuevo, datosExtra);
  anotar(`Pasó a ${ESTADOS[estadoNuevo].toLowerCase()}`, { orden });
  return lote.commit();
}

/** Corrige los datos con los que se abrió la orden. */
export function corregirOrden(orden, campos) {
  const lote = writeBatch(db);
  lote.update(refDoc('ordenes', orden.id), {
    ...campos,
    'fechas.entregaEstimada': orden.fechas.ingreso ? sumarDias(orden.fechas.ingreso, campos.estimacionDias) : null,
  });
  anotarKm(lote, orden.autoId, orden, { ...orden, ...campos });
  anotar('Editó los datos de la orden', { orden });
  return lote.commit();
}

/** Suma a un lote o transacción el último km del auto, si la orden lo cambia. */
export function anotarKm(escritura, autoId, ordenAntes, ordenDespues) {
  const auto = datos.autos.get(autoId);
  if (!auto) return;
  const kmUltimo = kmUltimoDelAuto(auto.kmUltimo, ordenAntes, ordenDespues);
  if (kmUltimo !== (auto.kmUltimo ?? null)) escritura.update(refDoc('autos', autoId), { kmUltimo });
}

/** Suma a un lote el cambio de estado, con sus fechas, y el registro en `eventos`. */
export function anotarCambioEstado(lote, orden, estadoNuevo, datosExtra = {}) {
  if (!puedePasar(orden, estadoNuevo)) {
    throw new Error(`Una orden no puede pasar de ${orden.estado} a ${estadoNuevo}`);
  }
  const ahora = Timestamp.now();
  const cambios = { ...datosExtra, estado: estadoNuevo };
  if (estadoNuevo === 'ingresado') {
    cambios['fechas.ingreso'] = ahora;
    cambios['fechas.entregaEstimada'] = sumarDias(ahora, orden.estimacionDias);
  }
  if (ESTADOS_FINALES.includes(estadoNuevo)) cambios['fechas.entrega'] = ahora;
  if (estadoNuevo === 'entregada') {
    cambios.garantiaHasta = Timestamp.fromDate(calcularGarantiaHasta(ahora.toDate(), datos.taller.plazoGarantiaDias));
  }
  lote.update(refDoc('ordenes', orden.id), cambios);
  lote.set(doc(refColeccion('ordenes', orden.id, 'eventos')), evento(orden.estado, estadoNuevo, ahora));
  if (datosExtra.kmEgreso) anotarKm(lote, orden.autoId, orden, { ...orden, ...datosExtra });
}

// Se ordena acá y no en la consulta: son pocas órdenes y así Firestore no necesita índices compuestos.
const lista = (foto) => foto.docs.map((d) => ({ id: d.id, ...d.data() }));
const milis = (marca) => marca?.toMillis() ?? 0;

/** Órdenes de un auto, de la más nueva a la más vieja. */
export function seguirHistorial(autoId, avisar, fallo) {
  const inicio = (o) => milis(o.fechas.ingreso ?? o.fechas.consulta);
  const consulta = query(refColeccion('ordenes'), where('autoId', '==', autoId));
  return onSnapshot(consulta, (foto) => avisar(lista(foto).sort((a, b) => inicio(b) - inicio(a))), fallo);
}

/** Órdenes sin cobrar del todo, primero las que hace más que se entregaron. */
export function seguirSinSaldar(avisar, fallo) {
  const consulta = query(refColeccion('ordenes'), where('estadoCobro', 'in', ['pendiente', 'parcial']));
  return onSnapshot(consulta, (foto) => avisar(lista(foto).sort((a, b) => milis(a.fechas.entrega) - milis(b.fechas.entrega))), fallo);
}

export const evento = (estadoAnterior, estadoNuevo, fecha, nota = '') => ({ estadoAnterior, estadoNuevo, fecha, nota });

function sumarDias(marca, dias) {
  return dias ? Timestamp.fromMillis(marca.toMillis() + dias * 86_400_000) : null;
}
