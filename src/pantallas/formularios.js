import { datos, guardarTaller } from '../datos/taller.js';
import { cambiarPatente, guardarAuto, guardarCliente } from '../datos/autos.js';
import { mostrarPatente, normalizarPatente } from '../logica/patente.js';
import { FRECUENCIAS } from '../logica/respaldo.js';
import { normalizarTelefono } from '../logica/whatsapp.js';
import { anotarError, esAdministrador } from '../datos/auditoria.js';
import { armarRespaldo } from '../datos/respaldo.js';
import { entregarArchivo, nombreDeCopia } from '../descargar.js';
import { salir } from '../sesion.js';
import { avisar, h, ir, vigilar } from '../ui/dom.js';
import { campo, camposNumero, encabezado, leerEntero, marcarError, vacio } from '../ui/piezas.js';

const AYUDA_TELEFONO = 'Con característica, sin 0 ni 15. Ejemplo: 11 5555 1234';

function camposCliente(cliente = {}, prefijo = '') {
  return [
    campo(`${prefijo}nombre`, 'Nombre', { value: cliente.nombre, required: true, autocapitalize: 'words' }),
    campo(`${prefijo}telefono`, 'WhatsApp', { value: cliente.telefonoWhatsApp, type: 'tel', ayuda: AYUDA_TELEFONO }),
    campo(`${prefijo}notas`, 'Notas', { value: cliente.notas, largo: true, rows: 2 }),
  ];
}

/** Lee los campos del cliente, o devuelve null y marca el campo si algo está mal. */
function leerCliente(formulario, prefijo = '') {
  const valor = (n) => formulario.elements[prefijo + n].value.trim();
  if (!valor('nombre')) {
    marcarError(formulario, `${prefijo}nombre`, 'Falta el nombre');
    return null;
  }
  const telefonoWhatsApp = valor('telefono') ? normalizarTelefono(valor('telefono')) : '';
  if (telefonoWhatsApp === null) {
    marcarError(formulario, `${prefijo}telefono`, AYUDA_TELEFONO);
    return null;
  }
  return { nombre: valor('nombre'), telefonoWhatsApp, notas: valor('notas') };
}

export function formularioCliente({ params: [id, patente] }) {
  const cliente = datos.clientes.get(id);
  const volver = patente ? `auto/${patente}` : 'buscar';
  if (!cliente) return [encabezado('Cliente', volver), vacio('Este cliente no está cargado.')];
  return [
    encabezado('Editar cliente', volver),
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      const cambios = leerCliente(e.target);
      if (!cambios) return;
      vigilar(guardarCliente(id, cambios).guardado);
      ir(volver);
    } }, camposCliente(cliente), h('button', { class: 'boton principal' }, 'Guardar')),
  ];
}

export function formularioAuto({ ruta, params: [patenteUrl = ''] }) {
  const esNuevo = ruta === 'auto-nuevo';
  const auto = esNuevo ? { patente: patenteUrl } : datos.autos.get(patenteUrl);
  const volver = esNuevo ? 'buscar' : `auto/${patenteUrl}`;
  if (!auto) return [encabezado('Auto', 'buscar'), vacio('Este auto no está cargado.')];

  const clientes = [...datos.clientes.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const opciones = { '': 'Cliente nuevo', ...Object.fromEntries(clientes.map((c) => [c.id, c.nombre])) };
  const selector = clientes.length > 0 && campo('clienteId', 'Dueño', { opciones, value: auto.clienteId ?? '' });
  const clienteNuevo = h('fieldset', { class: 'panel' }, h('legend', {}, 'Cliente nuevo'), camposCliente({}, 'cliente-'));
  const mostrarClienteNuevo = () => {
    const usa = !selector || !selector.querySelector('select').value;
    clienteNuevo.hidden = !usa;
    clienteNuevo.disabled = !usa;
  };
  selector && selector.addEventListener('change', mostrarClienteNuevo);
  mostrarClienteNuevo();

  async function guardar(e) {
    e.preventDefault();
    const f = e.target;
    const valor = (n) => f.elements[n].value.trim();
    const patente = normalizarPatente(valor('patente'));
    if (!patente) return marcarError(f, 'patente', 'Falta la patente');
    const cambia = !esNuevo && patente !== auto.patente;
    if ((esNuevo || cambia) && datos.autos.has(patente)) return marcarError(f, 'patente', 'Esta patente ya está cargada: buscala para abrir su ficha');
    const nuevo = clienteNuevo.disabled ? null : leerCliente(f, 'cliente-');
    if (!clienteNuevo.disabled && !nuevo) return undefined;

    const cambios = {
      patente,
      marca: valor('marca'),
      modelo: valor('modelo'),
      anio: leerEntero(valor('anio')),
      color: valor('color'),
      vin: valor('vin').toUpperCase(),
      kmUltimo: leerEntero(valor('kmUltimo')),
      clienteId: nuevo ? null : valor('clienteId'),
    };
    if (cambia) return corregirPatente(f, cambios, nuevo);
    const { id, guardado } = guardarAuto(cambios, nuevo);
    vigilar(guardado);
    return ir(`auto/${id}`);
  }

  async function corregirPatente(f, cambios, nuevo) {
    if (!navigator.onLine) return avisar('Para cambiar la patente hace falta conexión, porque también se cambia en sus órdenes.', 'error');
    const boton = f.querySelector('button.principal');
    boton.disabled = true;
    try {
      const id = await cambiarPatente(auto.id, cambios, nuevo);
      location.replace(`#/auto/${id}`); // la ficha anterior ya no existe
    } catch (error) {
      anotarError('No se pudo cambiar la patente', error);
      avisar(`No se pudo cambiar la patente (${error.code ?? error.message}).`, 'error');
      boton.disabled = false;
    }
    return undefined;
  }

  return [
    encabezado(esNuevo ? 'Auto nuevo' : `Editar ${mostrarPatente(auto.patente)}`, volver),
    h('form', { onsubmit: guardar },
      campo('patente', 'Patente', {
        value: mostrarPatente(auto.patente), required: true, maxlength: 20, autocapitalize: 'characters', class: 'mayusculas',
        ayuda: !esNuevo && 'Si la corregís, cambia también en todas sus órdenes.',
      }),
      h('div', { class: 'dos' },
        campo('marca', 'Marca', { value: auto.marca, required: true, autocapitalize: 'words' }),
        campo('modelo', 'Modelo', { value: auto.modelo, required: true, autocapitalize: 'words' })),
      selector,
      clienteNuevo,
      h('details', { open: !esNuevo }, h('summary', {}, 'Más datos del auto'),
        h('div', { class: 'dos' },
          campo('anio', 'Año', { value: auto.anio ?? '', ...camposNumero, maxlength: 4 }),
          campo('color', 'Color', { value: auto.color })),
        campo('kmUltimo', 'Kilómetros', { value: auto.kmUltimo ?? '', ...camposNumero }),
        campo('vin', 'VIN', { value: auto.vin, class: 'mayusculas', maxlength: 17 })),
      h('button', { class: 'boton principal' }, 'Guardar')),
  ];
}

export function formularioTaller() {
  const { taller } = datos;
  const paraAdministrador = h('a', { class: 'boton', href: '#/auditoria', hidden: true }, 'Auditoría');
  esAdministrador().then((si) => { paraAdministrador.hidden = !si; });
  return [
    encabezado('Mi taller'),
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      const valor = (n) => e.target.elements[n].value.trim();
      vigilar(guardarTaller({
        nombre: valor('nombre'),
        telefono: valor('telefono'),
        direccion: valor('direccion'),
        plazoGarantiaDias: leerEntero(valor('plazoGarantiaDias')) ?? taller.plazoGarantiaDias,
        intervaloAceiteKm: leerEntero(valor('intervaloAceiteKm')) ?? taller.intervaloAceiteKm,
        entregasAviso: leerEntero(valor('entregasAviso')) ?? taller.entregasAviso,
      }));
      avisar('Datos guardados');
    } },
      campo('nombre', 'Nombre', { value: taller.nombre, required: true }),
      campo('telefono', 'Teléfono', { value: taller.telefono, type: 'tel' }),
      campo('direccion', 'Dirección', { value: taller.direccion }),
      campo('plazoGarantiaDias', 'Días de garantía', { value: taller.plazoGarantiaDias, ...camposNumero, maxlength: 4 }),
      campo('intervaloAceiteKm', 'Km entre cambios de aceite', { value: taller.intervaloAceiteKm, ...camposNumero }),
      campo('entregasAviso', 'Avisar después de esta cantidad de pagos', { value: taller.entregasAviso, ...camposNumero, maxlength: 4 }),
      h('button', { class: 'boton principal' }, 'Guardar')),
    h('section', { class: 'panel' }, h('h2', {}, 'Copia de seguridad'),
      copiaAutomatica(),
      h('p', {}, 'También podés bajar un archivo con todo lo cargado. Tiene datos de tus clientes: guardalo en un lugar seguro.'),
      botonRespaldo(),
      h('a', { class: 'boton', href: '#/restaurar' }, 'Restaurar una copia')),
    paraAdministrador,
    botonSalir(),
  ];
}

function copiaAutomatica() {
  const { frecuenciaCopia = 'semanal' } = datos.taller;
  const frecuencia = campo('frecuenciaCopia', 'Copia automática', {
    opciones: FRECUENCIAS, value: frecuenciaCopia,
    ayuda: 'Se guarda en este dispositivo cuando usás la app con internet. Quedan las últimas 10, también si cerrás sesión.',
  });
  frecuencia.addEventListener('change', (e) => {
    vigilar(guardarTaller({ frecuenciaCopia: e.target.value }));
    avisar('Frecuencia guardada');
  });
  return frecuencia;
}

function botonRespaldo() {
  const boton = h('button', { class: 'boton', type: 'button', onclick: async () => {
    if (!navigator.onLine) return avisar('Para descargar la copia hace falta conexión.', 'error');
    boton.disabled = true;
    try {
      await entregarArchivo(nombreDeCopia(), await armarRespaldo());
    } catch (error) {
      anotarError('No se pudo armar la copia', error);
      avisar('No se pudo armar la copia. Revisá la conexión y probá de nuevo.', 'error');
    } finally {
      boton.disabled = false;
    }
    return undefined;
  } }, 'Descargar copia');
  return boton;
}

/** Al salir se borran los datos del dispositivo, así que antes tiene que estar todo subido. */
function botonSalir() {
  const boton = h('button', { class: 'boton', type: 'button', onclick: async () => {
    boton.disabled = true;
    try {
      await salir();
    } catch (error) {
      avisar(error.message === 'sin-subir'
        ? 'Hay cambios que todavía no se subieron. Conectate a internet y probá de nuevo, para no perderlos.'
        : 'No se pudo cerrar la sesión. Probá de nuevo.', 'error');
      boton.disabled = false;
    }
  } }, 'Cerrar sesión');
  return boton;
}
