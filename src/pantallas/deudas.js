import { datos } from '../datos/taller.js';
import { nombreAuto } from '../datos/autos.js';
import { seguirSinSaldar } from '../datos/ordenes.js';
import { mostrarPesos } from '../logica/dinero.js';
import { esDeuda } from '../logica/totales.js';
import { enlaceWhatsApp, mensajeRecordatorio } from '../logica/whatsapp.js';
import { h } from '../ui/dom.js';
import { chapa, encabezado, etiquetaEstado, mostrarFecha, vacio } from '../ui/piezas.js';

export function deudas({ vivo, alSalir }) {
  let ordenes = null;
  let error = null;
  let refrescar = () => {};
  alSalir(seguirSinSaldar((o) => { ordenes = o.filter(esDeuda); refrescar(); }, (e) => { console.error(e); error = e; refrescar(); }));

  return vivo((volverADibujar) => {
    refrescar = volverADibujar;
    const titulo = encabezado('Clientes que deben');
    if (error) return [titulo, h('p', { class: 'nota error' }, 'No se pudieron cargar las deudas. Si la app es nueva, puede faltar publicar los índices de Firestore (README.md).')];
    if (!ordenes) return [titulo, h('p', { class: 'tenue' }, 'Cargando…')];
    if (!ordenes.length) return [titulo, vacio('Nadie debe nada.')];
    const total = ordenes.reduce((suma, o) => suma + o.totales.saldo, 0);
    return [
      titulo,
      h('dl', { class: 'datos' }, h('div', { class: 'total' }, h('dt', {}, 'Total por cobrar'), h('dd', {}, mostrarPesos(total)))),
      grupo('Ya se llevaron el auto', ordenes.filter((o) => o.fechas.entrega)),
      grupo('Con el auto en el taller', ordenes.filter((o) => !o.fechas.entrega)),
    ];
  });
}

const grupo = (titulo, lista) => lista.length > 0 && h('section', {}, h('h2', {}, titulo),
  h('div', { class: 'grupos' }, lista.map(tarjeta)));

function tarjeta(orden) {
  const auto = nombreAuto(datos.autos.get(orden.autoId));
  const { saldo, pagado, total } = orden.totales;
  const telefono = datos.clientes.get(orden.clienteId)?.telefonoWhatsApp;
  const recordatorio = mensajeRecordatorio({ clienteNombre: orden.clienteNombre, auto, patente: orden.patente, saldo });
  return h('article', { class: 'panel' },
    h('a', { class: 'deuda', href: `#/orden/${orden.id}` },
      h('div', { class: 'fila' }, h('strong', {}, orden.clienteNombre), h('span', { class: 'importe total' }, mostrarPesos(saldo))),
      h('div', { class: 'fila enlace' }, chapa(orden.patente), h('span', {}, auto)),
      pagado > 0 && h('span', { class: 'tenue' }, `Pagó ${mostrarPesos(pagado)} de ${mostrarPesos(total)}`),
      orden.fechas.entrega
        ? h('span', { class: 'tenue' }, `Desde el ${mostrarFecha(orden.fechas.entrega)}`)
        : etiquetaEstado(orden.estado)),
    h('a', { class: 'boton', href: enlaceWhatsApp(telefono ?? '', recordatorio), target: '_blank', rel: 'noopener' }, 'Recordar por WhatsApp'));
}
