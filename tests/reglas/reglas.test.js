import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let entorno;
const como = (uid) => entorno.authenticatedContext(uid).firestore();
const nadie = () => entorno.unauthenticatedContext().firestore();
const miTaller = (db, uid) => query(collection(db, 'talleres'), where('duenioUid', '==', uid));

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
    // 'exduenio' tiene taller pero ya no está autorizado.
    for (const uid of ['duenio', 'otro', 'nuevo']) await setDoc(doc(db, 'autorizados', uid), {});
    for (const uid of ['duenio', 'exduenio']) {
      await setDoc(doc(db, 'talleres', uid), { duenioUid: uid, nombre: 'CFK' });
      await setDoc(doc(db, 'talleres', uid, 'autos/AB123CD'), { patente: 'AB123CD' });
      await setDoc(doc(db, 'talleres', uid, 'ordenes/o1/pagos/p1'), { monto: 100 });
    }
  });
});

describe('dueño autorizado', () => {
  it('lee y escribe su taller y todo lo que cuelga de él', async () => {
    const db = como('duenio');
    await assertSucceeds(getDoc(doc(db, 'talleres/duenio')));
    await assertSucceeds(updateDoc(doc(db, 'talleres/duenio'), { nombre: 'Otro' }));
    await assertSucceeds(getDocs(collection(db, 'talleres/duenio/autos')));
    await assertSucceeds(setDoc(doc(db, 'talleres/duenio/ordenes/o1/pagos/p2'), { monto: 200 }));
    await assertSucceeds(deleteDoc(doc(db, 'talleres/duenio/ordenes/o1/pagos/p1')));
  });
  it('encuentra su taller, y si es nuevo lo crea', async () => {
    await assertSucceeds(getDocs(miTaller(como('duenio'), 'duenio')));
    await assertSucceeds(getDocs(miTaller(como('nuevo'), 'nuevo')));
    await assertSucceeds(setDoc(doc(como('nuevo'), 'talleres/nuevo'), { duenioUid: 'nuevo' }));
  });
  it('guarda muchos cambios juntos sin chocar con el límite de consultas de las reglas', async () => {
    const db = como('duenio');
    const lote = writeBatch(db);
    for (let i = 0; i < 60; i += 1) lote.set(doc(db, `talleres/duenio/ordenes/o1/items/i${i}`), { precio: i });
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
  it('no ve ni cambia la lista de autorizados', async () => {
    const db = base();
    await assertFails(getDocs(collection(db, 'autorizados')));
    await assertFails(getDoc(doc(db, 'autorizados', uid)));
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
