import { datos } from '../datos/taller.js';
import { borrarUltimoPago, guardarPago } from '../datos/detalle.js';
import { leerPesos, mostrarPesos, pesosEditables } from '../logica/dinero.js';
import { avisarPorEntregas, calcularTotales } from '../logica/totales.js';
import { h, ir, vigilar } from '../ui/dom.js';
import { botonConfirmar, campo, campoFecha, camposPlata, elegir, encabezado, leerFecha, marcarError, mostrarFecha } from '../ui/piezas.js';
import { formularioDeOrden } from './formulario-orden.js';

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

export function formularioPago(contexto) {
  return formularioDeOrden(contexto, ({ actual, volver }) => {
    const { orden, pagos } = actual();
    const saldoActual = () => calcularTotales(actual().items, actual().pagos).saldo;
    const saldo = saldoActual();
    const aviso = h('p', { class: 'nota', role: 'alert', hidden: true });
    const boton = h('button', { class: 'boton principal' }, 'Registrar');
    const monto = campo('monto', 'Monto', { ...camposPlata });
    let confirmado = false;

    function guardar(e) {
      e.preventDefault();
      const { elements } = formulario;
      const importe = leerPesos(elements.monto.value);
      if (!importe) return marcarError(formulario, 'monto', 'Escribí el importe, por ejemplo 12.500 o 12.500,50');
      const sobra = importe - saldoActual();
      if (sobra > 0 && !confirmado) {
        aviso.textContent = `El pago supera el saldo por ${mostrarPesos(sobra)}. Revisá el monto o registralo igual.`;
        aviso.hidden = false;
        confirmado = true;
        boton.textContent = 'Registrar igual';
        return undefined;
      }
      vigilar(guardarPago(actual(), {
        monto: importe,
        medio: elements.medio.value,
        fecha: leerFecha(elements.fecha.value),
        nota: elements.nota.value.trim(),
      }));
      return ir(volver);
    }

    const formulario = h('form', { novalidate: true, onsubmit: guardar },
      monto,
      saldo > 0 && h('button', { class: 'boton', type: 'button', onclick: () => {
        const control = formulario.elements.monto;
        control.value = pesosEditables(saldoActual());
        control.dispatchEvent(new Event('input', { bubbles: true }));
      } }, `Paga todo el saldo (${mostrarPesos(saldo)})`),
      elegir('medio', 'Medio', MEDIOS, 'efectivo'),
      h('details', {}, h('summary', {}, 'Fecha y nota'), campoFecha('Fecha'), campo('nota', 'Nota')),
      aviso,
      boton);
    monto.addEventListener('input', () => {
      confirmado = false;
      boton.textContent = 'Registrar';
      aviso.hidden = true;
    });
    return [
      encabezado('Registrar pago', volver),
      h('p', {}, `${orden.clienteNombre}. ${nombreSaldo(saldo)}: ${mostrarPesos(Math.abs(saldo))}`),
      avisarPorEntregas(pagos.length, datos.taller.entregasAviso)
        && h('p', { class: 'nota' }, `Ya hizo ${pagos.length} pagos por este trabajo. Podés registrar otro igual.`),
      formulario,
    ];
  });
}
