import { borrarTicket, guardarTicket } from '../datos/detalle.js';
import { leerPesos, mostrarPesos, pesosEditables } from '../logica/dinero.js';
import { ESTADOS_FINALES } from '../logica/estados.js';
import { importeItem } from '../logica/totales.js';
import { h, ir, vigilar } from '../ui/dom.js';
import { botonConfirmar, campo, campoFecha, camposPlata, casilla, elegir, encabezado, leerFecha, marcarError, mostrarFecha, vacio } from '../ui/piezas.js';
import { formularioDeOrden } from './formulario-orden.js';

const seCompra = (item) => ['repuesto', 'insumo', 'tercero'].includes(item.tipo);

export function panelTickets({ orden, items, tickets }) {
  const editable = !ESTADOS_FINALES.includes(orden.estado);
  if (!tickets.length && !(editable && items.some(seCompra))) return null;
  return h('section', {}, h('h2', {}, 'Tickets de compra'),
    tickets.length > 0 && h('div', { class: 'items' }, tickets.map((t) => {
      const cubre = items.filter((i) => i.ticketId === t.id).map((i) => i.descripcion).join(', ');
      return h(editable ? 'a' : 'div', { class: 'item', href: editable && `#/ticket/${orden.id}/${t.id}` },
        h('span', {}, t.comercio),
        h('span', { class: 'importe' }, mostrarPesos(t.importe)),
        h('span', { class: 'tenue' }, [mostrarFecha(t.fecha), t.numero && `N.º ${t.numero}`, t.compradoPor === 'cliente' && 'Lo pagó el cliente'].filter(Boolean).join(' · ')),
        cubre && h('span', { class: 'tenue' }, cubre));
    })),
    editable && h('a', { class: 'boton', href: `#/ticket/${orden.id}` }, 'Agregar ticket'));
}

export function formularioTicket(contexto) {
  const [, ticketId] = contexto.params;
  return formularioDeOrden(contexto, ({ actual, volver }) => {
    const { orden, items, tickets } = actual();
    const ticket = ticketId ? tickets.find((t) => t.id === ticketId) : { compradoPor: 'mecanico' };
    if (!ticket || ESTADOS_FINALES.includes(orden.estado)) return [encabezado('Ticket', volver), vacio('Este ticket no se puede editar.')];

    const comprables = items.filter(seCompra);
    const elegidos = () => comprables.filter((i) => formulario.querySelector(`input[value="${i.id}"]`).checked);
    const diferencia = h('p', { class: 'nota', role: 'status', hidden: true });

    // Los repuestos se cobran al costo: si no coincide, suele faltar un ítem o haber un precio mal cargado.
    const comparar = () => {
      const importe = leerPesos(formulario.elements.importe.value);
      const suma = elegidos().reduce((total, i) => total + importeItem(i), 0);
      const distinto = formulario.elements.compradoPor.value === 'mecanico' && importe !== null && elegidos().length > 0 && importe !== suma;
      diferencia.hidden = !distinto;
      diferencia.textContent = distinto ? `Los ítems marcados suman ${mostrarPesos(suma)} y el ticket es de ${mostrarPesos(importe)}.` : '';
    };

    function guardar(e) {
      e.preventDefault();
      const valor = (n) => formulario.elements[n].value.trim();
      if (!valor('comercio')) return marcarError(formulario, 'comercio', 'Falta el comercio');
      const importe = leerPesos(valor('importe'));
      if (importe === null) return marcarError(formulario, 'importe', 'Escribí el importe, por ejemplo 12.500 o 12.500,50');
      vigilar(guardarTicket(actual(), {
        id: ticketId,
        proveedorId: ticket.proveedorId ?? null,
        comercio: valor('comercio'),
        numero: valor('numero'),
        fecha: leerFecha(valor('fecha')),
        importe,
        compradoPor: valor('compradoPor'),
      }, elegidos().map((i) => i.id)));
      return ir(volver);
    }

    const formulario = h('form', { novalidate: true, onsubmit: guardar, oninput: comparar },
      campo('comercio', 'Comercio', { value: ticket.comercio, autocapitalize: 'words' }),
      campo('importe', 'Importe', { value: pesosEditables(ticket.importe), ...camposPlata }),
      comprables.length > 0 && h('fieldset', { class: 'marcas' }, h('legend', {}, '¿Qué incluye?'),
        comprables.map((i) => casilla(i.descripcion, { value: i.id, checked: Boolean(ticketId) && i.ticketId === ticketId }))),
      diferencia,
      elegir('compradoPor', '¿Quién lo pagó?', { mecanico: 'Yo', cliente: 'El cliente' }, ticket.compradoPor),
      h('div', { class: 'dos' }, campo('numero', 'Número', { value: ticket.numero }), campoFecha('Fecha', ticket.fecha?.toDate())),
      h('button', { class: 'boton principal' }, 'Guardar'));
    comparar();

    return [
      encabezado(ticketId ? 'Editar ticket' : 'Agregar ticket', volver),
      formulario,
      ticketId && botonConfirmar('Borrar ticket', () => { vigilar(borrarTicket(actual(), ticketId)); ir(volver); }),
    ];
  });
}
