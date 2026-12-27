/** Mayúsculas, sin espacios, guiones ni otros signos. Es el id del documento del auto. */
export function normalizarPatente(texto) {
  return String(texto ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const FORMATOS = {
  mercosur: /^([A-Z]{2})(\d{3})([A-Z]{2})$/, // AB123CD
  vieja: /^([A-Z]{3})(\d{3})$/, // ABC123
};

/** 'mercosur', 'vieja' u 'otra' (motos, extranjeras, autos antiguos). */
export function formatoPatente(patente) {
  const p = normalizarPatente(patente);
  return Object.keys(FORMATOS).find((f) => FORMATOS[f].test(p)) ?? 'otra';
}

/** Con espacios para leerla más fácil: AB 123 CD. */
export function mostrarPatente(patente) {
  const p = normalizarPatente(patente);
  const partes = FORMATOS[formatoPatente(p)]?.exec(p);
  return partes ? partes.slice(1).join(' ') : p;
}
