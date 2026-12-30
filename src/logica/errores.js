const PROPIOS_DEL_CODIGO = ['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError'];

/**
 * Error → texto para la auditoría, sin datos del taller. Los mensajes de Firebase pueden traer la ruta
 * del documento, con la patente: de esos queda solo el código.
 */
export function describirError(error) {
  const nombre = error?.name ?? 'Error';
  if (error?.code) return String(error.code).slice(0, 100);
  const lugar = /([\w.-]+\.js:\d+:\d+)/.exec(error?.stack ?? '')?.[1];
  const mensaje = PROPIOS_DEL_CODIGO.includes(nombre) && error.message;
  return [nombre, mensaje, lugar].filter(Boolean).join(' · ').slice(0, 300);
}
