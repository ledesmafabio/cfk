/** Km sugeridos para el próximo cambio de aceite; el mecánico los puede corregir. */
export function proponerProximoCambio(km, intervaloAceiteKm) {
  return km + intervaloAceiteKm;
}

export function correspondeCambioAceite(kmIngreso, proximoCambioKm) {
  return Boolean(proximoCambioKm) && Boolean(kmIngreso) && kmIngreso >= proximoCambioKm;
}
