import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let entorno;
const como = (uid) => entorno.authenticatedContext(uid).firestore();
const nadie = () => entorno.unauthenticatedContext().firestore();

beforeAll(async () => {
  entorno = await initializeTestEnvironment({
    projectId: 'demo-taller-cfk', firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => entorno.cleanup());
beforeEach(async () => {
  await entorno.clearFirestore();
  await entorno.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'talleres/t1'), { duenioUid: 'duenio', nombre: 'CFK' });
    await setDoc(doc(c.firestore(), 'talleres/t1/autos/AB123CD'), { patente: 'AB123CD' });
    await setDoc(doc(c.firestore(), 'talleres/t1/ordenes/o1/pagos/p1'), { monto: 100 });
  });
});

describe('dueño', () => {
  it('lee y escribe su taller y todo lo que cuelga de él', async () => {
    const db = como('duenio');
    await assertSucceeds(getDoc(doc(db, 'talleres/t1')));
    await assertSucceeds(updateDoc(doc(db, 'talleres/t1'), { nombre: 'Otro' }));
    await assertSucceeds(getDocs(collection(db, 'talleres/t1/autos')));
    await assertSucceeds(setDoc(doc(db, 'talleres/t1/ordenes/o1/pagos/p2'), { monto: 200 }));
  });
  it('encuentra su taller por duenioUid, y si es nuevo lo crea', async () => {
    const buscar = (uid) => query(collection(como(uid), 'talleres'), where('duenioUid', '==', uid));
    await assertSucceeds(getDocs(buscar('duenio')));
    await assertSucceeds(getDocs(buscar('nuevo')));
    await assertSucceeds(setDoc(doc(como('nuevo'), 'talleres/nuevo'), { duenioUid: 'nuevo' }));
  });
});

describe.each([['otra cuenta', () => como('intruso')], ['sin login', nadie]])('%s', (_, base) => {
  it('no lee ni escribe nada', async () => {
    const db = base();
    await assertFails(getDoc(doc(db, 'talleres/t1')));
    await assertFails(getDocs(collection(db, 'talleres')));
    await assertFails(updateDoc(doc(db, 'talleres/t1'), { duenioUid: 'intruso' }));
    await assertFails(getDoc(doc(db, 'talleres/t1/autos/AB123CD')));
    await assertFails(getDoc(doc(db, 'talleres/t1/ordenes/o1/pagos/p1')));
    await assertFails(setDoc(doc(db, 'talleres/t1/autos/ZZ999ZZ'), { patente: 'ZZ999ZZ' }));
    await assertFails(setDoc(doc(db, 'talleres/t2'), { duenioUid: 'duenio' }));
  });
});
