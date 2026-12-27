/** Importe de un ítem en centavos. El envío es solo de terceros de otra localidad. */
export const importeItem = (item) => Math.round((item.cantidad ?? 1) * item.precio) + (item.costoEnvio ?? 0);

/**
 * Totales de una orden, en centavos (CONTEXTO.md, sección 6, regla 6).
 * Lo que compró el cliente se registra pero no suma.
 */
export function calcularTotales(items, pagos) {
  let manoObra = 0;
  let repuestos = 0;

  for (const item of items) {
    if (item.tipo === 'manoObra' || item.tipo === 'revision') {
      manoObra += importeItem(item);
    } else if (item.compradoPor === 'mecanico') {
      repuestos += importeItem(item);
    }
  }

  const total = manoObra + repuestos;
  const pagado = pagos.reduce((suma, pago) => suma + pago.monto, 0);
  return { manoObra, repuestos, total, pagado, saldo: total - pagado };
}

export function calcularEstadoCobro({ pagado, saldo }) {
  if (pagado === 0) return 'pendiente';
  return saldo <= 0 ? 'saldado' : 'parcial';
}

/** A partir de la entrega de dinero número `entregasAviso + 1` se avisa, pero se deja registrar. */
export function avisarPorEntregas(pagosHechos, entregasAviso) {
  return pagosHechos + 1 > entregasAviso;
}

const CON_TRABAJO_ACORDADO = ['enReparacion', 'esperandoRepuestos', 'listaParaRetirar', 'entregada', 'devueltaSinReparar'];

/** Hay saldo por un trabajo acordado. Un presupuesto sin aceptar todavía no es una deuda. */
export const esDeuda = (orden) => orden.totales.saldo > 0 && CON_TRABAJO_ACORDADO.includes(orden.estado);
