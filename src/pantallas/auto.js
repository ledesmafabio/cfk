import { datos } from '../datos/taller.js';
import { nombreAuto } from '../datos/autos.js';
import { seguirHistorial } from '../datos/ordenes.js';
import { estaEnGarantia } from '../logica/garantia.js';
import { enlaceWhatsApp } from '../logica/whatsapp.js';
import { h } from '../ui/dom.js';
import { chapa, encabezado, etiquetaEstado, mostrarFecha, mostrarKm, vacio } from '../ui/piezas.js';

export function fichaAuto({ params: [patente], vivo, alSalir }) {
  let historial = null;
  let error = null;
  let refrescar = () => {};
  alSalir(seguirHistorial(patente, (ordenes) => { historial = ordenes; refrescar(); }, (e) => { console.error(e); error = e; refrescar(); }));

  return vivo((volverADibujar) => {
    refrescar = volverADibujar;
    const auto = datos.autos.get(patente);
    if (!auto) return [encabezado('Auto', 'buscar'), vacio('Este auto no está cargado.')];
    const cliente = datos.clientes.get(auto.clienteId);
    const abierta = datos.ordenesActivas.find((o) => o.autoId === auto.id);

    return [
      encabezado(nombreAuto(auto), 'buscar'),
      h('div', { class: 'fila' }, chapa(auto.patente, true), h('a', { class: 'boton chico', href: `#/auto-editar/${auto.id}` }, 'Editar')),
      avisoGarantia(historial),
      abierta
        ? h('a', { class: 'boton principal', href: `#/orden/${abierta.id}` }, `Ver orden abierta N.º ${abierta.numero}`)
        : h('a', { class: 'boton principal', href: `#/orden-nueva/${auto.id}` }, 'Nueva orden'),
      h('section', { class: 'panel' },
        h('div', { class: 'fila' }, h('h2', {}, cliente?.nombre ?? 'Sin cliente'),
          cliente && h('a', { class: 'boton chico', href: `#/cliente-editar/${cliente.id}/${auto.id}` }, 'Editar')),
        cliente?.notas && h('p', {}, cliente.notas),
        cliente?.telefonoWhatsApp && h('a', {
          class: 'boton', href: enlaceWhatsApp(cliente.telefonoWhatsApp), target: '_blank', rel: 'noopener',
        }, 'Escribir por WhatsApp')),
      datosDelAuto(auto),
      h('section', {}, h('h2', {}, 'Historial'), listaHistorial(historial, error)),
    ];
  });
}

/** El último trabajo entregado manda: es el que puede volver por garantía. */
function avisoGarantia(historial) {
  const entregadas = (historial ?? []).filter((o) => o.estado === 'entregada' && o.garantiaHasta);
  const ultima = entregadas.sort((a, b) => b.garantiaHasta.toMillis() - a.garantiaHasta.toMillis())[0];
  if (!ultima || !estaEnGarantia(ultima.garantiaHasta.toDate())) return null;
  return h('p', { class: 'nota ok' }, `El último trabajo (orden N.º ${ultima.numero}) está en garantía hasta el ${mostrarFecha(ultima.garantiaHasta)}. No cubre repuestos.`);
}

function datosDelAuto(auto) {
  const filas = [
    ['Año', auto.anio && String(auto.anio)],
    ['Color', auto.color],
    ['VIN', auto.vin],
    ['Último km', auto.kmUltimo && mostrarKm(auto.kmUltimo)],
    ['Próximo cambio de aceite', auto.proximoCambioKm && mostrarKm(auto.proximoCambioKm)],
  ].filter(([, valor]) => valor);
  return filas.length > 0 && h('dl', { class: 'datos' }, filas.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
}

function listaHistorial(historial, error) {
  if (error) return h('p', { class: 'nota error' }, 'No se pudo cargar el historial. Si la app es nueva, puede faltar publicar los índices de Firestore (README.md).');
  if (!historial) return h('p', { class: 'tenue' }, 'Cargando…');
  if (!historial.length) return h('p', { class: 'tenue' }, 'Todavía no tiene órdenes.');
  return historial.map((o) => h('a', { class: 'tarjeta', href: `#/orden/${o.id}` },
    h('div', { class: 'fila' }, h('strong', {}, o.tipo === 'service' ? 'Service' : 'Reparación'), etiquetaEstado(o.estado)),
    h('span', { class: 'recorte' }, o.descripcionCliente),
    h('span', { class: 'tenue' }, [`N.º ${o.numero}`, mostrarFecha(o.fechas.ingreso ?? o.fechas.consulta), o.kmIngreso && mostrarKm(o.kmIngreso)].filter(Boolean).join(' · '))));
}
