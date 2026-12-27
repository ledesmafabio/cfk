/** Km más altos anotados en una orden, o 0 si no tiene. */
export const kmDeOrden = ({ kmIngreso, kmEgreso, service }) => Math.max(kmIngreso ?? 0, kmEgreso ?? 0, service?.km ?? 0);

/**
 * Último km del auto después de guardar una orden. Sube si la orden tiene más km, y solo baja si
 * el valor que tenía el auto había salido de esa misma orden y ahora se corrigió.
 */
export function kmUltimoDelAuto(kmAuto, ordenAntes, ordenDespues) {
  const antes = ordenAntes ? kmDeOrden(ordenAntes) : 0;
  const despues = kmDeOrden(ordenDespues);
  if (!despues) return kmAuto ?? null;
  return !kmAuto || despues > kmAuto || kmAuto === antes ? despues : kmAuto;
}
