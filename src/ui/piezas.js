import { formatoPatente, mostrarPatente } from '../logica/patente.js';
import { ESTADOS } from '../logica/estados.js';
import { h } from './dom.js';

export function chapa(patente, grande = false) {
  return h('span', { class: `chapa chapa-${formatoPatente(patente)}${grande ? ' chapa-grande' : ''}` }, mostrarPatente(patente));
}

export const etiquetaEstado = (estado) => h('span', { class: 'estado', 'data-estado': estado }, ESTADOS[estado]);

export function encabezado(titulo, volverA) {
  return h('header', { class: 'encabezado' },
    volverA && h('a', { class: 'volver', href: `#/${volverA}`, 'aria-label': 'Volver' }, '‹'),
    h('h1', {}, titulo));
}

let contador = 0;
/** Campo de formulario. `opciones` ({ valor: texto }) lo vuelve una lista. */
export function campo(nombre, texto, { opciones, ayuda, largo, value = '', ...props } = {}) {
  const id = `campo-${++contador}`;
  const ayudaId = ayuda && `${id}-ayuda`;
  const comunes = { id, name: nombre, 'aria-describedby': ayudaId, ...props };
  let control;
  if (opciones) {
    control = h('select', comunes, Object.entries(opciones).map(([v, t]) => h('option', { value: v }, t)));
    control.value = value;
  } else {
    control = h(largo ? 'textarea' : 'input', { autocomplete: 'off', maxlength: largo ? 2000 : 200, ...comunes, value });
  }
  return h('div', { class: 'campo' }, h('label', { for: id }, texto), control, ayuda && h('p', { class: 'ayuda', id: ayudaId }, ayuda));
}

/** Fecha del dispositivo como AAAA-MM-DD (toISOString daría la de Londres). */
function fechaLocal(fecha) {
  const dos = (n) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

/** Fecha que no puede ser futura. Sin valor, propone hoy. */
export const campoFecha = (texto, valor = new Date()) => (
  campo('fecha', texto, { type: 'date', value: fechaLocal(valor), max: fechaLocal(new Date()) }));

/** Lee un campoFecha. Hoy conserva la hora; otro día queda al mediodía. */
export function leerFecha(texto) {
  const ahora = new Date();
  return !texto || texto === fechaLocal(ahora) ? ahora : new Date(`${texto}T12:00:00`);
}

export const casilla = (texto, props) => (
  h('label', { class: 'marcar' }, h('input', { type: 'checkbox', ...props }), h('span', {}, texto)));

/** Opciones a la vista, para elegir con un solo toque. */
export function elegir(nombre, texto, opciones, elegido) {
  return h('fieldset', { class: 'elegir' }, h('legend', {}, texto),
    h('div', { class: 'opciones' }, Object.entries(opciones).map(([valor, t]) =>
      h('label', {}, h('input', { type: 'radio', name: nombre, value: valor, checked: valor === elegido }), h('span', {}, t)))));
}

const SEGUNDOS_PARA_CONFIRMAR = 6;
let porConfirmar = null; // { clave, vence } del botón que ya recibió el primer toque

/**
 * Botón para algo sin vuelta atrás: el primer toque pide confirmación, que vence sola.
 * El primer toque se recuerda fuera del botón porque la pantalla puede volver a dibujarse entre los dos.
 */
export function botonConfirmar(texto, accion, { principal = false } = {}) {
  const clave = `${location.hash} ${texto}`;
  const pendiente = () => porConfirmar?.clave === clave && Date.now() < porConfirmar.vence;
  const boton = h('button', { class: `boton${principal ? ' principal' : ''}`, type: 'button', onclick: () => {
    if (pendiente()) {
      porConfirmar = null;
      accion();
      return;
    }
    porConfirmar = { clave, vence: Date.now() + SEGUNDOS_PARA_CONFIRMAR * 1000 };
    mostrar();
  } });
  const mostrar = () => {
    boton.textContent = pendiente() ? `Tocá de nuevo para confirmar: ${texto.toLowerCase()}` : texto;
    if (pendiente()) setTimeout(mostrar, porConfirmar.vence - Date.now() + 10);
  };
  mostrar();
  return boton;
}

/** Importes: hasta 9.999.999.999 o 9999999999,99. */
export const camposPlata = { inputmode: 'decimal', maxlength: 13 };
export const camposNumero = { inputmode: 'numeric', maxlength: 9, pattern: '[0-9.]*', title: 'Solo números' };
/** "85.000" → 85000; vacío → null. */
export const leerEntero = (texto) => {
  const limpio = String(texto ?? '').replace(/\D/g, '');
  return limpio ? Number(limpio) : null;
};

/** Marca un campo con error y lo enfoca. */
export function marcarError(formulario, nombre, mensaje) {
  const control = formulario.elements[nombre];
  control.setCustomValidity(mensaje);
  control.addEventListener('input', () => control.setCustomValidity(''), { once: true });
  control.reportValidity();
}

export const mostrarFecha = (marca) => marca?.toDate().toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) ?? '';
export const mostrarKm = (km) => `${km.toLocaleString('es-AR')} km`;
export const vacio = (texto, ...acciones) => h('div', { class: 'vacio' }, h('p', {}, texto), acciones);
