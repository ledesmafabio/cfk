import { kmDeOrden } from './kilometros.js';
import { DE_LA_ORDEN } from './respaldo.js';
import { calcularEstadoCobro, calcularTotales } from './totales.js';

const DEL_TALLER = ['nombre', 'telefono', 'direccion', 'plazoGarantiaDias', 'intervaloAceiteKm', 'entregasAviso', 'frecuenciaCopia'];

const porId = (lista) => new Map(lista.map((d) => [d.id, d]));
const ordenar = (v) => {
  if (Array.isArray(v)) return v.map(ordenar);
  return v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])])) : v;
};
const vivos = (lista) => lista.filter((d) => !d.eliminado);
const iguales = (a, b) => JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b));

/** Separa el documento de la orden de sus subcolecciones. */
function separar(orden) {
  const documento = { ...orden };
  DE_LA_ORDEN.forEach((nombre) => delete documento[nombre]);
  return documento;
}

/** ¿La orden cambió de estado o tuvo otro presupuesto después de la copia? */
function avanzo(deLaCopia, deAhora) {
  return ['eventos', 'presupuestos'].some((nombre) => {
    const viejos = porId(deLaCopia[nombre]);
    return vivos(deAhora[nombre]).some((d) => !viejos.has(d.id));
  });
}

/** Junta la orden de la copia con lo que se le agregó después, y rehace los totales. */
function juntarOrden(deLaCopia, deAhora) {
  const junta = { ...deLaCopia };
  for (const nombre of DE_LA_ORDEN) {
    const viejos = porId(deLaCopia[nombre]);
    junta[nombre] = [...deLaCopia[nombre], ...deAhora[nombre].filter((d) => !viejos.has(d.id))];
  }
  junta.totales = calcularTotales(vivos(junta.items), vivos(junta.pagos));
  junta.estadoCobro = calcularEstadoCobro(junta.totales);
  // Si se había borrado un pago y se cargó otro, los dos tienen el mismo número.
  const enOrden = vivos(junta.pagos).sort((a, b) => a.numeroEntrega - b.numeroEntrega || String(a.fecha).localeCompare(String(b.fecha)));
  junta.pagos = [...junta.pagos.filter((p) => p.eliminado), ...enOrden.map((p, i) => ({ ...p, numeroEntrega: i + 1 }))];
  return junta;
}

/** El auto vuelve a la copia, sin perder los km que le dejaron las órdenes que se conservan. */
function juntarAuto(deLaCopia, deAhora, conservadas) {
  const suyas = conservadas.filter((o) => o.autoId === deLaCopia.id);
  const km = Math.max(deLaCopia.kmUltimo ?? 0, ...suyas.map(kmDeOrden));
  const auto = { ...deLaCopia, kmUltimo: km || null };
  if (deAhora && suyas.some((o) => o.service)) auto.proximoCambioKm = deAhora.proximoCambioKm ?? null;
  return auto;
}

/** Cómo tiene que quedar el taller. */
function resultado(copia, actual, modo) {
  if (modo === 'limpia') return copia;
  const [clientes, autos, ordenes] = ['clientes', 'autos', 'ordenes'].map((n) => porId(actual[n]));
  const enCopia = porId(copia.ordenes);
  const conservadas = vivos(actual.ordenes).filter((o) => !enCopia.has(o.id) || avanzo(enCopia.get(o.id), o));
  const intactas = new Set(conservadas.map((o) => o.id));
  copia.clientes.forEach((c) => clientes.set(c.id, c));
  copia.autos.forEach((a) => autos.set(a.id, juntarAuto(a, autos.get(a.id), conservadas)));
  for (const o of copia.ordenes) {
    if (!intactas.has(o.id)) ordenes.set(o.id, ordenes.has(o.id) ? juntarOrden(o, ordenes.get(o.id)) : o);
  }
  return { clientes: [...clientes.values()], autos: [...autos.values()], ordenes: [...ordenes.values()] };
}

/** Lista plana de documentos: ruta → datos. Las partes de una orden van antes que la orden. */
function aplanar({ clientes, autos, ordenes }) {
  const plano = new Map();
  const sumar = (ruta, { id, ...datos }) => plano.set([...ruta, id].join('/'), datos);
  clientes.forEach((c) => sumar(['clientes'], c));
  autos.forEach((a) => sumar(['autos'], a));
  for (const o of ordenes) {
    DE_LA_ORDEN.forEach((nombre) => o[nombre].forEach((d) => sumar(['ordenes', o.id, nombre], d)));
    sumar(['ordenes'], separar(o));
  }
  return plano;
}

/**
 * Qué hay que escribir y marcar como eliminado para restaurar. Las fechas van como texto, igual que en el archivo.
 * - limpia: el taller queda igual que en la copia.
 * - aditiva: lo de la copia vuelve a sus valores y se conserva lo que se cargó después. Una orden que cambió de
 *   estado o de presupuesto después de la copia queda como está: mezclarla la dejaría incoherente.
 */
export function planearRestauracion(copia, actual, modo) {
  const final = resultado(copia, actual, modo);
  const antes = aplanar(actual);
  const despues = aplanar(final);
  // El número de orden nunca vuelve atrás: esos números ya se usaron con clientes.
  const numeros = [...copia.ordenes, ...actual.ordenes].map((o) => o.numero).filter(Number.isInteger);
  const contadorOrdenes = Math.max(copia.taller.contadorOrdenes ?? 0, actual.taller.contadorOrdenes ?? 0, 0, ...numeros);
  const taller = { contadorOrdenes };
  DEL_TALLER.forEach((campo) => { if (copia.taller[campo] !== undefined) taller[campo] = copia.taller[campo]; });
  return {
    taller,
    escribir: [...despues].filter(([ruta, d]) => !antes.has(ruta) || !iguales(d, antes.get(ruta)))
      .map(([ruta, datos]) => ({ ruta: ruta.split('/'), datos })),
    eliminar: [...antes].filter(([ruta, d]) => !despues.has(ruta) && !d.eliminado).map(([ruta]) => ruta.split('/')),
  };
}

/** Cuántas cosas cargadas después de la copia hay de cada tipo. */
export function contarNuevos(copia, actual) {
  const contar = (nombre) => {
    const viejos = porId(copia[nombre]);
    return vivos(actual[nombre]).filter((d) => !viejos.has(d.id)).length;
  };
  return { clientes: contar('clientes'), autos: contar('autos'), ordenes: contar('ordenes') };
}

export const contarTodo = (copia) => (
  { clientes: vivos(copia.clientes).length, autos: vivos(copia.autos).length, ordenes: vivos(copia.ordenes).length });
