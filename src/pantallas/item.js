import { borrarItem, guardarItem, seguirDetalle } from '../datos/detalle.js';
import { leerCantidad, leerPesos, mostrarPesos, pesosEditables } from '../logica/dinero.js';
import { ESTADOS_FINALES } from '../logica/estados.js';
import { importeItem } from '../logica/totales.js';
import { avisar, h, ir, vigilar } from '../ui/dom.js';
import { botonConfirmar, campo, elegir, encabezado, marcarError, vacio } from '../ui/piezas.js';

const TIPOS = { manoObra: 'Mano de obra', repuesto: 'Repuesto', insumo: 'Insumo', tercero: 'Tercero', revision: 'Revisión' };
const ESTADOS_REPUESTO = { '': 'Sin pedir', pedido: 'Pedido', recibido: 'Recibido', colocado: 'Colocado' };
/** Qué campos lleva cada tipo, además de descripción y precio. */
const CAMPOS = {
  repuesto: ['cantidad', 'compradoPor', 'estadoRepuesto'],
  insumo: ['cantidad', 'compradoPor'],
  tercero: ['costoEnvio'],
};
const lleva = (tipo, nombre) => CAMPOS[tipo]?.includes(nombre) ?? false;

export function listaItems({ orden, items }) {
  const editable = !ESTADOS_FINALES.includes(orden.estado);
  const { manoObra, repuestos, total, pagado, saldo } = orden.totales;
  const filas = [
    manoObra > 0 && repuestos > 0 && ['Mano de obra', manoObra],
    manoObra > 0 && repuestos > 0 && ['Repuestos y terceros', repuestos],
    ['Total', total, 'total'],
    pagado > 0 && ['Pagado', pagado],
    pagado > 0 && ['Saldo', saldo],
  ].filter(Boolean);
  return h('section', {},
    h('h2', {}, 'Trabajos y repuestos'),
    items.length > 0 && h('div', { class: 'items' }, items.map((i) => renglon(orden, i, editable))),
    items.length > 0 && h('dl', { class: 'datos' }, filas.map(([k, v, clase]) => (
      h('div', { class: clase }, h('dt', {}, k), h('dd', {}, mostrarPesos(v)))))),
    editable ? h('a', { class: 'boton', href: `#/item/${orden.id}` }, 'Agregar ítem') : !items.length && h('p', { class: 'tenue' }, 'Sin ítems.'));
}

function renglon(orden, item, editable) {
  const deCliente = item.compradoPor === 'cliente';
  const notas = [
    TIPOS[item.tipo],
    item.cantidad !== 1 && !deCliente && `${String(item.cantidad).replace('.', ',')} x ${mostrarPesos(item.precio)}`,
    item.cantidad !== 1 && deCliente && `Cantidad: ${String(item.cantidad).replace('.', ',')}`,
    item.costoEnvio > 0 && `Envío ${mostrarPesos(item.costoEnvio)}`,
    item.estadoRepuesto && ESTADOS_REPUESTO[item.estadoRepuesto],
  ].filter(Boolean).join(' · ');
  return h(editable ? 'a' : 'div', { class: 'item', href: editable && `#/item/${orden.id}/${item.id}` },
    h('span', {}, item.descripcion),
    h('span', { class: 'importe' }, deCliente ? 'Lo compra el cliente' : mostrarPesos(importeItem(item))),
    h('span', { class: 'tenue' }, notas));
}

export function formularioItem({ params: [ordenId, itemId], alSalir }) {
  const zona = h('div', { class: 'pila' }, h('p', { class: 'tenue' }, 'Cargando…'));
  let detalle; // siempre la última versión, para recalcular bien los totales al guardar
  alSalir(seguirDetalle(ordenId, (d) => {
    const primera = detalle === undefined;
    detalle = d;
    if (primera) zona.replaceChildren(...dibujar().filter(Boolean));
  }, (e) => { console.error(e); zona.replaceChildren(vacio('No se pudo cargar la orden.')); }));

  const volver = `orden/${ordenId}`;

  function dibujar() {
    const item = itemId ? detalle?.items.find((i) => i.id === itemId) : { tipo: 'manoObra', compradoPor: 'mecanico' };
    if (!detalle || !item || ESTADOS_FINALES.includes(detalle.orden.estado)) {
      return [encabezado('Ítem', volver), vacio('Este ítem no se puede editar.')];
    }
    const extras = {
      cantidad: campo('cantidad', 'Cantidad', { value: String(item.cantidad ?? 1).replace('.', ','), inputmode: 'decimal' }),
      compradoPor: elegir('compradoPor', '¿Quién lo compra?', { mecanico: 'Yo', cliente: 'El cliente' }, item.compradoPor),
      costoEnvio: campo('costoEnvio', 'Costo de envío', { value: item.costoEnvio ? pesosEditables(item.costoEnvio) : '', inputmode: 'decimal', ayuda: 'Solo si es de otra localidad.' }),
      estadoRepuesto: elegir('estadoRepuesto', 'Estado', ESTADOS_REPUESTO, item.estadoRepuesto ?? ''),
    };
    const precio = campo('precio', 'Precio', { value: pesosEditables(item.precio), inputmode: 'decimal' });
    const etiquetaPrecio = precio.querySelector('label');
    const formulario = h('form', { novalidate: true, onsubmit: guardar },
      elegir('tipo', 'Tipo', TIPOS, item.tipo),
      campo('descripcion', 'Descripción', { value: item.descripcion, autocapitalize: 'sentences' }),
      extras.compradoPor, extras.cantidad, precio, extras.costoEnvio, extras.estadoRepuesto,
      h('button', { class: 'boton principal', value: 'volver' }, 'Guardar'),
      !itemId && h('button', { class: 'boton', value: 'otro' }, 'Guardar y agregar otro'));

    const acomodar = () => {
      const tipo = formulario.elements.tipo.value;
      for (const [nombre, el] of Object.entries(extras)) el.hidden = !lleva(tipo, nombre);
      precio.hidden = esDelCliente(formulario);
      etiquetaPrecio.textContent = lleva(tipo, 'cantidad') ? 'Precio por unidad' : 'Precio';
      const { descripcion } = formulario.elements;
      if (tipo === 'revision' && !descripcion.value) descripcion.value = TIPOS.revision;
    };
    formulario.addEventListener('change', acomodar);
    acomodar();

    return [
      encabezado(itemId ? 'Editar ítem' : 'Agregar ítem', volver),
      formulario,
      itemId && botonConfirmar('Borrar ítem', () => { vigilar(borrarItem(detalle, itemId)); ir(volver); }),
    ];
  }

  function guardar(e) {
    e.preventDefault();
    const f = e.target;
    const valor = (n) => f.elements[n].value.trim();
    const tipo = valor('tipo');
    if (!valor('descripcion')) return marcarError(f, 'descripcion', 'Falta la descripción');
    const cantidad = lleva(tipo, 'cantidad') ? leerCantidad(valor('cantidad')) : 1;
    if (cantidad === null) return marcarError(f, 'cantidad', 'Escribí una cantidad, por ejemplo 2 o 1,5');
    const deCliente = esDelCliente(f);
    const precio = deCliente ? 0 : leerPesos(valor('precio'));
    if (precio === null) return marcarError(f, 'precio', 'Escribí el importe, por ejemplo 12.500 o 12.500,50');
    const costoEnvio = lleva(tipo, 'costoEnvio') && valor('costoEnvio') ? leerPesos(valor('costoEnvio')) : 0;
    if (costoEnvio === null) return marcarError(f, 'costoEnvio', 'Escribí el importe, por ejemplo 3.000');

    const anterior = detalle.items.find((i) => i.id === itemId);
    vigilar(guardarItem(detalle, {
      id: itemId,
      tipo,
      descripcion: valor('descripcion'),
      cantidad,
      precio,
      compradoPor: deCliente ? 'cliente' : 'mecanico',
      costoEnvio,
      estadoRepuesto: (lleva(tipo, 'estadoRepuesto') && valor('estadoRepuesto')) || null,
      ticketId: anterior?.ticketId ?? null,
      presupuestoId: anterior?.presupuestoId ?? null,
    }));
    if (e.submitter?.value === 'otro') {
      avisar(`Agregado: ${valor('descripcion')}`);
      zona.replaceChildren(...dibujar().filter(Boolean));
      zona.querySelector(`input[name=tipo][value=${tipo}]`).click();
      zona.querySelector('input[name=descripcion]').focus();
      return undefined;
    }
    return ir(volver);
  }

  return zona;
}

const esDelCliente = (f) => lleva(f.elements.tipo.value, 'compradoPor') && f.elements.compradoPor.value === 'cliente';
