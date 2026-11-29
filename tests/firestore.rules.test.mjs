// Firestore security rules tests. Run with: npm run test:rules (needs Java for the emulator).
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField, collection, query, where, getDocs, addDoc } from 'firebase/firestore';
import fs from 'fs';

const env = await initializeTestEnvironment({
  projectId: 'demo-nex',
  firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 }
});

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('ok  ', name); }
  catch (e) { fail++; console.log('FAIL', name, e.message.split('\n')[0]); }
}

await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'businesses', 'biz1'), { userId: 'alice', name: 'Alice Shop', bankDetails: { accountNumber: '123' } });
  await setDoc(doc(db, 'businesses', 'biz2'), { userId: 'bob', name: 'Bob Shop' });
  await setDoc(doc(db, 'storefront_visitors', 'vis_1'), { businessId: 'biz1', visitorId: 'vis_1', page: '/store/biz1', device: 'Mobile', lastSeenTimestamp: 1 });
  await setDoc(doc(db, 'founder_donations', 'd1'), { amount: 5, donorName: 'X' });
});

const alice = env.authenticatedContext('alice', { email: 'alice@x.com', email_verified: true }).firestore();
const bob = env.authenticatedContext('bob', { email: 'bob@x.com', email_verified: true }).firestore();
const anon = env.unauthenticatedContext().firestore();
const fakeAdmin = env.authenticatedContext('eve', { email: 'anasnide@gmail.com', email_verified: false }).firestore();
const realAdmin = env.authenticatedContext('anas', { email: 'anasnide@gmail.com', email_verified: true }).firestore();

// Bank details
await t('owner can remove legacy bankDetails from business', () => assertSucceeds(updateDoc(doc(alice, 'businesses', 'biz1'), { bankDetails: deleteField() })));
await t('owner cannot write bankDetails onto business', () => assertFails(updateDoc(doc(alice, 'businesses', 'biz1'), { bankDetails: { accountNumber: '999' } })));
await t('owner can still edit other business fields', () => assertSucceeds(updateDoc(doc(alice, 'businesses', 'biz1'), { name: 'Alice Store' })));
await t('cannot create business with bankDetails', () => assertFails(addDoc(collection(alice, 'businesses'), { userId: 'alice', name: 'n', bankDetails: {} })));
await t('owner reads missing private doc', () => assertSucceeds(getDoc(doc(alice, 'business_private', 'biz1'))));
await t('owner writes private doc', () => assertSucceeds(setDoc(doc(alice, 'business_private', 'biz1'), { businessId: 'biz1', userId: 'alice', bankDetails: { accountNumber: '123' } })));
await t('owner reads private doc', () => assertSucceeds(getDoc(doc(alice, 'business_private', 'biz1'))));
await t('other seller cannot read private doc', () => assertFails(getDoc(doc(bob, 'business_private', 'biz1'))));
await t('anonymous cannot read private doc', () => assertFails(getDoc(doc(anon, 'business_private', 'biz1'))));
await t('other seller cannot write private doc', () => assertFails(setDoc(doc(bob, 'business_private', 'biz1'), { businessId: 'biz1', userId: 'bob', bankDetails: {} })));
await t('extra fields refused in private doc', () => assertFails(setDoc(doc(alice, 'business_private', 'biz1'), { businessId: 'biz1', userId: 'alice', bankDetails: {}, x: 1 })));
await t('verified admin reads private doc', () => assertSucceeds(getDoc(doc(realAdmin, 'business_private', 'biz1'))));
await t('unverified founder email is not admin', () => assertFails(getDoc(doc(fakeAdmin, 'business_private', 'biz1'))));
await t('public can still read business', () => assertSucceeds(getDoc(doc(anon, 'businesses', 'biz1'))));

// AI workforce
await t('owner saves agents', () => assertSucceeds(setDoc(doc(alice, 'ai_workforce', 'biz1'), { businessId: 'biz1', userId: 'alice', agents: [] })));
await t('owner reads agents', () => assertSucceeds(getDoc(doc(alice, 'ai_workforce', 'biz1'))));
await t('other seller cannot read agents', () => assertFails(getDoc(doc(bob, 'ai_workforce', 'biz1'))));
await t('other seller cannot write agents', () => assertFails(setDoc(doc(bob, 'ai_workforce', 'biz1'), { businessId: 'biz1', userId: 'bob', agents: [] })));

// Server-only collections
await t('ai_usage closed to clients', () => assertFails(setDoc(doc(alice, 'ai_usage', 'alice_2026-11-29'), { count: 0 })));
await t('order_counters closed to clients', () => assertFails(getDoc(doc(alice, 'order_counters', 'biz1_2026-11'))));

// Founder fund
await t('pledge without verified ok', () => assertSucceeds(addDoc(collection(anon, 'founder_donations'), { amount: 5, donorName: 'A' })));
await t('pledge cannot self-verify', () => assertFails(addDoc(collection(anon, 'founder_donations'), { amount: 5, donorName: 'A', verified: true })));
await t('admin can mark received', () => assertSucceeds(updateDoc(doc(realAdmin, 'founder_donations', 'd1'), { verified: true })));
await t('non-admin cannot mark received', () => assertFails(updateDoc(doc(alice, 'founder_donations', 'd1'), { verified: true })));

// Visitors
await t('anonymous ping ok', () => assertSucceeds(setDoc(doc(anon, 'storefront_visitors', 'vis_2'), { businessId: 'biz1', visitorId: 'vis_2', page: '/store/biz1', device: 'Desktop', lastSeen: new Date().toISOString(), lastSeenTimestamp: Date.now() })));
await t('ping with wrong visitorId refused', () => assertFails(setDoc(doc(anon, 'storefront_visitors', 'vis_3'), { businessId: 'biz1', visitorId: 'other' })));
await t('ping with huge page refused', () => assertFails(setDoc(doc(anon, 'storefront_visitors', 'vis_4'), { businessId: 'biz1', visitorId: 'vis_4', page: 'x'.repeat(500) })));
await t('owner lists own visitors', () => assertSucceeds(getDocs(query(collection(alice, 'storefront_visitors'), where('businessId', '==', 'biz1')))));
await t('other seller cannot list visitors', () => assertFails(getDocs(query(collection(bob, 'storefront_visitors'), where('businessId', '==', 'biz1')))));
await t('anonymous cannot list visitors', () => assertFails(getDocs(collection(anon, 'storefront_visitors'))));
await t('admin lists all visitors', () => assertSucceeds(getDocs(collection(realAdmin, 'storefront_visitors'))));
await t('visitor can remove own record', () => assertSucceeds(deleteDoc(doc(anon, 'storefront_visitors', 'vis_2'))));

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
