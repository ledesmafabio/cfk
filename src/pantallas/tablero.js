import { datos } from '../datos/taller.js';
import { nombreAuto } from '../datos/autos.js';
import { ESTADOS, ESTADOS_ACTIVOS } from '../logica/estados.js';
import { h } from '../ui/dom.js';
import { chapa, encabezado, mostrarFecha, vacio } from '../ui/piezas.js';

export function tablero({ vivo }) {
  return vivo(() => {
    const ordenes = datos.ordenesActivas;
    // Lo que está más cerca de entregarse va primero.
    const grupos = ESTADOS_ACTIVOS.toReversed()
      .map((estado) => [estado, ordenes.filter((o) => o.estado === estado)])
      .filter(([, lista]) => lista.length);
    return [
      encabezado('En el taller'),
      h('a', { class: 'boton principal', href: '#/buscar' }, 'Ingresar un auto'),
      grupos.length
        ? h('div', { class: 'grupos' }, grupos.map(([estado, lista]) => h('section', { class: 'grupo', 'data-estado': estado },
          h('h2', {}, ESTADOS[estado], h('span', { class: 'cuenta' }, String(lista.length))),
          lista.map(tarjeta))))
        : vacio('No hay autos en el taller.'),
    ];
  });
}

function tarjeta(orden) {
  const { entregaEstimada } = orden.fechas;
  return h('a', { class: 'tarjeta', href: `#/orden/${orden.id}` },
    h('div', { class: 'fila' }, chapa(orden.patente), h('span', { class: 'tenue' }, `N.º ${orden.numero}`)),
    h('strong', {}, nombreAuto(datos.autos.get(orden.autoId))),
    h('span', {}, orden.clienteNombre),
    orden.descripcionCliente && h('span', { class: 'tenue recorte' }, orden.descripcionCliente),
    entregaEstimada && h('span', { class: 'tenue' }, `Entrega estimada: ${mostrarFecha(entregaEstimada)}`));
}
