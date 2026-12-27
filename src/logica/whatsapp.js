import { mostrarPesos } from './dinero.js';
import { mostrarPatente } from './patente.js';
import { importeItem } from './totales.js';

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

/**
 * Mensaje con el presupuesto. No detalla lo que compra el cliente porque no se le cobra.
 * `totalAnterior` es lo ya acordado, solo para un presupuesto adicional.
 */
export function mensajePresupuesto({ clienteNombre, auto, patente, items, total, totalAnterior }) {
  const renglones = items
    .filter((i) => i.compradoPor !== 'cliente')
    .map((i) => {
      const cantidad = (i.cantidad ?? 1) === 1 ? '' : `${String(i.cantidad).replace('.', ',')} x `;
      return `- ${cantidad}${i.descripcion}: ${mostrarPesos(importeItem(i))}`;
    });
  const adicional = totalAnterior !== undefined;
  return [
    `Hola ${clienteNombre}, te paso ${adicional ? 'un presupuesto adicional' : 'el presupuesto'} del ${nombrarVehiculo(auto, patente)}:`,
    '',
    ...renglones,
    '',
    `*Total${adicional ? ' adicional' : ''}: ${mostrarPesos(total)}*`,
    adicional && `Sumado a lo anterior queda en ${mostrarPesos(totalAnterior + total)}.`,
    '',
    '¿Lo hacemos? Avisame y arranco.',
  ].filter((r) => r !== false).join('\n');
}

export function mensajeRecordatorio({ clienteNombre, auto, patente, saldo }) {
  return `Hola ${clienteNombre}, ¿cómo va? Te recuerdo que por el trabajo del ${nombrarVehiculo(auto, patente)} queda un saldo de *${mostrarPesos(saldo)}*. Cuando puedas, avisame. ¡Gracias!`;
}

const nombrarVehiculo = (auto, patente) => [auto, `(${mostrarPatente(patente)})`].filter(Boolean).join(' ');
