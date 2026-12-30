import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import './estilos.css';
import { hayConfiguracion } from './firebase.js';
import { abrirTaller, alCambiarDatos, cerrarTaller } from './datos/taller.js';
import { anotar, anotarError } from './datos/auditoria.js';
import { vigilarCopias } from './datos/copias.js';
import { alCambiarSesion, soltarPestania } from './sesion.js';
import { h, ir } from './ui/dom.js';
import { vacio } from './ui/piezas.js';
import { faltaConfigurar, login, sinPermiso } from './pantallas/login.js';
import { tablero } from './pantallas/tablero.js';
import { buscar } from './pantallas/buscar.js';
import { fichaAuto } from './pantallas/auto.js';
import { formularioAuto, formularioCliente, formularioTaller } from './pantallas/formularios.js';
import { fichaOrden, ordenEditar, ordenNueva } from './pantallas/orden.js';
import { formularioItem } from './pantallas/item.js';
import { formularioPago } from './pantallas/pago.js';
import { formularioService } from './pantallas/service.js';
import { formularioTicket } from './pantallas/ticket.js';
import { deudas } from './pantallas/deudas.js';
import { pantallaRestaurar } from './pantallas/restaurar.js';
import { auditoria } from './pantallas/auditoria.js';

const RUTAS = {
  tablero,
  buscar,
  auto: fichaAuto,
  'auto-nuevo': formularioAuto,
  'auto-editar': formularioAuto,
  'cliente-editar': formularioCliente,
  'orden-nueva': ordenNueva,
  'orden-editar': ordenEditar,
  orden: fichaOrden,
  item: formularioItem,
  pago: formularioPago,
  service: formularioService,
  ticket: formularioTicket,
  deudas,
  taller: formularioTaller,
  restaurar: pantallaRestaurar,
  auditoria,
};
const MENU = { tablero: 'Taller', buscar: 'Buscar', deudas: 'Deudas', taller: 'Ajustes' };

const app = document.querySelector('#app');
let limpiar = [];
let abierto = false;

function mostrar(...contenido) {
  limpiar.forEach((l) => l());
  limpiar = [];
  app.replaceChildren(...contenido);
}

/** Si llegan datos mientras se está escribiendo, el campo nuevo sigue enfocado y con el cursor en su lugar. */
function conservandoFoco(zona, redibujar) {
  const campo = document.activeElement;
  const { name, selectionStart, selectionEnd } = campo;
  const escribiendo = name && zona.contains(campo) && campo.matches('input:not([type=radio], [type=checkbox]), textarea');
  redibujar();
  const nuevo = escribiendo && zona.querySelector(`[name="${name}"]`);
  if (!nuevo) return;
  nuevo.focus({ preventScroll: true });
  nuevo.setSelectionRange?.(selectionStart, selectionEnd);
}

function dibujarPantalla() {
  if (!abierto) return;
  const [ruta, ...params] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (!RUTAS[ruta]) {
    location.replace('#/tablero');
    return;
  }
  mostrar();
  document.querySelector('#aviso').hidden = true;
  const alSalir = (fn) => limpiar.push(fn);
  /** Zona que se vuelve a dibujar cuando cambian los datos. */
  const vivo = (dibujar) => {
    const zona = h('div', { class: 'pila' });
    const refrescar = () => conservandoFoco(zona, () => {
      zona.replaceChildren(...[dibujar(refrescar)].flat(Infinity).filter(Boolean));
    });
    refrescar();
    alSalir(alCambiarDatos(refrescar));
    return zona;
  };
  const contenido = RUTAS[ruta]({ ruta, params, vivo, alSalir });
  app.replaceChildren(
    h('main', { class: 'pantalla pila' }, contenido),
    h('nav', { class: 'menu', 'aria-label': 'Principal' }, Object.entries(MENU).map(([destino, texto]) =>
      h('a', { href: `#/${destino}`, 'aria-current': destino === ruta ? 'page' : null }, texto))),
  );
  scrollTo(0, 0);
}

async function alEntrar(usuario) {
  const estabaAbierto = abierto;
  abierto = false;
  if (!usuario) {
    cerrarTaller();
    if (estabaAbierto) {
      mostrar();
      soltarPestania();
      return;
    }
    mostrar(login());
    return;
  }
  mostrar(h('main', { class: 'pantalla' }, vacio('Abriendo el taller…')));
  try {
    await abrirTaller(usuario);
    abierto = true;
    anotar('Abrió la app');
    if (!location.hash) ir('tablero');
    dibujarPantalla();
  } catch (error) {
    anotarError('No se pudo abrir el taller', error);
    if (error.code === 'permission-denied') {
      cerrarTaller();
      mostrar(sinPermiso(usuario, () => alEntrar(usuario)));
      return;
    }
    const texto = error.message === 'sin-conexion'
      ? 'Hace falta conexión para abrir el taller por primera vez en este dispositivo.'
      : `No se pudo abrir el taller (${error.code ?? error.message}).`;
    mostrar(h('main', { class: 'pantalla' }, vacio(texto,
      h('button', { class: 'boton principal', type: 'button', onclick: () => alEntrar(usuario) }, 'Reintentar'))));
  }
}

if (hayConfiguracion) {
  addEventListener('error', (e) => { if (e.error) anotarError('Error en la app', e.error); });
  addEventListener('unhandledrejection', (e) => anotarError('Error en la app', e.reason));
  addEventListener('hashchange', dibujarPantalla);
  alCambiarSesion(alEntrar);
  vigilarCopias();
} else {
  mostrar(faltaConfigurar());
}
