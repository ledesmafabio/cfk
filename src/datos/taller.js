import {
  collection, doc, getDocs, limit, onSnapshot, query, setDoc, Timestamp, updateDoc, where,
} from 'firebase/firestore';
import { db } from '../firebase.js';
import { ESTADOS_ACTIVOS } from '../logica/estados.js';
import { anotar } from './auditoria.js';

/**
 * Datos del taller en memoria, siempre al día. Son pocos (1 o 2 autos por semana),
 * así que clientes y autos se cargan completos y la búsqueda es inmediata, también sin conexión.
 */
const vacio = () => ({ id: null, taller: null, clientes: new Map(), autos: new Map(), ordenesActivas: [] });
export let datos = vacio();

const oyentes = new Set();
let cortar = [];

export function alCambiarDatos(oyente) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

export const refTaller = () => doc(db, 'talleres', datos.id);
export const refColeccion = (...ruta) => collection(db, 'talleres', datos.id, ...ruta);
export const refDoc = (...ruta) => doc(db, 'talleres', datos.id, ...ruta);

/** Los documentos de una consulta, sin los eliminados: nada se borra de la base, solo se marca. */
export const vigentes = (foto) => foto.docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => !d.eliminado);
export const eliminado = () => ({ eliminado: Timestamp.now() });

/** Abre el taller de la cuenta (lo crea la primera vez) y espera la primera carga de datos. */
export async function abrirTaller(usuario) {
  cerrarTaller();
  const consulta = query(collection(db, 'talleres'), where('duenioUid', '==', usuario.uid), limit(1));
  const encontrados = await getDocs(consulta);
  if (encontrados.empty) {
    // Sin conexión no se sabe si el taller existe: crearlo podría pisar el verdadero.
    if (encontrados.metadata.fromCache) throw new Error('sin-conexion');
    await setDoc(doc(db, 'talleres', usuario.uid), {
      duenioUid: usuario.uid,
      nombre: 'CFK Taller Mecánico',
      telefono: '',
      direccion: '',
      plazoGarantiaDias: 30,
      intervaloAceiteKm: 10000,
      entregasAviso: 4,
      contadorOrdenes: 0,
      frecuenciaCopia: 'semanal',
    });
  }
  datos.id = encontrados.docs[0]?.id ?? usuario.uid;

  const porId = (foto) => new Map(vigentes(foto).map((d) => [d.id, d]));
  await Promise.all([
    seguir(refTaller(), (foto) => { datos.taller = foto.data(); }),
    seguir(refColeccion('clientes'), (foto) => { datos.clientes = porId(foto); }),
    seguir(refColeccion('autos'), (foto) => { datos.autos = porId(foto); }),
    seguir(query(refColeccion('ordenes'), where('estado', 'in', ESTADOS_ACTIVOS)), (foto) => {
      datos.ordenesActivas = [...porId(foto).values()].sort((a, b) => a.numero - b.numero);
    }),
  ]);
}

export function cerrarTaller() {
  cortar.forEach((c) => c());
  cortar = [];
  datos = vacio();
}

function seguir(referencia, aplicar) {
  return new Promise((listo, fallo) => {
    cortar.push(onSnapshot(referencia, (foto) => {
      aplicar(foto);
      listo();
      oyentes.forEach((o) => o());
    }, fallo));
  });
}

export function guardarTaller(cambios) {
  anotar('Editó los datos del taller');
  return updateDoc(refTaller(), cambios);
}
