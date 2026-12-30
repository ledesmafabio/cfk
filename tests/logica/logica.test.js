import { describe, expect, it } from 'vitest';
import { formatoPatente, mostrarPatente, normalizarPatente } from '../../src/logica/patente.js';
import { leerCantidad, leerPesos, mostrarPesos, pesosEditables } from '../../src/logica/dinero.js';
import { avisarPorEntregas, calcularEstadoCobro, calcularTotales, esDeuda } from '../../src/logica/totales.js';
import { cambioParaDeshacer, ESTADOS, ESTADOS_ACTIVOS, estadosSiguientes, puedePasar } from '../../src/logica/estados.js';
import { kmUltimoDelAuto } from '../../src/logica/kilometros.js';
import { calcularGarantiaHasta, estaEnGarantia } from '../../src/logica/garantia.js';
import { correspondeCambioAceite, proponerProximoCambio } from '../../src/logica/service.js';
import { coincide, congelar, hayTrabajoAcordado, itemsPendientes, ultimoPresupuesto } from '../../src/logica/presupuesto.js';
import { enlaceWhatsApp, mensajePresupuesto, mensajeRecordatorio, normalizarTelefono } from '../../src/logica/whatsapp.js';
import { describirError } from '../../src/logica/errores.js';
import { aTextoPlano, leerCopia, sobranCopias, tocaCopia } from '../../src/logica/respaldo.js';
import { contarNuevos, contarTodo, planearRestauracion } from '../../src/logica/restaurar.js';

describe('auditoría', () => {
  it('de los errores de Firebase guarda solo el código, porque el mensaje puede traer la patente', () => {
    const error = Object.assign(new Error('No document to update: talleres/x/autos/AB123CD'), { name: 'FirebaseError', code: 'not-found' });
    expect(describirError(error)).toBe('not-found');
  });
  it('no guarda mensajes desconocidos, y sí los del código con su lugar', () => {
    expect(describirError(new Error('Marta Gómez'))).not.toContain('Marta');
    expect(describirError(new TypeError('x is undefined'))).toMatch(/^TypeError · x is undefined · logica\.test\.js:\d+:\d+$/);
    expect(describirError(undefined)).toBe('Error');
  });
});

describe('copia de seguridad', () => {
  const DIA = 86_400_000;
  it.each([
    ['nunca', undefined, false], ['semanal', undefined, true], [undefined, undefined, true], ['diaria', DIA, true],
    ['diaria', DIA - 3_600_000, true], ['diaria', DIA / 2, false], ['semanal', 6 * DIA, false], ['semanal', 7 * DIA, true],
    ['mensual', 29 * DIA, false], ['mensual', 30 * DIA, true],
  ])('frecuencia %s, hace %s ms: %s', (frecuencia, hace, toca) => {
    expect(tocaCopia(frecuencia, hace && 100 * DIA - hace, 100 * DIA)).toBe(toca);
  });
  it('quedan las últimas 10 de cada tipo, y las viejas que tienen más órdenes que la última', () => {
    const copias = (tipo, cuantas, ordenes) => Array.from({ length: cuantas }, (_, i) => ({ id: `${tipo}${i}`, tipo, ordenes: ordenes(i) }));
    expect(sobranCopias([...copias('automatica', 12, () => 5), ...copias('previa', 3, () => 1)])).toEqual(['automatica10', 'automatica11']);
    expect(sobranCopias(copias('automatica', 12, (i) => (i === 11 ? 8 : 5)))).toEqual(['automatica10']);
  });
  it('pasa las fechas a texto en cualquier nivel', () => {
    const fecha = new Date('2026-12-30T12:00:00Z');
    expect(aTextoPlano({ a: [{ f: { toDate: () => fecha } }], b: fecha, c: null, d: 5 })).toEqual({
      a: [{ f: '2026-12-30T12:00:00.000Z' }], b: '2026-12-30T12:00:00.000Z', c: null, d: 5,
    });
  });
});

describe('patente', () => {
  it.each([['ab 123 cd', 'AB123CD'], ['abc-123', 'ABC123'], [' AB.123/CD ', 'AB123CD'], [null, '']])(
    'normaliza %s', (entrada, esperado) => expect(normalizarPatente(entrada)).toBe(esperado));
  it('reconoce los formatos y los muestra separados', () => {
    expect(formatoPatente('ab123cd')).toBe('mercosur');
    expect(formatoPatente('ABC123')).toBe('vieja');
    expect(formatoPatente('A123BCD')).toBe('otra');
    expect(mostrarPatente('ab123cd')).toBe('AB 123 CD');
    expect(mostrarPatente('A123BCD')).toBe('A123BCD');
  });
});

describe('dinero', () => {
  it.each([['1500', 150000], ['1.500', 150000], ['$ 12.500,50', 1250050], ['0,5', 50], ['1.234.567', 123456700]])(
    'lee %s', (texto, centavos) => expect(leerPesos(texto)).toBe(centavos));
  it.each(['', 'abc', '1.50', '12,345', '-100'])('rechaza "%s"', (t) => expect(leerPesos(t)).toBeNull());
  it('muestra pesos argentinos', () => {
    expect(mostrarPesos(1250050)).toBe('$ 12.500,50');
    expect(mostrarPesos(1250005)).toBe('$ 12.500,05');
    expect(mostrarPesos(1250000)).toBe('$ 12.500');
    expect(mostrarPesos(-50)).toBe('-$ 0,50');
  });
});

describe('totales', () => {
  const items = [
    { tipo: 'manoObra', cantidad: 1, precio: 5000000 },
    { tipo: 'revision', cantidad: 1, precio: 1000000 },
    { tipo: 'repuesto', cantidad: 2, precio: 300000, compradoPor: 'mecanico' },
    { tipo: 'insumo', cantidad: 1.5, precio: 100001, compradoPor: 'mecanico' },
    { tipo: 'tercero', cantidad: 1, precio: 2000000, costoEnvio: 50000, compradoPor: 'mecanico' },
    { tipo: 'repuesto', cantidad: 1, precio: 9999999, compradoPor: 'cliente' },
  ];
  it('suma por tipo, con envío, y no cobra lo que compró el cliente', () => {
    expect(calcularTotales(items, [{ monto: 1000000 }, { monto: 500000 }])).toEqual({
      manoObra: 6000000, repuestos: 2800002, total: 8800002, pagado: 1500000, saldo: 7300002,
    });
  });
  it('calcula el estado de cobro', () => {
    expect(calcularEstadoCobro({ pagado: 0, saldo: 100 })).toBe('pendiente');
    expect(calcularEstadoCobro({ pagado: 40, saldo: 60 })).toBe('parcial');
    expect(calcularEstadoCobro({ pagado: 100, saldo: 0 })).toBe('saldado');
    expect(calcularEstadoCobro({ pagado: 120, saldo: -20 })).toBe('saldado');
  });
  it('avisa recién en la entrega de dinero siguiente al límite', () => {
    expect(avisarPorEntregas(3, 4)).toBe(false);
    expect(avisarPorEntregas(4, 4)).toBe(true);
  });
});

describe('estados', () => {
  // Copiado de CONTEXTO.md, sección 5.
  const validas = {
    consulta: ['revisionInicial', 'ingresado'],
    revisionInicial: ['ingresado'],
    ingresado: ['diagnosticado'],
    diagnosticado: ['presupuestoEnviado'],
    presupuestoEnviado: ['enReparacion', 'devueltaSinReparar'],
    enReparacion: ['esperandoRepuestos', 'presupuestoEnviado', 'listaParaRetirar'],
    esperandoRepuestos: ['enReparacion'],
    listaParaRetirar: ['entregada'],
    entregada: [],
    devueltaSinReparar: [],
  };
  it.each(Object.keys(ESTADOS))('transiciones de %s', (estado) => {
    expect(estadosSiguientes({ estado, tipo: 'reparacion' }).toSorted()).toEqual(validas[estado].toSorted());
  });
  it('solo un service pasa de ingresado a en reparación', () => {
    expect(puedePasar({ estado: 'ingresado', tipo: 'service' }, 'enReparacion')).toBe(true);
    expect(puedePasar({ estado: 'ingresado', tipo: 'reparacion' }, 'enReparacion')).toBe(false);
  });
  it('el tablero deja afuera las órdenes terminadas', () => {
    expect(ESTADOS_ACTIVOS).toHaveLength(8);
    expect(ESTADOS_ACTIVOS).not.toContain('entregada');
  });
});

describe('garantía y service', () => {
  it('la garantía dura los días del plazo', () => {
    const hasta = calcularGarantiaHasta(new Date(2026, 0, 15, 10), 30);
    expect(hasta).toEqual(new Date(2026, 1, 14, 10));
    expect(estaEnGarantia(hasta, new Date(2026, 1, 14, 9))).toBe(true);
    expect(estaEnGarantia(hasta, new Date(2026, 1, 14, 11))).toBe(false);
    expect(estaEnGarantia(null)).toBe(false);
  });
  it('propone y avisa el cambio de aceite', () => {
    expect(proponerProximoCambio(85000, 10000)).toBe(95000);
    expect(correspondeCambioAceite(95000, 95000)).toBe(true);
    expect(correspondeCambioAceite(94999, 95000)).toBe(false);
    expect(correspondeCambioAceite(95000, undefined)).toBe(false);
  });
});

describe('WhatsApp', () => {
  it.each([
    '11 5555-1234', '011 15 5555-1234', '+54 9 11 5555 1234', '5491155551234', '541155551234', '01155551234',
  ])('normaliza %s', (t) => expect(normalizarTelefono(t)).toBe('5491155551234'));
  it.each([['0351 15 555-1234', '5493515551234'], ['02954 15 55-1234', '5492954551234']])(
    'saca el 15 en %s', (t, esperado) => expect(normalizarTelefono(t)).toBe(esperado));
  it.each(['', '5555-1234', '123'])('rechaza "%s"', (t) => expect(normalizarTelefono(t)).toBeNull());
  it('arma el presupuesto y codifica el link', () => {
    const texto = mensajePresupuesto({
      clienteNombre: 'Ana', auto: 'Fiat Cronos', patente: 'AB123CD', total: 8000000,
      items: [
        { descripcion: 'Cambio de pastillas', cantidad: 1, precio: 5000000 },
        { descripcion: 'Discos', cantidad: 2, precio: 1500000, compradoPor: 'mecanico' },
        { descripcion: 'Líquido', cantidad: 1, precio: 100, compradoPor: 'cliente' },
      ],
    });
    expect(texto).toContain('- 2 x Discos: $ 30.000');
    expect(texto).toContain('*Total: $ 80.000*');
    expect(texto).not.toContain('Líquido');
    const url = new URL(enlaceWhatsApp('5491155551234', texto));
    expect(url.pathname).toBe('/5491155551234');
    expect(url.searchParams.get('text')).toBe(texto);
  });
});

describe('cantidades y edición de importes', () => {
  it.each([['1,5', 1.5], ['2', 2], ['0.25', 0.25], ['0', null], ['', null], ['-1', null], ['dos', null]])(
    'cantidad "%s"', (t, esperado) => expect(leerCantidad(t)).toBe(esperado));
  it.each([0, 5, 1250050, 1250000])('un importe se edita sin perder centavos: %i', (c) => expect(leerPesos(pesosEditables(c))).toBe(c));
});

describe('presupuesto', () => {
  const item = (id, extra) => ({ id, tipo: 'manoObra', descripcion: id, cantidad: 1, precio: 100, compradoPor: 'mecanico', ...extra });
  const v1 = { id: 'p1', version: 1, estado: 'aceptado' };
  const v2 = { id: 'p2', version: 2, estado: 'enviado' };

  it('el último es el de mayor versión', () => {
    expect(ultimoPresupuesto([v2, v1])).toBe(v2);
    expect(ultimoPresupuesto([])).toBeNull();
  });
  it('un adicional lleva solo lo que no se aceptó antes', () => {
    const items = [item('a', { presupuestoId: 'p1' }), item('b', { presupuestoId: 'p2' }), item('c')];
    expect(itemsPendientes(items, [v1, v2]).map((i) => i.id)).toEqual(['b', 'c']);
  });
  it('solo se puede seguir tras un rechazo si había algo acordado', () => {
    expect(hayTrabajoAcordado({ tipo: 'reparacion' }, [v2])).toBe(false);
    expect(hayTrabajoAcordado({ tipo: 'reparacion' }, [v1, v2])).toBe(true);
    expect(hayTrabajoAcordado({ tipo: 'service' }, [])).toBe(true);
  });
  it('detecta cambios posteriores al envío, sin importar el orden', () => {
    const detalle = congelar([item('a'), item('b')]);
    expect(coincide(detalle, [item('b', { presupuestoId: 'p2', estadoRepuesto: 'pedido' }), item('a')])).toBe(true);
    expect(coincide(detalle, [item('a')])).toBe(false);
    expect(coincide(detalle, [item('a'), item('b', { precio: 101 })])).toBe(false);
  });
  it('el mensaje adicional aclara cómo queda el total', () => {
    const texto = mensajePresupuesto({ clienteNombre: 'Ana', auto: '', patente: 'ABC123', items: [item('Bomba')], total: 100, totalAnterior: 900 });
    expect(texto).toContain('un presupuesto adicional del (ABC 123)');
    expect(texto).toContain('*Total adicional: $ 1*\nSumado a lo anterior queda en $ 10.');
  });
});

describe('deudas', () => {
  it.each([['entregada', 100, true], ['listaParaRetirar', 100, true], ['devueltaSinReparar', 100, true],
    ['presupuestoEnviado', 100, false], ['diagnosticado', 100, false], ['entregada', 0, false], ['entregada', -50, false]])(
    '%s con saldo %i', (estado, saldo, esperado) => expect(esDeuda({ estado, totales: { saldo } })).toBe(esperado));
  it('el recordatorio dice el auto y el saldo', () => {
    expect(mensajeRecordatorio({ clienteNombre: 'Ana', auto: 'Fiat Cronos', patente: 'AB123CD', saldo: 1250050 }))
      .toContain('del Fiat Cronos (AB 123 CD) queda un saldo de *$ 12.500,50*');
  });
});

describe('deshacer un estado', () => {
  const e = (estadoAnterior, estadoNuevo, nota = '') => ({ estadoAnterior, estadoNuevo, nota });
  const abierta = e(null, 'ingresado');
  const diagnostico = e('ingresado', 'diagnosticado');
  const envio = e('diagnosticado', 'presupuestoEnviado');
  it('no deshace la apertura', () => {
    expect(cambioParaDeshacer([])).toBeNull();
    expect(cambioParaDeshacer([abierta])).toBeNull();
  });
  it('retrocede de a un paso y sigue bien después de rehacer', () => {
    const uno = [abierta, diagnostico, envio];
    expect(cambioParaDeshacer(uno)).toBe(envio);
    const dos = [...uno, e('presupuestoEnviado', 'diagnosticado', 'deshecho')];
    expect(cambioParaDeshacer(dos)).toBe(diagnostico);
    expect(cambioParaDeshacer([...dos, e('diagnosticado', 'ingresado', 'deshecho')])).toBeNull();
    expect(cambioParaDeshacer([...dos, envio])).toBe(envio);
  });
});

describe('último km del auto', () => {
  it.each([
    ['sin km previo', undefined, null, { kmIngreso: 100 }, 100],
    ['sube', 100, null, { kmIngreso: 200 }, 200],
    ['no baja por otra orden', 100, null, { kmIngreso: 50 }, 100],
    ['baja al corregir la misma orden', 850, { kmIngreso: 850 }, { kmIngreso: 85 }, 85],
    ['no baja si el valor era de otra', 900, { kmIngreso: 850 }, { kmIngreso: 85 }, 900],
    ['usa el km de entrega', 100, { kmIngreso: 100 }, { kmIngreso: 100, kmEgreso: 110 }, 110],
    ['al deshacer la entrega vuelve al de ingreso', 110, { kmIngreso: 100, kmEgreso: 110 }, { kmIngreso: 100, kmEgreso: null }, 100],
    ['respeta el registro de service', 120, { kmIngreso: 100, service: { km: 120 } }, { kmIngreso: 90, service: { km: 120 } }, 120],
    ['orden sin km', 100, null, { kmIngreso: null }, 100],
    ['nadie tiene km', undefined, null, {}, null],
  ])('%s', (_, kmAuto, antes, despues, esperado) => expect(kmUltimoDelAuto(kmAuto, antes, despues)).toBe(esperado));
});

describe('restaurar una copia', () => {
  const D = (n) => `2026-12-${String(n).padStart(2, '0')}T12:00:00.000Z`;
  const orden = (id, numero, cambios = {}) => ({
    id, numero, autoId: 'AAA111', estado: 'ingresado', descripcionCliente: 'original', fechas: { ingreso: D(1) }, garantiaHasta: null,
    totales: calcularTotales([], []), estadoCobro: 'pendiente', items: [], pagos: [], presupuestos: [], tickets: [],
    eventos: [{ id: `e-${id}`, estadoAnterior: null, estadoNuevo: 'ingresado', fecha: D(1), nota: '' }], ...cambios,
  });
  const item = (id, precio) => ({ id, tipo: 'manoObra', descripcion: id, cantidad: 1, precio, compradoPor: 'mecanico' });
  const pago = (id, monto, numeroEntrega, dia) => ({ id, monto, numeroEntrega, fecha: D(dia), saldoDespues: 0 });
  const base = (cambios) => ({
    formato: 1, creado: D(10), taller: { nombre: 'CFK', contadorOrdenes: 1, duenioUid: 'u' }, clientes: [{ id: 'c1', nombre: 'Ana' }],
    autos: [{ id: 'AAA111', patente: 'AAA111', kmUltimo: 1000 }], ordenes: [orden('o1', 1)], ...cambios,
  });
  /** Aplica el plan, como hace la app, y devuelve ruta → datos. */
  const aplicar = (copia, actual, modo) => {
    const plan = planearRestauracion(copia, actual, modo);
    return { plan, escrito: Object.fromEntries(plan.escribir.map((e) => [e.ruta.join('/'), e.datos])), borrado: plan.eliminar.map((r) => r.join('/')) };
  };

  it('sin cambios no escribe ni elimina nada', () => {
    for (const modo of ['limpia', 'aditiva']) expect(aplicar(base(), base(), modo).plan).toMatchObject({ escribir: [], eliminar: [] });
  });
  it('en un taller vacío escribe todo', () => {
    const { escrito, borrado } = aplicar(base(), base({ clientes: [], autos: [], ordenes: [], taller: {} }), 'aditiva');
    expect(Object.keys(escrito).sort()).toEqual(['autos/AAA111', 'clientes/c1', 'ordenes/o1', 'ordenes/o1/eventos/e-o1']);
    expect(escrito['ordenes/o1']).not.toHaveProperty('items');
    expect(escrito['clientes/c1']).toEqual({ nombre: 'Ana' });
    expect(borrado).toEqual([]);
  });

  const despues = () => base({
    taller: { nombre: 'Otro', contadorOrdenes: 2, duenioUid: 'u' },
    clientes: [{ id: 'c1', nombre: 'Mal' }, { id: 'c2', nombre: 'Nuevo' }],
    ordenes: [orden('o1', 1, { descripcionCliente: 'mal', items: [item('i1', 500)] }), orden('o2', 2, { kmIngreso: 2000 })],
  });
  it('limpia: vuelve los valores y elimina lo nuevo, con las partes antes que la orden', () => {
    const { plan, escrito, borrado } = aplicar(base(), despues(), 'limpia');
    expect(escrito['clientes/c1'].nombre).toBe('Ana');
    expect(escrito['ordenes/o1'].descripcionCliente).toBe('original');
    expect(borrado).toEqual(['clientes/c2', 'ordenes/o1/items/i1', 'ordenes/o2/eventos/e-o2', 'ordenes/o2']);
    expect(plan.taller).toEqual({ nombre: 'CFK', contadorOrdenes: 2 }); // el número 2 no se repite
  });
  it('aditiva: vuelve los valores, conserva lo nuevo y rehace los totales', () => {
    const { escrito, borrado } = aplicar(base(), despues(), 'aditiva');
    expect(borrado).toEqual([]);
    expect(escrito['clientes/c1'].nombre).toBe('Ana');
    expect(escrito['ordenes/o1']).toMatchObject({ descripcionCliente: 'original', totales: { total: 500, saldo: 500 } });
    expect(escrito).not.toHaveProperty('ordenes/o2');
    expect(escrito['autos/AAA111'].kmUltimo).toBe(2000);
  });
  it('aditiva: una orden que avanzó después de la copia queda como está', () => {
    const avanzada = orden('o1', 1, { estado: 'diagnosticado', descripcionCliente: 'nueva' });
    avanzada.eventos.push({ id: 'e2', estadoAnterior: 'ingresado', estadoNuevo: 'diagnosticado', fecha: D(12), nota: '' });
    expect(aplicar(base(), base({ ordenes: [avanzada] }), 'aditiva').plan.escribir).toEqual([]);
    expect(aplicar(base(), base({ ordenes: [avanzada] }), 'limpia').borrado).toEqual(['ordenes/o1/eventos/e2']);
  });
  it('aditiva: junta los pagos sin repetir el número de entrega', () => {
    const copia = base({ ordenes: [orden('o1', 1, { items: [item('i1', 1000)], pagos: [pago('p1', 100, 1, 2)] })] });
    const actual = base({ ordenes: [orden('o1', 1, { items: [item('i1', 1000)], pagos: [pago('p9', 300, 1, 12)] })] });
    const { escrito } = aplicar(copia, actual, 'aditiva');
    expect([escrito['ordenes/o1/pagos/p1'].numeroEntrega, escrito['ordenes/o1/pagos/p9'].numeroEntrega]).toEqual([1, 2]);
    expect(escrito['ordenes/o1']).toMatchObject({ estadoCobro: 'parcial', totales: { pagado: 400, saldo: 600 } });
  });
  it('lo que ya estaba eliminado no se cuenta, no suma y no se vuelve a marcar', () => {
    const actual = despues();
    actual.clientes[1].eliminado = D(12);
    actual.ordenes[0].items.push({ ...item('i2', 900), eliminado: D(12) });
    expect(aplicar(base(), actual, 'limpia').borrado).not.toContain('clientes/c2');
    expect(aplicar(base(), actual, 'aditiva').escrito['ordenes/o1'].totales.total).toBe(500);
    expect(contarNuevos(base(), actual).clientes).toBe(0);
    expect(contarTodo(actual)).toEqual({ clientes: 1, autos: 1, ordenes: 2 });
  });
  it('recupera documentos que faltan o están dañados en la base', () => {
    const danada = { id: 'o1', estado: 5, items: [], pagos: [{ id: 'p9' }], presupuestos: [], tickets: [], eventos: [] };
    for (const modo of ['limpia', 'aditiva']) {
      const { plan, escrito } = aplicar(base({ ordenes: [orden('o1', 1, { pagos: [pago('p1', 5, 1, 2)] })] }), base({ autos: [], ordenes: [danada], taller: {} }), modo);
      expect(escrito['ordenes/o1']).toMatchObject({ numero: 1, estado: 'ingresado' });
      expect(escrito).toHaveProperty('autos/AAA111');
      expect(escrito).toHaveProperty('ordenes/o1/eventos/e-o1');
      expect(plan.taller.contadorOrdenes).toBe(1);
    }
  });
  it('cuenta lo que se cargó después', () => {
    expect(contarNuevos(base(), despues())).toEqual({ clientes: 1, autos: 0, ordenes: 1 });
  });
  it('reconoce una copia sana y rechaza lo demás', () => {
    expect(leerCopia(JSON.stringify(base()))).toEqual(base());
    const mal = [
      'hola', '[]', '{}', JSON.stringify(base({ formato: 2 })), JSON.stringify(base({ clientes: null })),
      JSON.stringify(base({ clientes: [{ id: 'a/b' }] })), JSON.stringify(base({ clientes: [{ id: 'a' }, { id: 'a' }] })),
      JSON.stringify(base({ ordenes: [orden('o1', 1, { pagos: undefined })] })), JSON.stringify(base({ ordenes: [orden('o1', 1, { garantiaHasta: 'nunca' })] })),
    ];
    mal.forEach((texto) => expect(leerCopia(texto)).toBeNull());
  });
});
