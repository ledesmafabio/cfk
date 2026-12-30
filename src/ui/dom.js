import { anotarError } from '../datos/auditoria.js';

/**
 * Crea un elemento: h('button', { class: 'boton', onclick: guardar }, 'Guardar').
 * Los textos se agregan siempre como texto, nunca como HTML, así lo que se carga no puede inyectar código.
 */
export function h(etiqueta, props = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(props)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (clave.startsWith('on')) el.addEventListener(clave.slice(2), valor);
    else if (clave === 'value') el.value = valor;
    else el.setAttribute(clave, valor === true ? '' : valor);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== undefined && x !== null && x !== false));
  return el;
}

let temporizador;
export function avisar(texto, tipo = 'info') {
  const el = document.querySelector('#aviso');
  el.textContent = texto;
  el.dataset.tipo = tipo;
  el.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { el.hidden = true; }, tipo === 'error' ? 7000 : 3500);
}

/** Muestra el error de un guardado que se dejó corriendo de fondo. */
export function vigilar(promesa) {
  promesa.catch((error) => {
    anotarError('No se pudo guardar', error);
    avisar(`No se pudo guardar (${error.code ?? error.message}).`, 'error');
  });
}

export const ir = (ruta) => { location.hash = `#/${ruta}`; };
