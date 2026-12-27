import { datos } from '../datos/taller.js';
import { borrarUltimoPago, guardarPago, seguirDetalle } from '../datos/detalle.js';
import { leerPesos, mostrarPesos, pesosEditables } from '../logica/dinero.js';
import { avisarPorEntregas, calcularTotales } from '../logica/totales.js';
import { h, ir, vigilar } from '../ui/dom.js';
import { botonConfirmar, campo, elegir, encabezado, marcarError, mostrarFecha, vacio } from '../ui/piezas.js';

const MEDIOS = { efectivo: 'Efectivo', transferencia: 'Transferencia' };
const nombreSaldo = (saldo) => (saldo < 0 ? 'A favor del cliente' : 'Saldo');

export function panelPagos(detalle) {
  const { orden, pagos } = detalle;
  if (['consulta', 'revisionInicial'].includes(orden.estado) && !pagos.length) return null;
  const { pagado, saldo } = orden.totales;
  return h('section', {},
    h('h2', {}, 'Pagos'),
    pagos.length > 0 && h('div', { class: 'items' }, pagos.map((p) => h('div', { class: 'item' },
      h('span', {}, `${p.numeroEntrega}. ${MEDIOS[p.medio]}`),
      h('span', { class: 'importe' }, mostrarPesos(p.monto)),
      h('span', { class: 'tenue' }, [mostrarFecha(p.fecha), p.nota].filter(Boolean).join(' · '))))),
    pagos.length > 0 && h('dl', { class: 'datos' },
      h('div', {}, h('dt', {}, 'Pagado'), h('dd', {}, mostrarPesos(pagado))),
      h('div', { class: 'total' }, h('dt', {}, nombreSaldo(saldo)), h('dd', {}, mostrarPesos(Math.abs(saldo))))),
    h('a', { class: 'boton', href: `#/pago/${orden.id}` }, 'Registrar pago'),
    pagos.length > 0 && botonConfirmar('Borrar el último pago', () => vigilar(borrarUltimoPago(detalle))));
}

export function formularioPago({ params: [ordenId], alSalir }) {
  const zona = h('div', { class: 'pila' }, h('p', { class: 'tenue' }, 'Cargando…'));
  const volver = `orden/${ordenId}`;
  let detalle; // siempre la última versión, para numerar bien y calcular el saldo al guardar
  alSalir(seguirDetalle(ordenId, (d) => {
    const primera = detalle === undefined;
    detalle = d;
    if (primera) zona.replaceChildren(...dibujar().filter(Boolean));
  }, (e) => { console.error(e); zona.replaceChildren(vacio('No se pudo cargar la orden.')); }));

  const saldoActual = () => calcularTotales(detalle.items, detalle.pagos).saldo;

  function dibujar() {
    if (!detalle) return [encabezado('Registrar pago', volver), vacio('No se encontró esta orden.')];
    const saldo = saldoActual();
    const aviso = h('p', { class: 'nota', role: 'alert', hidden: true });
    const boton = h('button', { class: 'boton principal' }, 'Registrar');
    const monto = campo('monto', 'Monto', { inputmode: 'decimal' });
    const formulario = h('form', { novalidate: true, onsubmit: (e) => guardar(e, aviso, boton) },
      monto,
      saldo > 0 && h('button', { class: 'boton', type: 'button', onclick: () => {
        const { elements } = formulario;
        elements.monto.value = pesosEditables(saldoActual());
        elements.monto.dispatchEvent(new Event('input', { bubbles: true }));
      } }, `Paga todo el saldo (${mostrarPesos(saldo)})`),
      elegir('medio', 'Medio', MEDIOS, 'efectivo'),
      h('details', {}, h('summary', {}, 'Fecha y nota'),
        campo('fecha', 'Fecha', { type: 'date', value: fechaLocal(new Date()), max: fechaLocal(new Date()) }),
        campo('nota', 'Nota')),
      aviso,
      boton);
    monto.addEventListener('input', () => {
      delete boton.dataset.confirmado;
      boton.textContent = 'Registrar';
      aviso.hidden = true;
    });
    return [
      encabezado('Registrar pago', volver),
      h('p', {}, `${detalle.orden.clienteNombre}. ${nombreSaldo(saldo)}: ${mostrarPesos(Math.abs(saldo))}`),
      avisarPorEntregas(detalle.pagos.length, datos.taller.entregasAviso)
        && h('p', { class: 'nota' }, `Ya hizo ${detalle.pagos.length} pagos por este trabajo. Podés registrar otro igual.`),
      formulario,
    ];
  }

  function guardar(e, aviso, boton) {
    e.preventDefault();
    const f = e.target;
    const monto = leerPesos(f.elements.monto.value);
    if (!monto) return marcarError(f, 'monto', 'Escribí el importe, por ejemplo 12.500 o 12.500,50');
    const sobra = monto - saldoActual();
    if (sobra > 0 && !boton.dataset.confirmado) {
      aviso.textContent = `El pago supera el saldo por ${mostrarPesos(sobra)}. Revisá el monto o registralo igual.`;
      aviso.hidden = false;
      boton.dataset.confirmado = 'si';
      boton.textContent = 'Registrar igual';
      return undefined;
    }
    const dia = f.elements.fecha.value;
    const ahora = new Date();
    vigilar(guardarPago(detalle, {
      monto,
      medio: f.elements.medio.value,
      fecha: !dia || dia === fechaLocal(ahora) ? ahora : new Date(`${dia}T12:00:00`),
      nota: f.elements.nota.value.trim(),
    }));
    return ir(volver);
  }

  return zona;
}

/** Fecha del dispositivo como AAAA-MM-DD (toISOString daría la de Londres). */
function fechaLocal(fecha) {
  const dos = (n) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}
