import { datos } from '../datos/taller.js';
import { nombreAuto } from '../datos/autos.js';
import { registrarPresupuesto, responderPresupuesto } from '../datos/detalle.js';
import { mostrarPesos } from '../logica/dinero.js';
import {
  coincide, hayAceptado, hayTrabajoAcordado, itemsPendientes, totalDe, ultimoPresupuesto,
} from '../logica/presupuesto.js';
import { enlaceWhatsApp, mensajePresupuesto } from '../logica/whatsapp.js';
import { h, ir, vigilar } from '../ui/dom.js';
import { botonConfirmar, mostrarFecha } from '../ui/piezas.js';

const RESPUESTAS = { enviado: 'Esperando respuesta', aceptado: 'Aceptado', rechazado: 'Rechazado', borrador: 'Borrador' };

export function panelPresupuesto(detalle, borrador, refrescar) {
  const { orden, items, presupuestos } = detalle;
  const ultimo = ultimoPresupuesto(presupuestos);
  const esperando = orden.estado === 'presupuestoEnviado' && ultimo?.estado === 'enviado' ? ultimo : null;
  const enviados = presupuestos.length > 0 && historial(presupuestos);
  if (!['diagnosticado', 'presupuestoEnviado', 'enReparacion'].includes(orden.estado)) {
    return enviados && h('section', {}, h('h2', {}, 'Presupuestos'), enviados);
  }

  const acordado = hayTrabajoAcordado(orden, presupuestos);
  const pendientes = itemsPendientes(items, presupuestos);
  // Con trabajo ya acordado se elige qué consultar: las fallas menores se agregan sin preguntar.
  const marcado = (i) => borrador.elegidos.get(i.id) ?? (!esperando || i.presupuestoId === esperando.id);
  const elegidos = acordado ? pendientes.filter(marcado) : pendientes;
  const cambio = esperando && !coincide(esperando.detalle, elegidos);

  const enviar = () => {
    // La ventana se abre en el mismo toque; si no, el navegador la bloquea.
    window.open(enlace(detalle, elegidos), '_blank', 'noopener');
    borrador.elegidos.clear();
    vigilar(registrarPresupuesto(detalle, elegidos));
  };
  const responder = (aceptado, estadoNuevo) => {
    vigilar(responderPresupuesto(detalle, esperando, { aceptado, estadoNuevo }));
    if (estadoNuevo === 'devueltaSinReparar') ir(`auto/${orden.autoId}`);
  };

  const casillas = acordado && pendientes.length > 0 && h('div', {}, pendientes.map((i) => h('label', { class: 'marcar' },
    h('input', { type: 'checkbox', checked: marcado(i), onchange: (e) => { borrador.elegidos.set(i.id, e.target.checked); refrescar(); } }),
    h('span', {}, i.descripcion))));
  const botonEnviar = (texto) => h('button', { class: 'boton principal', type: 'button', disabled: !elegidos.length, onclick: enviar },
    `${texto} (${mostrarPesos(totalDe(elegidos))})`);

  if (!esperando) {
    if (orden.estado === 'enReparacion' && !pendientes.length) {
      return h('section', {}, h('h2', {}, 'Presupuestos'), enviados || h('p', { class: 'tenue' }, 'Sin presupuestos.'),
        h('p', { class: 'tenue' }, 'Si aparece una falla grave, agregala como ítem y desde acá le mandás un presupuesto adicional.'));
    }
    return h('section', { class: 'panel' },
      h('h2', {}, hayAceptado(presupuestos) ? 'Presupuesto adicional' : 'Presupuesto'),
      enviados,
      casillas && h('p', { class: 'tenue' }, 'Marcá lo que el cliente tiene que aprobar. Lo demás se suma a la orden sin consultar.'),
      casillas,
      items.length ? botonEnviar('Enviar por WhatsApp') : h('p', { class: 'tenue' }, 'Agregá los trabajos y repuestos para armarlo.'));
  }

  return h('section', { class: 'panel' },
    h('h2', {}, '¿Qué contestó el cliente?'),
    enviados,
    casillas,
    cambio
      ? [h('p', { class: 'nota' }, 'Cambiaste los ítems después de enviarlo. Mandale la versión nueva antes de anotar que aceptó.'), botonEnviar('Enviar versión nueva')]
      : [
        h('button', { class: 'boton principal', type: 'button', onclick: () => responder(true, 'enReparacion') }, 'Aceptó'),
        h('a', { class: 'boton', href: enlace(detalle, esperando.detalle), target: '_blank', rel: 'noopener' }, 'Volver a abrir WhatsApp'),
      ],
    acordado && botonConfirmar('Rechazó, sigo con lo acordado', () => responder(false, 'enReparacion')),
    botonConfirmar('Rechazó, devuelvo el auto sin reparar', () => responder(false, 'devueltaSinReparar')));
}

function enlace({ orden, items, presupuestos }, elegidos) {
  const ids = new Set(elegidos.map((i) => i.id));
  const texto = mensajePresupuesto({
    clienteNombre: orden.clienteNombre,
    auto: nombreAuto(datos.autos.get(orden.autoId)),
    patente: orden.patente,
    items: elegidos,
    total: totalDe(elegidos),
    totalAnterior: hayAceptado(presupuestos) ? totalDe(items.filter((i) => !ids.has(i.id))) : undefined,
  });
  // Sin teléfono cargado, WhatsApp pregunta a qué contacto mandarlo.
  return enlaceWhatsApp(datos.clientes.get(orden.clienteId)?.telefonoWhatsApp ?? '', texto);
}

const historial = (presupuestos) => h('div', { class: 'items' }, presupuestos.toSorted((a, b) => a.version - b.version).map((p) => (
  h('div', { class: 'item' },
    h('span', {}, `N.º ${p.version}: ${RESPUESTAS[p.estado].toLowerCase()}`),
    h('span', { class: 'importe' }, mostrarPesos(p.total)),
    h('span', { class: 'tenue' }, `Enviado el ${mostrarFecha(p.enviadoEn)}`)))));
