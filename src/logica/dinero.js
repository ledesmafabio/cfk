const formato = new Intl.NumberFormat('es-AR');

/** 1250050 → "$ 12.500,50" y 1250000 → "$ 12.500". */
export function mostrarPesos(centavos) {
  const abs = Math.abs(centavos);
  const pesos = formato.format(Math.trunc(abs / 100));
  const resto = abs % 100;
  const decimales = resto ? `,${String(resto).padStart(2, '0')}` : '';
  return `${centavos < 0 ? '-' : ''}$ ${pesos}${decimales}`;
}

/**
 * Lo que escribe el mecánico → centavos. El punto separa miles y la coma decimales.
 * Devuelve null si no es un importe válido.
 */
export function leerPesos(texto) {
  const t = String(texto ?? '').replace(/[$\s]/g, '');
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(t)) return null;
  const [enteros, decimales = ''] = t.replace(/\./g, '').split(',');
  return Number(enteros) * 100 + Number(decimales.padEnd(2, '0'));
}
