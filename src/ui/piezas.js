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
    control = h(largo ? 'textarea' : 'input', { autocomplete: 'off', ...comunes, value });
  }
  return h('div', { class: 'campo' }, h('label', { for: id }, texto), control, ayuda && h('p', { class: 'ayuda', id: ayudaId }, ayuda));
}

/** Opciones a la vista, para elegir con un solo toque. */
export function elegir(nombre, texto, opciones, elegido) {
  return h('fieldset', { class: 'elegir' }, h('legend', {}, texto),
    h('div', { class: 'opciones' }, Object.entries(opciones).map(([valor, t]) =>
      h('label', {}, h('input', { type: 'radio', name: nombre, value: valor, checked: valor === elegido }), h('span', {}, t)))));
}

/** Botón para algo sin vuelta atrás: el primer toque pide confirmación. */
export function botonConfirmar(texto, accion, { principal = false } = {}) {
  let confirmado = false;
  const boton = h('button', { class: `boton${principal ? ' principal' : ''}`, type: 'button', onclick: () => {
    if (confirmado) {
      accion();
      return;
    }
    confirmado = true;
    boton.textContent = `Tocá de nuevo para confirmar: ${texto.toLowerCase()}`;
  } }, texto);
  return boton;
}

export const camposNumero = { inputmode: 'numeric', pattern: '[0-9.]*', title: 'Solo números' };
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
