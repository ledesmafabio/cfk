export const DE_LA_ORDEN = ['items', 'pagos', 'presupuestos', 'tickets', 'eventos'];

/** Campos que son fechas, por colección. */
export const FECHAS = {
  clientes: ['eliminado'],
  autos: ['eliminado'],
  items: ['eliminado'],
  ordenes: ['eliminado', 'fechas.consulta', 'fechas.ingreso', 'fechas.entregaEstimada', 'fechas.entrega', 'garantiaHasta', 'service.fecha'],
  pagos: ['eliminado', 'fecha'],
  tickets: ['eliminado', 'fecha'],
  presupuestos: ['eliminado', 'enviadoEn', 'respondidoEn'],
  eventos: ['eliminado', 'fecha'],
};

/** Cambia las fechas (Date y Timestamp de Firestore) por texto ISO, en cualquier nivel. */
export function aTextoPlano(valor) {
  if (valor instanceof Date) return valor.toISOString();
  if (typeof valor?.toDate === 'function') return valor.toDate().toISOString();
  if (Array.isArray(valor)) return valor.map(aTextoPlano);
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, aTextoPlano(v)]));
  return valor;
}

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const esFecha = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const leerCampo = (d, campo) => campo.split('.').reduce((o, p) => o?.[p], d);

/** Lista de documentos bien formados: con id usable, sin repetidos y con fechas que se entienden. */
function esLista(lista, coleccion) {
  return Array.isArray(lista)
    && new Set(lista.map((d) => d?.id)).size === lista.length
    && lista.every((d) => esObjeto(d) && typeof d.id === 'string' && /^[^/]+$/.test(d.id) && !/^(\.{1,2}|__.*__)$/.test(d.id)
      && (FECHAS[coleccion] ?? []).every((campo) => (leerCampo(d, campo) ?? null) === null || esFecha(leerCampo(d, campo))));
}

/** Texto del archivo → copia, o null si no es una copia de esta app o está dañada. */
export function leerCopia(texto) {
  let copia;
  try {
    copia = JSON.parse(texto);
  } catch {
    return null;
  }
  const sana = esObjeto(copia) && copia.formato === 1 && esFecha(copia.creado) && esObjeto(copia.taller)
    && esLista(copia.clientes, 'clientes') && esLista(copia.autos, 'autos') && esLista(copia.ordenes, 'ordenes')
    && copia.ordenes.every((o) => Number.isInteger(o.numero) && DE_LA_ORDEN.every((nombre) => esLista(o[nombre], nombre)));
  return sana ? copia : null;
}

export const FRECUENCIAS = { nunca: 'Nunca', diaria: 'Cada día', semanal: 'Cada semana', mensual: 'Cada mes' };
const DIAS = { diaria: 1, semanal: 7, mensual: 30 };
const HORA = 3_600_000;

/** ¿Ya corresponde otra copia automática? Con dos horas de margen, para que la diaria no se corra cada día. */
export function tocaCopia(frecuencia = 'semanal', ultima, ahora) {
  const dias = DIAS[frecuencia];
  return Boolean(dias) && (!ultima || ahora - ultima >= dias * 24 * HORA - 2 * HORA);
}

const SE_GUARDAN = 10;

/**
 * Ids de las copias que ya se pueden sacar: de cada tipo quedan las últimas 10. Si la última tiene menos órdenes
 * que una vieja, la vieja no se saca: puede que a la base le falten datos y esa sea la única copia sana.
 * `copias` va de la más nueva a la más vieja.
 */
export function sobranCopias(copias) {
  return ['automatica', 'previa'].flatMap((tipo) => {
    const suyas = copias.filter((c) => c.tipo === tipo);
    return suyas.slice(SE_GUARDAN).filter((c) => c.ordenes <= suyas[0].ordenes).map((c) => c.id);
  });
}
