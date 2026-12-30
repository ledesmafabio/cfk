import { anotarError } from '../datos/auditoria.js';
import { abrirCopia, guardarCopia, listarCopias } from '../datos/copias.js';
import { leerTodo, restaurar } from '../datos/respaldo.js';
import { datos } from '../datos/taller.js';
import { leerCopia } from '../logica/respaldo.js';
import { contarNuevos, contarTodo } from '../logica/restaurar.js';
import { h } from '../ui/dom.js';
import { botonConfirmar, elegir, encabezado } from '../ui/piezas.js';

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const contar = ({ clientes, autos, ordenes }) => (
  `${plural(clientes, 'cliente', 'clientes')}, ${plural(autos, 'auto', 'autos')} y ${plural(ordenes, 'orden', 'órdenes')}`);
const cuando = (fecha) => fecha.toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' });
const TIPOS = { automatica: 'Automática', previa: 'Antes de restaurar' };

export function pantallaRestaurar() {
  const zona = h('div', { class: 'pila', 'aria-live': 'polite' });
  const archivo = h('input', { type: 'file', id: 'archivo-copia', onchange: () => archivo.files[0] && abrir(archivo.files[0].text().then(leerCopia)) });
  const guardadas = h('div', { class: 'pila' }, h('p', { class: 'tenue' }, 'Buscando copias guardadas…'));
  const mostrar = (...que) => zona.replaceChildren(...que.filter(Boolean));
  const fallo = (texto) => mostrar(h('p', { class: 'nota error', role: 'alert' }, texto));

  function listar() {
    listarCopias().then((copias) => guardadas.replaceChildren(copias.length
      ? h('div', { class: 'items' }, copias.map((c) => h('button', { class: 'item copia', type: 'button', onclick: () => abrir(abrirCopia(c)) },
        h('span', {}, cuando(new Date(c.creado))), h('span', { class: 'tenue' }, `${TIPOS[c.tipo]}. ${contar(c)}`))))
      : h('p', { class: 'tenue' }, 'Todavía no hay ninguna.')), (error) => {
      anotarError('No se pudieron listar las copias', error);
      guardadas.replaceChildren(h('p', { class: 'nota error' }, 'No se pudieron leer las copias de este dispositivo.'));
    });
  }

  async function abrir(leyendo) {
    mostrar(h('p', { class: 'tenue' }, 'Comparando con lo que hay ahora…'));
    zona.scrollIntoView({ block: 'center' });
    try {
      const copia = await leyendo;
      if (!copia) {
        fallo('Esta copia no es de la app, o está dañada.');
        return;
      }
      preguntar(copia, contarNuevos(copia, await leerTodo()));
    } catch (error) {
      anotarError('No se pudo leer el taller para restaurar', error);
      fallo('No se pudo comparar con lo que hay ahora. Revisá la conexión y elegí la copia de nuevo.');
    }
  }

  function preguntar(copia, nuevos) {
    // Mezclar dos talleres repetiría números de orden: una copia ajena solo puede reemplazar todo.
    const ajena = copia.taller.duenioUid !== datos.taller.duenioUid;
    const modos = { ...(!ajena && { aditiva: 'Aditiva' }), limpia: 'Limpia' };
    const eleccion = elegir('modo', '¿Cómo la restauro?', modos, ajena ? 'limpia' : 'aditiva');
    const modo = () => eleccion.querySelector('input:checked').value;
    const explicacion = h('p', { class: 'nota' });
    const explicar = () => {
      explicacion.textContent = modo() === 'limpia'
        ? `El taller vuelve a quedar como en la copia. Lo que se cargó después se elimina: ${contar(nuevos)}. Antes se guarda una copia de lo que hay ahora, por si te arrepentís.`
        : `Lo que está en la copia vuelve a sus valores de ese día. Se conserva lo que se cargó después: ${contar(nuevos)}. Las órdenes que cambiaron de estado o de presupuesto después de la copia quedan como están.`;
    };
    eleccion.addEventListener('change', explicar);
    explicar();
    mostrar(
      h('section', { class: 'panel' },
        h('h2', {}, `Copia del ${cuando(new Date(copia.creado))}`),
        h('p', {}, `Tiene ${contar(contarTodo(copia))}.`),
        ajena && h('p', { class: 'nota' }, 'Esta copia es de otra cuenta. Solo se puede usar para reemplazar todo lo de este taller.')),
      eleccion,
      explicacion,
      botonConfirmar('Restaurar', () => hacer(copia, modo()), { principal: true }),
    );
  }

  async function hacer(copia, modo) {
    if (!navigator.onLine) {
      fallo('Para restaurar hace falta conexión.');
      return;
    }
    const avance = h('p', {}, 'Preparando…');
    mostrar(h('section', { class: 'panel' }, h('h2', {}, 'Restaurando'), avance, h('p', { class: 'tenue' }, 'No cierres la app ni cargues nada hasta que termine.')));
    archivo.disabled = true;
    try {
      const actual = await leerTodo();
      await guardarCopia(actual, 'previa');
      await restaurar(copia, actual, modo, (hechos, total) => { avance.textContent = `Van ${hechos} de ${total} cambios.`; });
      mostrar(h('p', { class: 'nota ok' }, 'Listo, la copia quedó restaurada.'), h('a', { class: 'boton principal', href: '#/tablero' }, 'Ir al taller'));
    } catch (error) {
      anotarError('No se pudo terminar la restauración', error);
      fallo('La restauración no se completó. No se perdió nada de la copia: revisá la conexión, elegí la misma copia y restaurá de nuevo.');
    } finally {
      archivo.disabled = false;
      archivo.value = '';
      listar();
    }
  }

  listar();
  return [
    encabezado('Restaurar una copia', 'taller'),
    h('section', {}, h('h2', {}, 'Copias guardadas en este dispositivo'), guardadas),
    h('div', { class: 'campo' }, h('label', { for: 'archivo-copia' }, 'O elegí un archivo'), archivo,
      h('p', { class: 'ayuda' }, 'Es el que bajaste desde Ajustes. Se llama cfk-copia, con la fecha.')),
    zona,
  ];
}
