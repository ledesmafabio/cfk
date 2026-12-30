import { seguirDetalle } from '../datos/detalle.js';
import { anotarError } from '../datos/auditoria.js';
import { h } from '../ui/dom.js';
import { encabezado, vacio } from '../ui/piezas.js';

/**
 * Pantalla de un formulario que trabaja sobre una orden. Dibuja una sola vez, para no borrar lo que
 * se está escribiendo; `actual()` da siempre la última versión de la orden para usar al guardar.
 */
export function formularioDeOrden({ params: [ordenId], alSalir }, dibujar) {
  const volver = `orden/${ordenId}`;
  const zona = h('div', { class: 'pila' }, h('p', { class: 'tenue' }, 'Cargando…'));
  const actual = () => detalle;
  const redibujar = () => zona.replaceChildren(...dibujar({ actual, volver, redibujar, zona }).filter(Boolean));
  let detalle;
  alSalir(seguirDetalle(ordenId, (d) => {
    const primera = detalle === undefined;
    detalle = d;
    if (!primera) return;
    if (d) redibujar();
    else zona.replaceChildren(encabezado('Orden', 'tablero'), vacio('No se encontró esta orden.'));
  }, (e) => {
    anotarError('No se pudo cargar', e);
    zona.replaceChildren(encabezado('Orden', 'tablero'), vacio('No se pudo cargar la orden.'));
  }));
  return zona;
}
