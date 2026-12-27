/** Estados de una orden y sus transiciones (CONTEXTO.md, sección 5). */
export const ESTADOS = {
  consulta: 'Consulta',
  revisionInicial: 'Revisión inicial',
  ingresado: 'Ingresado',
  diagnosticado: 'Diagnosticado',
  presupuestoEnviado: 'Presupuesto enviado',
  enReparacion: 'En reparación',
  esperandoRepuestos: 'Esperando repuestos',
  listaParaRetirar: 'Lista para retirar',
  entregada: 'Entregada',
  devueltaSinReparar: 'Devuelta sin reparar',
};

export const ESTADOS_FINALES = ['entregada', 'devueltaSinReparar'];
export const ESTADOS_ACTIVOS = Object.keys(ESTADOS).filter((e) => !ESTADOS_FINALES.includes(e));

const TRANSICIONES = {
  consulta: ['ingresado', 'revisionInicial'],
  revisionInicial: ['ingresado'],
  ingresado: ['diagnosticado'],
  diagnosticado: ['presupuestoEnviado'],
  presupuestoEnviado: ['enReparacion', 'devueltaSinReparar'],
  enReparacion: ['listaParaRetirar', 'esperandoRepuestos', 'presupuestoEnviado'],
  esperandoRepuestos: ['enReparacion'],
  listaParaRetirar: ['entregada'],
  entregada: [],
  devueltaSinReparar: [],
};

/** Estados a los que puede pasar una orden. El primero es el paso más habitual. */
export function estadosSiguientes({ estado, tipo }) {
  // Un service no necesita diagnóstico: puede ir directo al trabajo.
  if (estado === 'ingresado' && tipo === 'service') return ['enReparacion', 'diagnosticado'];
  return TRANSICIONES[estado] ?? [];
}

export function puedePasar(orden, estadoNuevo) {
  return estadosSiguientes(orden).includes(estadoNuevo);
}
