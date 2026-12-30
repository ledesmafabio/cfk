import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let entorno;
const como = (uid) => entorno.authenticatedContext(uid).firestore();
const nadie = () => entorno.unauthenticatedContext().firestore();
const miTaller = (db, uid) => query(collection(db, 'talleres'), where('duenioUid', '==', uid));

const PAGO = { monto: 100, medio: 'efectivo', nota: '', fecha: Timestamp.now(), numeroEntrega: 1, saldoDespues: 0 };
const ITEM = {
  tipo: 'repuesto', descripcion: 'Filtro', cantidad: 1.5, precio: 100, compradoPor: 'mecanico', costoEnvio: 0,
  estadoRepuesto: null, ticketId: null, presupuestoId: null,
};
const ORDEN = {
  tipo: 'reparacion', numero: 1, estado: 'ingresado', autoId: 'AB123CD', patente: 'AB123CD', descripcionCliente: '',
  observacionesIngreso: '', diagnosticoInicial: '', estimacionDias: null, kmIngreso: null, kmEgreso: null, fechas: {},
  totales: { manoObra: 0, repuestos: 0, total: 0, pagado: 0, saldo: 0 }, estadoCobro: 'pendiente',
};
const TICKET = { proveedorId: null, comercio: 'El Tano', numero: '', fecha: Timestamp.now(), importe: 100, compradoPor: 'mecanico' };
const PRESUPUESTO = { version: 1, total: 100, detalle: [], estado: 'enviado', enviadoEn: Timestamp.now(), respondidoEn: null, canal: 'whatsapp' };
const EVENTO = { estadoAnterior: null, estadoNuevo: 'ingresado', fecha: Timestamp.now(), nota: '' };
const TODO = [
  'clientes/c1', 'autos/AB123CD', 'ordenes/o1', 'ordenes/o1/items/i1', 'ordenes/o1/pagos/p1', 'ordenes/o1/tickets/t1',
  'ordenes/o1/eventos/e1', 'ordenes/o1/presupuestos/pr1',
];
const registro = (uid) => ({
  uid, accion: 'Borró el último pago', orden: 12, error: null, version: 'abc1234', plataforma: 'web', fecha: Timestamp.now(), recibido: serverTimestamp(),
});

beforeAll(async () => {
  entorno = await initializeTestEnvironment({
    projectId: 'demo-taller-cfk', firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => entorno.cleanup());
beforeEach(async () => {
  await entorno.clearFirestore();
  await entorno.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'autorizados/admin'), { admin: true });
    await setDoc(doc(db, 'auditoria/a1'), { uid: 'duenio', accion: 'Abrió la app' });
    // 'exduenio' tiene taller pero ya no está autorizado.
    for (const uid of ['duenio', 'otro', 'nuevo']) await setDoc(doc(db, 'autorizados', uid), {});
    for (const uid of ['duenio', 'exduenio']) {
      await setDoc(doc(db, 'talleres', uid), { duenioUid: uid, nombre: 'CFK' });
      await setDoc(doc(db, 'talleres', uid, 'autos/AB123CD'), { patente: 'AB123CD' });
      await setDoc(doc(db, 'talleres', uid, 'ordenes/o1'), ORDEN);
      await setDoc(doc(db, 'talleres', uid, 'ordenes/o1/items/i1'), ITEM);
      await setDoc(doc(db, 'talleres', uid, 'ordenes/o1/presupuestos/pr1'), PRESUPUESTO);
      await setDoc(doc(db, 'talleres', uid, 'ordenes/o1/eventos/e1'), EVENTO);
      await setDoc(doc(db, 'talleres', uid, 'ordenes/o1/pagos/p1'), PAGO);
    }
  });
});

describe('dueño autorizado', () => {
  it('lee y escribe su taller y todo lo que cuelga de él', async () => {
    const db = como('duenio');
    await assertSucceeds(getDoc(doc(db, 'talleres/duenio')));
    await assertSucceeds(updateDoc(doc(db, 'talleres/duenio'), { nombre: 'Otro' }));
    await assertSucceeds(getDocs(collection(db, 'talleres/duenio/autos')));
    await assertSucceeds(setDoc(doc(db, 'talleres/duenio/ordenes/o1/pagos/p2'), PAGO));
    await assertSucceeds(updateDoc(doc(db, 'talleres/duenio/ordenes/o1/pagos/p1'), { eliminado: Timestamp.now() }));
  });
  it('encuentra su taller, y si es nuevo lo crea', async () => {
    await assertSucceeds(getDocs(miTaller(como('duenio'), 'duenio')));
    await assertSucceeds(getDocs(miTaller(como('nuevo'), 'nuevo')));
    await assertSucceeds(setDoc(doc(como('nuevo'), 'talleres/nuevo'), { duenioUid: 'nuevo' }));
  });
  it('guarda muchos cambios juntos sin chocar con el límite de consultas de las reglas', async () => {
    const db = como('duenio');
    const lote = writeBatch(db);
    for (let i = 0; i < 60; i += 1) lote.set(doc(db, `talleres/duenio/ordenes/o1/items/i${i}`), ITEM);
    await assertSucceeds(lote.commit());
  });
  it('no regala ni borra el taller', async () => {
    const db = como('duenio');
    await assertFails(updateDoc(doc(db, 'talleres/duenio'), { duenioUid: 'otro' }));
    await assertFails(deleteDoc(doc(db, 'talleres/duenio')));
  });
});

describe.each([
  ['otra cuenta autorizada', () => como('otro'), 'otro'],
  ['cuenta sin autorizar', () => como('intruso'), 'intruso'],
  ['sin login', nadie, 'x'],
])('%s', (_, base, uid) => {
  it('no lee ni escribe un taller ajeno', async () => {
    const db = base();
    await assertFails(getDoc(doc(db, 'talleres/duenio')));
    await assertFails(getDocs(collection(db, 'talleres')));
    await assertFails(getDocs(miTaller(db, 'duenio')));
    await assertFails(updateDoc(doc(db, 'talleres/duenio'), { duenioUid: uid }));
    await assertFails(getDoc(doc(db, 'talleres/duenio/autos/AB123CD')));
    await assertFails(getDoc(doc(db, 'talleres/duenio/ordenes/o1/pagos/p1')));
    await assertFails(setDoc(doc(db, 'talleres/duenio/autos/ZZ999ZZ'), { patente: 'ZZ999ZZ' }));
    await assertFails(setDoc(doc(db, 'talleres/t2'), { duenioUid: 'duenio' }));
  });
  it('no ve ni cambia la lista de autorizados ni la auditoría', async () => {
    const db = base();
    await assertFails(getDocs(collection(db, 'autorizados')));
    await assertFails(getDoc(doc(db, 'autorizados/duenio')));
    await assertFails(getDocs(collection(db, 'auditoria')));
    await assertFails(getDoc(doc(db, 'auditoria/a1')));
    await assertFails(setDoc(doc(db, 'autorizados', uid), {}));
    await assertFails(deleteDoc(doc(db, 'autorizados/duenio')));
  });
});

describe('cuentas sin autorizar', () => {
  it('no crean un taller propio', async () => {
    await assertFails(getDocs(miTaller(como('intruso'), 'intruso')));
    await assertFails(setDoc(doc(como('intruso'), 'talleres/intruso'), { duenioUid: 'intruso' }));
  });
  it('al sacarlas de la lista pierden el acceso a su taller', async () => {
    const db = como('exduenio');
    await assertFails(getDocs(miTaller(db, 'exduenio')));
    await assertFails(getDoc(doc(db, 'talleres/exduenio')));
    await assertFails(getDocs(collection(db, 'talleres/exduenio/autos')));
    await assertFails(setDoc(doc(db, 'talleres/exduenio/autos/ZZ999ZZ'), { patente: 'ZZ999ZZ' }));
  });
});

describe('auditoría', () => {
  it('cualquier cuenta autorizada agrega registros propios, pero no los lee, cambia ni borra', async () => {
    const db = como('duenio');
    await assertSucceeds(setDoc(doc(db, 'auditoria/n1'), registro('duenio')));
    await assertFails(setDoc(doc(db, 'auditoria/n2'), registro('otro')));
    await assertFails(setDoc(doc(db, 'auditoria/n2'), { ...registro('duenio'), recibido: Timestamp.fromMillis(0) }));
    await assertFails(setDoc(doc(db, 'auditoria/n2'), { ...registro('duenio'), cliente: 'Marta' }));
    await assertFails(getDoc(doc(db, 'auditoria/a1')));
    await assertFails(updateDoc(doc(db, 'auditoria/a1'), { accion: 'otra' }));
    await assertFails(deleteDoc(doc(db, 'auditoria/a1')));
  });
  it('una cuenta sin autorizar no agrega', async () => {
    await assertFails(setDoc(doc(como('intruso'), 'auditoria/n1'), registro('intruso')));
    await assertFails(setDoc(doc(nadie(), 'auditoria/n1'), registro('x')));
  });
  it('el administrador la lee con los nombres, sin cambiar nada ni ver talleres ajenos', async () => {
    const db = como('admin');
    await assertSucceeds(getDocs(query(collection(db, 'auditoria'), orderBy('recibido', 'desc'), limit(200))));
    await assertSucceeds(getDocs(collection(db, 'autorizados')));
    await assertFails(deleteDoc(doc(db, 'auditoria/a1')));
    await assertFails(setDoc(doc(db, 'autorizados/amigo'), {}));
    await assertFails(getDoc(doc(db, 'talleres/duenio')));
    await assertFails(getDocs(collection(db, 'talleres/duenio/clientes')));
  });
  it('cada cuenta ve solo su propia autorización y no se puede hacer administradora', async () => {
    await assertSucceeds(getDoc(doc(como('duenio'), 'autorizados/duenio')));
    await assertFails(getDoc(doc(como('duenio'), 'autorizados/otro')));
    await assertFails(updateDoc(doc(como('duenio'), 'autorizados/duenio'), { admin: true }));
  });
});

describe('validación de datos', () => {
  const ruta = (r) => doc(como('duenio'), `talleres/duenio/${r}`);
  it.each([
    ['cliente', 'clientes/c1', { nombre: 'Marta', telefonoWhatsApp: '', notas: '' }],
    ['auto', 'autos/ZZ999ZZ', { patente: 'ZZ999ZZ', marca: 'Fiat', modelo: 'Uno', anio: null, kmUltimo: 5 }],
    ['orden', 'ordenes/o2', ORDEN],
    ['ítem', 'ordenes/o1/items/i2', ITEM],
    ['pago', 'ordenes/o1/pagos/p2', PAGO],
    ['ticket', 'ordenes/o1/tickets/t1', TICKET],
    ['presupuesto', 'ordenes/o1/presupuestos/p2', PRESUPUESTO],
    ['evento', 'ordenes/o1/eventos/e2', EVENTO],
  ])('acepta un %s bien cargado', (_, r, datos) => assertSucceeds(setDoc(ruta(r), datos)));
  it.each([
    ['un cliente sin nombre', 'clientes/c1', { nombre: '' }],
    ['un texto enorme', 'clientes/c1', { nombre: 'x'.repeat(501) }],
    ['un auto con otra patente', 'autos/ZZ999ZZ', { patente: 'AB123CD', marca: '', modelo: '' }],
    ['una orden con un estado inventado', 'ordenes/o2', { ...ORDEN, estado: 'rota' }],
    ['kilómetros negativos', 'ordenes/o2', { ...ORDEN, kmIngreso: -1 }],
    ['un precio que no es número', 'ordenes/o1/items/i2', { ...ITEM, precio: '100' }],
    ['un ítem sin cantidad', 'ordenes/o1/items/i2', { ...ITEM, cantidad: 0 }],
    ['un pago negativo', 'ordenes/o1/pagos/p2', { ...PAGO, monto: -100 }],
    ['un pago cambiado', 'ordenes/o1/pagos/p1', { ...PAGO, monto: 1 }],
    ['un ticket sin fecha', 'ordenes/o1/tickets/t1', { ...TICKET, fecha: null }],
    ['un evento cambiado', 'ordenes/o1/eventos/e1', { ...EVENTO, estadoNuevo: 'entregada' }],
    ['un presupuesto con otro total', 'ordenes/o1/presupuestos/pr1', { ...PRESUPUESTO, total: 1 }],
    ['una colección desconocida', 'inventada/x', { a: 1 }],
  ])('rechaza %s', (_, r, datos) => assertFails(setDoc(ruta(r), datos)));
  it('permite los cambios parciales que hace la app', async () => {
    await assertSucceeds(updateDoc(ruta('autos/AB123CD'), { kmUltimo: 100, proximoCambioKm: 10100 }));
    await assertSucceeds(updateDoc(ruta('ordenes/o1'), { estado: 'diagnosticado', diagnosticoInicial: 'Batería' }));
    await assertSucceeds(updateDoc(ruta('ordenes/o1'), { autoId: 'ZZ999ZZ', patente: 'ZZ999ZZ' }));
    await assertSucceeds(updateDoc(ruta('ordenes/o1/items/i1'), { ticketId: 't1' }));
    await assertSucceeds(updateDoc(ruta('ordenes/o1/presupuestos/pr1'), { estado: 'aceptado', respondidoEn: Timestamp.now() }));
    await assertFails(updateDoc(ruta('ordenes/o1'), { numero: 9 }));
  });
  it('nada se borra de la base', async () => {
    await setDoc(ruta('clientes/c1'), { nombre: 'Ana' });
    await setDoc(ruta('ordenes/o1/tickets/t1'), TICKET);
    for (const r of TODO) await assertFails(deleteDoc(ruta(r)));
  });
  it('los ítems, pagos, tickets y autos se marcan como eliminados, y la historia no', async () => {
    await setDoc(ruta('clientes/c1'), { nombre: 'Ana' });
    await setDoc(ruta('ordenes/o1/tickets/t1'), TICKET);
    const marcar = (r, eliminado = Timestamp.now()) => updateDoc(ruta(r), { eliminado });
    await assertFails(marcar('ordenes/o1/pagos/p1', 'ayer'));
    for (const r of ['ordenes/o1/items/i1', 'ordenes/o1/pagos/p1', 'ordenes/o1/tickets/t1', 'autos/AB123CD']) await assertSucceeds(marcar(r));
    for (const r of ['clientes/c1', 'ordenes/o1', 'ordenes/o1/eventos/e1', 'ordenes/o1/presupuestos/pr1']) await assertFails(marcar(r));
    // Un pago eliminado no se recupera, salvo restaurando.
    await assertFails(updateDoc(ruta('ordenes/o1/pagos/p1'), { eliminado: null }));
    await assertFails(marcar('ordenes/o1/pagos/p1'));
  });
  it('la frecuencia de las copias es una de la lista', async () => {
    await assertSucceeds(updateDoc(doc(como('duenio'), 'talleres/duenio'), { frecuenciaCopia: 'diaria' }));
    await assertFails(updateDoc(doc(como('duenio'), 'talleres/duenio'), { frecuenciaCopia: 'siempre' }));
  });
});

describe('restaurar una copia', () => {
  const ruta = (r) => doc(como('duenio'), `talleres/duenio${r}`);
  const HISTORIA = ['/ordenes/o1/eventos/e1', '/ordenes/o1/presupuestos/pr1', '/ordenes/o1/pagos/p1', '/ordenes/o1'];
  it('mientras dura deja corregir y marcar la historia, pero no borrarla', async () => {
    await assertSucceeds(updateDoc(ruta(''), { restaurando: serverTimestamp() }));
    await assertSucceeds(setDoc(ruta('/ordenes/o1/pagos/p1'), { ...PAGO, monto: 5 }));
    await assertSucceeds(setDoc(ruta('/ordenes/o1/eventos/e1'), { ...EVENTO, estadoNuevo: 'consulta' }));
    await assertSucceeds(setDoc(ruta('/ordenes/o1/presupuestos/pr2'), { ...PRESUPUESTO, estado: 'aceptado' }));
    await assertFails(setDoc(ruta('/ordenes/o1/pagos/p1'), { ...PAGO, monto: -5 }));
    await assertSucceeds(updateDoc(ruta(''), { nombre: 'Otro' }));
    for (const r of HISTORIA) {
      await assertFails(deleteDoc(ruta(r)));
      await assertSucceeds(updateDoc(ruta(r), { eliminado: Timestamp.now() }));
    }
    await assertFails(updateDoc(doc(como('otro'), 'talleres/duenio/autos/AB123CD'), { eliminado: Timestamp.now() }));
  });
  it('al terminar vuelve a quedar fija', async () => {
    await assertSucceeds(updateDoc(ruta(''), { restaurando: serverTimestamp() }));
    await assertSucceeds(updateDoc(ruta(''), { restaurando: null }));
    await assertFails(updateDoc(ruta('/ordenes/o1/eventos/e1'), { eliminado: Timestamp.now() }));
    await assertFails(setDoc(ruta('/ordenes/o1/pagos/p1'), { ...PAGO, monto: 5 }));
  });
  it('vence en una hora y no se puede poner otra fecha', async () => {
    await assertFails(updateDoc(ruta(''), { restaurando: Timestamp.fromMillis(Date.now() + 86_400_000) }));
    await entorno.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'talleres/duenio'), { restaurando: Timestamp.fromMillis(Date.now() - 3_700_000) }));
    await assertFails(updateDoc(ruta('/ordenes/o1'), { eliminado: Timestamp.now() }));
  });
  it('arregla un taller y una orden dañados', async () => {
    await entorno.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'talleres/duenio'), { duenioUid: 'duenio', nombre: 5 });
      await setDoc(doc(c.firestore(), 'talleres/duenio/ordenes/o1'), { estado: 5 });
    });
    await assertFails(updateDoc(ruta(''), { restaurando: serverTimestamp() }));
    await assertSucceeds(updateDoc(ruta(''), { nombre: 'CFK', restaurando: serverTimestamp() }));
    await assertSucceeds(setDoc(ruta('/ordenes/o1'), ORDEN));
  });
  it('acepta un lote de 100 cambios', async () => {
    const db = como('duenio');
    await updateDoc(ruta(''), { restaurando: serverTimestamp() });
    const lote = writeBatch(db);
    for (let i = 0; i < 100; i += 1) lote.set(doc(db, `talleres/duenio/ordenes/x${i}`), { ...ORDEN, numero: i });
    await assertSucceeds(lote.commit());
  });
});
