import { datos } from '../datos/taller.js';
import { guardarService } from '../datos/detalle.js';
import { ESTADOS_FINALES } from '../logica/estados.js';
import { proponerProximoCambio } from '../logica/service.js';
import { h, ir, vigilar } from '../ui/dom.js';
import { campo, campoFecha, camposNumero, casilla, encabezado, leerEntero, leerFecha, marcarError, mostrarFecha, mostrarKm, vacio } from '../ui/piezas.js';
import { formularioDeOrden } from './formulario-orden.js';

const TRABAJOS = {
  filtroAceite: 'Filtro de aceite',
  filtroAire: 'Filtro de aire',
  filtroCombustible: 'Filtro de combustible',
  filtroHabitaculo: 'Filtro de habitáculo',
  engrase: 'Engrase',
  aceiteCaja: 'Aceite de caja',
  aceiteDiferencial: 'Aceite de diferencial',
};

/** Con la orden cerrada solo se puede cargar un registro que faltaba, no cambiar uno viejo. */
const sePuedeEditar = (orden) => orden.tipo === 'service' && !(orden.service && ESTADOS_FINALES.includes(orden.estado));

export function panelService(orden) {
  const { service } = orden;
  const enlace = (texto) => sePuedeEditar(orden) && h('a', { class: 'boton', href: `#/service/${orden.id}` }, texto);
  if (!service) {
    return h('section', { class: 'panel' }, h('h2', {}, 'Registro de service'),
      h('p', { class: 'tenue' }, 'Todavía no anotaste el aceite, los filtros ni el próximo cambio.'), enlace('Cargar service'));
  }
  const filas = [
    ['Fecha', mostrarFecha(service.fecha)],
    ['Kilómetros', mostrarKm(service.km)],
    ['Aceite', [service.aceiteMarca, service.aceiteViscosidad].filter(Boolean).join(' ')],
    ['Se hizo', Object.keys(TRABAJOS).filter((t) => service[t]).map((t) => TRABAJOS[t]).join(', ')],
    ['Próximo cambio', mostrarKm(service.kmProximoCambio)],
  ].filter(([, valor]) => valor);
  return h('section', {}, h('h2', {}, 'Registro de service'),
    h('dl', { class: 'datos' }, filas.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    enlace('Editar service'));
}

export function formularioService(contexto) {
  return formularioDeOrden(contexto, ({ actual, volver }) => {
    const { orden } = actual();
    if (!sePuedeEditar(orden)) return [encabezado('Service', volver), vacio('Este registro no se puede editar.')];
    const service = orden.service ?? {};
    const { intervaloAceiteKm } = datos.taller;
    const kmAuto = datos.autos.get(orden.autoId)?.kmUltimo;
    const kmInicial = service.km ?? orden.kmIngreso;
    const aviso = h('p', { class: 'nota', role: 'alert', hidden: true });
    let confirmado = false;
    let proximoCorregido = Boolean(service.kmProximoCambio);

    const alEscribir = ({ target }) => {
      const { km, kmProximoCambio } = formulario.elements;
      if (target === kmProximoCambio) proximoCorregido = true;
      if (target !== km) return;
      confirmado = false;
      aviso.hidden = true;
      if (!proximoCorregido) kmProximoCambio.value = leerEntero(km.value) ? proponerProximoCambio(leerEntero(km.value), intervaloAceiteKm) : '';
    };

    function guardar(e) {
      e.preventDefault();
      const { elements } = formulario;
      const km = leerEntero(elements.km.value);
      if (!km) return marcarError(formulario, 'km', 'Faltan los kilómetros');
      const kmProximoCambio = leerEntero(elements.kmProximoCambio.value);
      if (!kmProximoCambio || kmProximoCambio <= km) return marcarError(formulario, 'kmProximoCambio', 'Tiene que ser mayor que los kilómetros actuales');
      // Si el valor del auto salió de este mismo registro, se está corrigiendo y no hace falta avisar.
      if (km < kmAuto && kmAuto !== service.km && !confirmado) {
        aviso.textContent = `El auto ya tenía ${mostrarKm(kmAuto)}. Revisá los kilómetros o guardá de nuevo para confirmar.`;
        aviso.hidden = false;
        confirmado = true;
        return undefined;
      }
      vigilar(guardarService(actual().orden, {
        fecha: leerFecha(elements.fecha.value),
        km,
        aceiteMarca: elements.aceiteMarca.value.trim(),
        aceiteViscosidad: elements.aceiteViscosidad.value.trim().toUpperCase(),
        ...Object.fromEntries(Object.keys(TRABAJOS).map((t) => [t, elements[t].checked])),
        kmProximoCambio,
      }));
      return ir(volver);
    }

    const formulario = h('form', { novalidate: true, onsubmit: guardar, oninput: alEscribir },
      campo('km', 'Kilómetros', { value: kmInicial ?? '', ...camposNumero }),
      h('div', { class: 'dos' },
        campo('aceiteMarca', 'Marca del aceite', { value: service.aceiteMarca, autocapitalize: 'words' }),
        campo('aceiteViscosidad', 'Viscosidad', { value: service.aceiteViscosidad, placeholder: '10W-40', class: 'mayusculas' })),
      h('fieldset', { class: 'marcas' }, h('legend', {}, '¿Qué se hizo?'),
        Object.entries(TRABAJOS).map(([nombre, texto]) => casilla(texto, { name: nombre, checked: service[nombre] }))),
      campo('kmProximoCambio', 'Próximo cambio de aceite (km)', {
        value: service.kmProximoCambio ?? (kmInicial ? proponerProximoCambio(kmInicial, intervaloAceiteKm) : ''), ...camposNumero,
      }),
      campoFecha('Fecha', service.fecha?.toDate()),
      aviso,
      h('button', { class: 'boton principal' }, 'Guardar'));

    return [encabezado('Registro de service', volver), formulario];
  });
}
