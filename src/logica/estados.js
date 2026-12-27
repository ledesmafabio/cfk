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

export const DESHECHO = 'deshecho';

/**
 * Último cambio de estado que sigue en pie, o null si la orden está como se abrió.
 * `eventos` va del más viejo al más nuevo; uno con nota "deshecho" anula al anterior.
 */
export function cambioParaDeshacer(eventos) {
  const enPie = [];
  for (const evento of eventos) {
    if (evento.nota === DESHECHO) enPie.pop();
    else enPie.push(evento);
  }
  const ultimo = enPie.at(-1);
  return ultimo?.estadoAnterior ? ultimo : null;
}
