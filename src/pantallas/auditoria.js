import { leerAuditoria } from '../datos/auditoria.js';
import { h } from '../ui/dom.js';
import { casilla, encabezado, vacio } from '../ui/piezas.js';

const CANTIDAD = 200;
const cuando = (marca) => marca.toDate().toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Solo la abre el administrador: a las demás cuentas las reglas les niegan la lectura. */
export function auditoria() {
  const zona = h('div', { class: 'pila' }, h('p', { class: 'tenue' }, 'Cargando…'));
  let registros = [];
  const soloErrores = casilla('Solo errores', { onchange: () => dibujar() });

  function dibujar() {
    const visibles = soloErrores.querySelector('input').checked ? registros.filter((r) => r.error) : registros;
    zona.replaceChildren(soloErrores, visibles.length
      ? h('div', { class: 'items' }, visibles.map(renglon))
      : vacio('No hay registros para mostrar.'));
  }

  leerAuditoria(CANTIDAD).then((r) => { registros = r; dibujar(); }, (error) => {
    zona.replaceChildren(vacio(error.code === 'permission-denied'
      ? 'Esta cuenta no puede ver la auditoría.'
      : 'No se pudo cargar la auditoría.'));
  });
  return [encabezado('Auditoría', 'taller'), h('p', { class: 'tenue' }, `Los últimos ${CANTIDAD} registros. No incluyen datos de clientes.`), zona];
}

const renglon = (r) => h('div', { class: 'item' },
  h('span', {}, [r.accion, r.orden && `orden N.º ${r.orden}`].filter(Boolean).join(', ')),
  h('span', { class: 'tenue' }, cuando(r.fecha)),
  h('span', { class: 'tenue' }, [r.cuenta, r.plataforma === 'apk' ? 'APK' : 'Web', `versión ${r.version}`].join(' · ')),
  r.error && h('span', { class: 'nota error' }, r.error));
