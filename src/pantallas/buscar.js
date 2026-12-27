import { datos } from '../datos/taller.js';
import { buscarAutos, nombreAuto } from '../datos/autos.js';
import { formatoPatente, mostrarPatente, normalizarPatente } from '../logica/patente.js';
import { h } from '../ui/dom.js';
import { chapa, encabezado, vacio } from '../ui/piezas.js';

let ultimaBusqueda = '';

export function buscar({ vivo }) {
  const entrada = h('input', {
    type: 'search', class: 'busqueda', placeholder: 'Patente o cliente', 'aria-label': 'Patente o cliente',
    autocomplete: 'off', autocapitalize: 'characters', value: ultimaBusqueda,
  });
  let refrescar;
  entrada.addEventListener('input', () => { ultimaBusqueda = entrada.value; refrescar(); });

  const resultados = vivo((volverADibujar) => {
    refrescar = volverADibujar;
    const texto = entrada.value;
    if (!texto.trim()) return vacio('Escribí la patente para ver el auto o cargarlo si es nuevo.');
    const autos = buscarAutos(texto);
    const patente = normalizarPatente(texto);
    const pareceNueva = formatoPatente(patente) !== 'otra' && !datos.autos.has(patente);
    return [
      autos.map(renglon),
      !autos.length && vacio('No hay autos que coincidan.'),
      (pareceNueva || !autos.length) && h('a', {
        class: 'boton principal', href: `#/auto-nuevo${pareceNueva ? `/${patente}` : ''}`,
      }, pareceNueva ? `Cargar ${mostrarPatente(patente)}` : 'Cargar auto nuevo'),
    ];
  });

  queueMicrotask(() => entrada.focus());
  return [encabezado('Buscar'), entrada, resultados];
}

function renglon(auto) {
  return h('a', { class: 'tarjeta', href: `#/auto/${auto.id}` },
    h('div', { class: 'fila' }, chapa(auto.patente), h('span', { class: 'tenue' }, auto.anio ? String(auto.anio) : '')),
    h('strong', {}, nombreAuto(auto)),
    h('span', {}, datos.clientes.get(auto.clienteId)?.nombre ?? 'Sin cliente'));
}
