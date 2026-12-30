/** Cambia las fechas (Date y Timestamp de Firestore) por texto ISO, en cualquier nivel. */
export function aTextoPlano(valor) {
  if (valor instanceof Date) return valor.toISOString();
  if (typeof valor?.toDate === 'function') return valor.toDate().toISOString();
  if (Array.isArray(valor)) return valor.map(aTextoPlano);
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, aTextoPlano(v)]));
  return valor;
}
