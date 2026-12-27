import { datos } from '../datos/taller.js';
import { nombreAuto } from '../datos/autos.js';
import { seguirDetalle } from '../datos/detalle.js';
import { cambiarEstado, crearOrden } from '../datos/ordenes.js';
import { ESTADOS, ESTADOS_FINALES, estadosSiguientes } from '../logica/estados.js';
import { correspondeCambioAceite } from '../logica/service.js';
import { avisar, h, ir, vigilar } from '../ui/dom.js';
import { botonConfirmar, campo, camposNumero, chapa, elegir, encabezado, etiquetaEstado, leerEntero, mostrarFecha, mostrarKm, vacio } from '../ui/piezas.js';
import { listaItems } from './item.js';
import { panelPagos } from './pago.js';
import { panelPresupuesto } from './presupuesto.js';
import { panelService } from './service.js';
import { panelTickets } from './ticket.js';

const TRASLADOS = { cliente: 'Lo trae el cliente', mecanico: 'Lo busco yo', grua: 'Grúa' };
const ENTREGAS = { taller: 'En el taller', domicilio: 'A domicilio' };

export function ordenNueva({ params: [patente] }) {
  const auto = datos.autos.get(patente);
  const cliente = datos.clientes.get(auto?.clienteId);
  if (!auto || !cliente) return [encabezado('Nueva orden', 'buscar'), vacio('Para abrir una orden, el auto tiene que estar cargado y tener un dueño.')];

  const avisoAceite = h('p', { class: 'nota', hidden: true });
  const km = campo('kmIngreso', 'Kilómetros al ingresar', camposNumero);
  km.addEventListener('input', (e) => {
    const toca = correspondeCambioAceite(leerEntero(e.target.value), auto.proximoCambioKm);
    avisoAceite.hidden = !toca;
    avisoAceite.textContent = toca ? `Corresponde cambio de aceite: estaba previsto a los ${mostrarKm(auto.proximoCambioKm)}.` : '';
  });

  async function guardar(e) {
    e.preventDefault();
    if (!navigator.onLine) return avisar('Para abrir una orden hace falta conexión: el número se asigna en el momento.', 'error');
    const f = e.target;
    const boton = f.querySelector('button.principal');
    const valor = (n) => f.elements[n].value.trim();
    boton.disabled = true;
    try {
      const id = await crearOrden({
        auto,
        cliente,
        enTaller: valor('enTaller') === 'si',
        tipo: valor('tipo'),
        descripcionCliente: valor('descripcionCliente'),
        observacionesIngreso: valor('observacionesIngreso'),
        kmIngreso: leerEntero(valor('kmIngreso')),
        kmEgreso: null,
        estimacionDias: leerEntero(valor('estimacionDias')),
        traslado: valor('traslado'),
        modoEntrega: valor('modoEntrega'),
      });
      location.replace(`#/orden/${id}`); // "atrás" no vuelve al formulario ya enviado
    } catch (error) {
      console.error(error);
      avisar(`No se pudo abrir la orden (${error.code ?? error.message}).`, 'error');
      boton.disabled = false;
    }
    return undefined;
  }

  return [
    encabezado('Nueva orden', `auto/${auto.id}`),
    h('div', { class: 'fila' }, chapa(auto.patente), h('span', {}, `${nombreAuto(auto)}, ${cliente.nombre}`)),
    h('form', { onsubmit: guardar },
      elegir('tipo', 'Trabajo', { reparacion: 'Reparación', service: 'Service' }, 'reparacion'),
      elegir('enTaller', '¿El auto ya está en el taller?', { si: 'Sí', no: 'No, es una consulta' }, 'si'),
      campo('descripcionCliente', '¿Qué dice el cliente?', { largo: true, rows: 3 }),
      km,
      avisoAceite,
      campo('estimacionDias', 'Días estimados', { ...camposNumero, maxlength: 3 }),
      h('details', {}, h('summary', {}, 'Traslado y observaciones'),
        elegir('traslado', 'Traslado', TRASLADOS, 'cliente'),
        elegir('modoEntrega', 'Entrega', ENTREGAS, 'taller'),
        campo('observacionesIngreso', 'Observaciones al ingresar', { largo: true, rows: 2, ayuda: 'Golpes, faltantes, luces del tablero, combustible.' })),
      h('button', { class: 'boton principal' }, 'Abrir orden')),
  ];
}

export function fichaOrden({ params: [id], vivo, alSalir }) {
  let detalle;
  let refrescar = () => {};
  // Lo que se está escribiendo o eligiendo, para no perderlo si la pantalla se vuelve a dibujar.
  const borrador = { elegidos: new Map() };
  alSalir(seguirDetalle(id, (d) => { detalle = d; refrescar(); }, (e) => { console.error(e); detalle = null; refrescar(); }));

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
      h('dl', { class: 'datos' }, filas.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    ];
  });
}

function pasos(orden, borrador) {
  // Enviar y responder un presupuesto se hace desde su propio panel.
  const siguientes = orden.estado === 'presupuestoEnviado' ? [] : estadosSiguientes(orden).filter((e) => e !== 'presupuestoEnviado');
  if (!siguientes.length) return null;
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
