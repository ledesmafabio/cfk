/** Fecha de entrega + plazo en días. */
export function calcularGarantiaHasta(fechaEntrega, plazoDias) {
  const hasta = new Date(fechaEntrega);
  hasta.setDate(hasta.getDate() + plazoDias);
  return hasta;
}

export function estaEnGarantia(garantiaHasta, hoy = new Date()) {
  return Boolean(garantiaHasta) && hoy <= garantiaHasta;
}
