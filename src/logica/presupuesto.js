import { calcularTotales } from './totales.js';

export const ultimoPresupuesto = (presupuestos) =>
  presupuestos.reduce((ultimo, p) => (p.version > (ultimo?.version ?? 0) ? p : ultimo), null);

export const hayAceptado = (presupuestos) => presupuestos.some((p) => p.estado === 'aceptado');

/** Ítems que el cliente todavía no aceptó en ningún presupuesto. */
export function itemsPendientes(items, presupuestos) {
  const aceptados = new Set(presupuestos.filter((p) => p.estado === 'aceptado').map((p) => p.id));
  return items.filter((i) => !aceptados.has(i.presupuestoId));
}

/**
 * Si el cliente rechaza, ¿queda trabajo ya acordado para seguir? Pasa con un presupuesto adicional
 * y con un service, que arranca sin presupuesto. Si no, el auto se devuelve sin reparar.
 */
export function hayTrabajoAcordado(orden, presupuestos) {
  return hayAceptado(presupuestos) || orden.tipo === 'service';
}

/** Copia de los ítems que queda fija en el presupuesto aunque después se editen. */
export function congelar(items) {
  return items.map(({ id, tipo, descripcion, cantidad, precio, compradoPor, costoEnvio }) => (
    { id, tipo, descripcion, cantidad, precio, compradoPor, costoEnvio: costoEnvio ?? 0 }));
}

/** ¿Lo que se le mandó al cliente es igual a estos ítems? */
export function coincide(detalle, items) {
  const clave = (lista) => JSON.stringify(congelar(lista).sort((a, b) => (a.id < b.id ? -1 : 1)).map(Object.values));
  return clave(detalle) === clave(items);
}

export const totalDe = (items) => calcularTotales(items, []).total;
