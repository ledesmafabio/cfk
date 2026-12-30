import { getDocsFromServer } from 'firebase/firestore';
import { aTextoPlano } from '../logica/respaldo.js';
import { anotar } from './auditoria.js';
import { datos, refColeccion } from './taller.js';

const DE_LA_ORDEN = ['items', 'pagos', 'presupuestos', 'tickets', 'eventos'];
const A_LA_VEZ = 10;

const leer = async (...ruta) => (await getDocsFromServer(refColeccion(...ruta))).docs.map((d) => ({ id: d.id, ...d.data() }));

/** Todo lo guardado del taller, leído del servidor, listo para guardar en un archivo. */
export async function armarRespaldo() {
  const [clientes, autos, ordenes] = await Promise.all([leer('clientes'), leer('autos'), leer('ordenes')]);
  for (let i = 0; i < ordenes.length; i += A_LA_VEZ) {
    await Promise.all(ordenes.slice(i, i + A_LA_VEZ).map(async (orden) => {
      const partes = await Promise.all(DE_LA_ORDEN.map((nombre) => leer('ordenes', orden.id, nombre)));
      DE_LA_ORDEN.forEach((nombre, n) => { orden[nombre] = partes[n]; });
    }));
  }
  anotar('Descargó una copia de seguridad');
  return JSON.stringify(aTextoPlano({ formato: 1, creado: new Date(), taller: datos.taller, clientes, autos, ordenes }), null, 1);
}
