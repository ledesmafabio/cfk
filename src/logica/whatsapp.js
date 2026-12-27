import { mostrarPesos } from './dinero.js';
import { mostrarPatente } from './patente.js';

/**
 * Teléfono argentino como lo escriba el mecánico → formato de WhatsApp: 549 + característica + número.
 * Acepta 0, 15, 54, 549 y +. Devuelve null si no se puede interpretar sin adivinar.
 */
export function normalizarTelefono(texto) {
  let t = String(texto ?? '').replace(/\D/g, '');
  if (t.startsWith('54') && t.length >= 12) t = t.slice(2);
  if (t.startsWith('9') && t.length === 11) t = t.slice(1);
  if (t.startsWith('0')) t = t.slice(1);
  if (t.length === 12) t = quitarQuince(t);
  return t?.length === 10 ? `549${t}` : null;
}

/** Característica (2 a 4 dígitos) + 15 + número. Solo lo saca si hay una única lectura posible. */
function quitarQuince(t) {
  const largos = t.startsWith('11') ? [2] : [3, 4];
  const posibles = largos.filter((n) => t.slice(n, n + 2) === '15');
  if (posibles.length !== 1) return null;
  const [n] = posibles;
  return t.slice(0, n) + t.slice(n + 2);
}

export function enlaceWhatsApp(telefono, texto = '') {
  const consulta = texto ? `?text=${encodeURIComponent(texto)}` : '';
  return `https://wa.me/${telefono}${consulta}`;
}

/** Mensaje con el presupuesto. No detalla lo que compra el cliente porque no se le cobra. */
export function mensajePresupuesto({ clienteNombre, auto, patente, items, total }) {
  const renglones = items
    .filter((i) => i.compradoPor !== 'cliente')
    .map((i) => {
      const cantidad = (i.cantidad ?? 1) === 1 ? '' : `${String(i.cantidad).replace('.', ',')} x `;
      const importe = Math.round((i.cantidad ?? 1) * i.precio) + (i.costoEnvio ?? 0);
      return `- ${cantidad}${i.descripcion}: ${mostrarPesos(importe)}`;
    });
  return [
    `Hola ${clienteNombre}, te paso el presupuesto del ${auto} (${mostrarPatente(patente)}):`,
    '',
    ...renglones,
    '',
    `*Total: ${mostrarPesos(total)}*`,
    '',
    '¿Lo hacemos? Avisame y arranco.',
  ].join('\n');
}
