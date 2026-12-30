import { datos } from '../datos/taller.js';
import { anotarError } from '../datos/auditoria.js';
import { nombreAuto } from '../datos/autos.js';
import { deshacerCambio, seguirDetalle } from '../datos/detalle.js';
import { cambiarEstado, corregirOrden, crearOrden } from '../datos/ordenes.js';
import { cambioParaDeshacer, ESTADOS, ESTADOS_FINALES, estadosSiguientes } from '../logica/estados.js';
import { correspondeCambioAceite } from '../logica/service.js';
import { avisar, h, ir, vigilar } from '../ui/dom.js';
import { botonConfirmar, campo, camposNumero, chapa, elegir, encabezado, etiquetaEstado, leerEntero, mostrarFecha, mostrarKm, vacio } from '../ui/piezas.js';
import { formularioDeOrden } from './formulario-orden.js';
import { listaItems } from './item.js';
import { panelPagos } from './pago.js';
import { panelPresupuesto } from './presupuesto.js';
import { panelService } from './service.js';
import { panelTickets } from './ticket.js';

const TRASLADOS = { cliente: 'Lo trae el cliente', mecanico: 'Lo busco yo', grua: 'Grúa' };
const ENTREGAS = { taller: 'En el taller', domicilio: 'A domicilio' };

/** Campos con los que se abre una orden, para cargarlos o corregirlos. */
function camposOrden(orden, auto) {
  const aviso = h('p', { class: 'nota', role: 'status', hidden: true });
  const km = campo('kmIngreso', 'Kilómetros al ingresar', { ...camposNumero, value: orden.kmIngreso ?? '' });
  km.addEventListener('input', (e) => {
    const valor = leerEntero(e.target.value);
    const textos = [
      valor && valor < auto?.kmUltimo && auto.kmUltimo !== orden.kmIngreso && `El auto ya tenía ${mostrarKm(auto.kmUltimo)}. Revisá los kilómetros.`,
      correspondeCambioAceite(valor, auto?.proximoCambioKm) && `Corresponde cambio de aceite: estaba previsto a los ${mostrarKm(auto.proximoCambioKm)}.`,
    ].filter(Boolean);
    aviso.hidden = !textos.length;
    aviso.textContent = textos.join(' ');
  });
  return {
    tipo: elegir('tipo', 'Trabajo', { reparacion: 'Reparación', service: 'Service' }, orden.tipo ?? 'reparacion'),
    descripcion: campo('descripcionCliente', '¿Qué dice el cliente?', { largo: true, rows: 3, value: orden.descripcionCliente }),
    km: [km, aviso],
    dias: campo('estimacionDias', 'Días estimados', { ...camposNumero, maxlength: 3, value: orden.estimacionDias ?? '' }),
    otros: [
      elegir('traslado', 'Traslado', TRASLADOS, orden.traslado ?? 'cliente'),
      elegir('modoEntrega', 'Entrega', ENTREGAS, orden.modoEntrega ?? 'taller'),
      campo('observacionesIngreso', 'Observaciones al ingresar', {
        largo: true, rows: 2, value: orden.observacionesIngreso, ayuda: 'Golpes, faltantes, luces del tablero, combustible.',
      }),
    ],
  };
}

function leerCamposOrden({ elements }) {
  const valor = (n) => elements[n].value.trim();
  return {
    descripcionCliente: valor('descripcionCliente'),
    observacionesIngreso: valor('observacionesIngreso'),
    kmIngreso: leerEntero(valor('kmIngreso')),
    estimacionDias: leerEntero(valor('estimacionDias')),
    traslado: valor('traslado'),
    modoEntrega: valor('modoEntrega'),
  };
}

export function ordenNueva({ params: [patente] }) {
  const auto = datos.autos.get(patente);
  const cliente = datos.clientes.get(auto?.clienteId);
  if (!auto || !cliente) return [encabezado('Nueva orden', 'buscar'), vacio('Para abrir una orden, el auto tiene que estar cargado y tener un dueño.')];

  async function guardar(e) {
    e.preventDefault();
    if (!navigator.onLine) return avisar('Para abrir una orden hace falta conexión: el número se asigna en el momento.', 'error');
    const f = e.target;
    const boton = f.querySelector('button.principal');
    boton.disabled = true;
    try {
      const id = await crearOrden({
        ...leerCamposOrden(f),
        auto,
        cliente,
        enTaller: f.elements.enTaller.value === 'si',
        tipo: f.elements.tipo.value,
        kmEgreso: null,
      });
      location.replace(`#/orden/${id}`); // "atrás" no vuelve al formulario ya enviado
    } catch (error) {
      anotarError('No se pudo abrir la orden', error);
      avisar(`No se pudo abrir la orden (${error.code ?? error.message}).`, 'error');
      boton.disabled = false;
    }
    return undefined;
  }

  const campos = camposOrden({}, auto);
  return [
    encabezado('Nueva orden', `auto/${auto.id}`),
    h('div', { class: 'fila' }, chapa(auto.patente), h('span', {}, `${nombreAuto(auto)}, ${cliente.nombre}`)),
    h('form', { onsubmit: guardar },
      campos.tipo,
      elegir('enTaller', '¿El auto ya está en el taller?', { si: 'Sí', no: 'No, es una consulta' }, 'si'),
      campos.descripcion, campos.km, campos.dias,
      h('details', {}, h('summary', {}, 'Traslado y observaciones'), campos.otros),
      h('button', { class: 'boton principal' }, 'Abrir orden')),
  ];
}

export function ordenEditar(contexto) {
  return formularioDeOrden(contexto, ({ actual, volver }) => {
    const { orden } = actual();
    const campos = camposOrden(orden, datos.autos.get(orden.autoId));
    const conEgreso = orden.estado === 'entregada';
    const guardar = (e) => {
      e.preventDefault();
      const { elements } = e.target;
      const cambios = leerCamposOrden(e.target);
      if (elements.tipo) cambios.tipo = elements.tipo.value;
      if (elements.diagnosticoInicial) cambios.diagnosticoInicial = elements.diagnosticoInicial.value.trim();
      if (conEgreso) cambios.kmEgreso = leerEntero(elements.kmEgreso.value);
      vigilar(corregirOrden(actual().orden, cambios));
      ir(volver);
    };
    return [
      encabezado(`Editar orden N.º ${orden.numero}`, volver),
      h('form', { onsubmit: guardar },
        // Con el registro de service cargado, pasarla a reparación lo dejaría escondido.
        !orden.service && campos.tipo,
        campos.descripcion,
        orden.diagnosticoInicial && campo('diagnosticoInicial', 'Diagnóstico', { largo: true, rows: 2, value: orden.diagnosticoInicial }),
        campos.km,
        conEgreso && campo('kmEgreso', 'Kilómetros al entregar', { ...camposNumero, value: orden.kmEgreso ?? '' }),
        campos.dias, campos.otros,
        h('button', { class: 'boton principal' }, 'Guardar')),
    ];
  });
}

export function fichaOrden({ params: [id], vivo, alSalir }) {
  let detalle;
  let refrescar = () => {};
  // Lo que se está escribiendo o eligiendo, para no perderlo si la pantalla se vuelve a dibujar.
  const borrador = { elegidos: new Map() };
  alSalir(seguirDetalle(id, (d) => { detalle = d; refrescar(); }, (e) => { anotarError('No se pudo cargar', e); detalle = null; refrescar(); }));

  return vivo((volverADibujar) => {
    refrescar = volverADibujar;
    if (detalle === undefined) return [encabezado('Orden', 'tablero'), h('p', { class: 'tenue' }, 'Cargando…')];
    if (detalle === null) return [encabezado('Orden', 'tablero'), vacio('No se encontró esta orden.')];
    const { orden } = detalle;
    const { fechas } = orden;
    const filas = [
      ['Cliente', orden.clienteNombre],
      ['Consulta', mostrarFecha(fechas.consulta)],
      ['Ingreso', mostrarFecha(fechas.ingreso)],
      ['Entrega estimada', mostrarFecha(fechas.entregaEstimada)],
      ['Entrega', mostrarFecha(fechas.entrega)],
      ['Garantía hasta', mostrarFecha(orden.garantiaHasta)],
      ['Km al ingresar', orden.kmIngreso && mostrarKm(orden.kmIngreso)],
      ['Km al entregar', orden.kmEgreso && mostrarKm(orden.kmEgreso)],
      ['Traslado', TRASLADOS[orden.traslado]],
      ['Forma de entrega', ENTREGAS[orden.modoEntrega]],
      ['Observaciones', orden.observacionesIngreso],
    ].filter(([, valor]) => valor);
    return [
      encabezado(`${orden.tipo === 'service' ? 'Service' : 'Reparación'} N.º ${orden.numero}`, 'tablero'),
      h('a', { class: 'fila enlace', href: `#/auto/${orden.autoId}` }, chapa(orden.patente, true), h('span', {}, nombreAuto(datos.autos.get(orden.autoId)))),
      etiquetaEstado(orden.estado),
      orden.descripcionCliente && h('p', { class: 'cita' }, orden.descripcionCliente),
      orden.diagnosticoInicial && h('section', {}, h('h2', {}, 'Diagnóstico'), h('p', { class: 'cita' }, orden.diagnosticoInicial)),
      orden.tipo === 'service' && panelService(orden),
      listaItems(detalle),
      panelTickets(detalle),
      panelPresupuesto(detalle, borrador, volverADibujar),
      panelPagos(detalle),
      pasos(orden, borrador),
      deshacer(detalle),
      h('section', {},
        h('div', { class: 'fila' }, h('h2', {}, 'Datos de la orden'), h('a', { class: 'boton chico', href: `#/orden-editar/${orden.id}` }, 'Editar')),
        h('dl', { class: 'datos' }, filas.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))))),
    ];
  });
}

function deshacer(detalle) {
  const cambio = cambioParaDeshacer(detalle.eventos);
  return cambio && botonConfirmar(`Deshacer: volver a ${ESTADOS[cambio.estadoAnterior].toLowerCase()}`, () => vigilar(deshacerCambio(detalle)));
}

function pasos(orden, borrador) {
  // Enviar y responder un presupuesto se hace desde su propio panel.
  const siguientes = orden.estado === 'presupuestoEnviado' ? [] : estadosSiguientes(orden).filter((e) => e !== 'presupuestoEnviado');
  if (!siguientes.length) return null;
  // Si se deshizo el diagnóstico, el texto sigue estando.
  borrador.diagnostico ??= orden.diagnosticoInicial;
  const recordar = (nombre) => ({ value: borrador[nombre] ?? '', oninput: (e) => { borrador[nombre] = e.target.value; } });

  const pasar = (estado) => {
    const extra = {};
    if (estado === 'diagnosticado') extra.diagnosticoInicial = (borrador.diagnostico ?? '').trim();
    if (estado === 'entregada') extra.kmEgreso = leerEntero(borrador.kmEgreso);
    vigilar(cambiarEstado(orden, estado, extra));
    if (ESTADOS_FINALES.includes(estado)) ir(`auto/${orden.autoId}`);
  };
  return h('section', { class: 'panel' }, h('h2', {}, 'Pasar a'),
    siguientes.includes('diagnosticado') && campo('diagnostico', 'Diagnóstico', { largo: true, rows: 2, ...recordar('diagnostico') }),
    siguientes.includes('entregada') && campo('kmEgreso', 'Kilómetros al entregar', { ...camposNumero, ...recordar('kmEgreso') }),
    siguientes.map((estado, i) => (ESTADOS_FINALES.includes(estado)
      ? botonConfirmar(ESTADOS[estado], () => pasar(estado), { principal: i === 0 })
      : h('button', { class: `boton${i === 0 ? ' principal' : ''}`, type: 'button', onclick: () => pasar(estado) }, ESTADOS[estado]))));
}
