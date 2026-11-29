// Unit tests for shared pricing and plan logic. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { effectivePlan, atLimit, PLAN_LIMITS } from '../src/constants/planLimits';
import { deliveryChoices, findDeliveryChoice } from '../src/lib/shipping';
import { storeWhatsAppDigits } from '../src/lib/whatsapp';
import { isSampleReview } from '../src/lib/sampleContent';

test('no subscription means the free plan', () => {
  assert.equal(effectivePlan(undefined), 'free');
  assert.equal(effectivePlan({ planId: 'nonsense', status: 'active' }), 'free');
});

test('active and paid-up cancelled plans keep their limits', () => {
  assert.equal(effectivePlan({ planId: 'growth', status: 'active' }), 'growth');
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();
  assert.equal(effectivePlan({ planId: 'starter', status: 'cancelled', nextBillingDate: future }), 'starter');
  assert.equal(effectivePlan({ planId: 'starter', status: 'cancelled', nextBillingDate: past }), 'free');
  assert.equal(effectivePlan({ planId: 'growth', status: 'suspended' }), 'free');
});

test('limits', () => {
  assert.equal(atLimit(10, PLAN_LIMITS.free.products), true);
  assert.equal(atLimit(9, PLAN_LIMITS.free.products), false);
  assert.equal(atLimit(100000, PLAN_LIMITS.growth.products), false);
});

test('stores without delivery settings charge nothing', () => {
  assert.deepEqual(deliveryChoices(undefined, 50).map(c => [c.id, c.fee]), [['standard', 0]]);
});

test('delivery fees, free-over threshold and pickup', () => {
  const s = { enabled: true, westFee: 8, eastFee: 15, freeOver: 100, pickup: true };
  assert.equal(findDeliveryChoice(s, 50, 'west')?.fee, 8);
  assert.equal(findDeliveryChoice(s, 50, 'east')?.fee, 15);
  assert.equal(findDeliveryChoice(s, 120, 'east')?.fee, 0);
  assert.equal(findDeliveryChoice(s, 50, 'pickup')?.fee, 0);
  assert.equal(findDeliveryChoice({ ...s, pickup: false }, 50, 'pickup'), null);
  assert.equal(findDeliveryChoice(s, 50, 'standard'), null);
  assert.equal(findDeliveryChoice({ enabled: true, westFee: -5 }, 10, 'west')?.fee, 0);
});

test('sample WhatsApp numbers count as unset', () => {
  assert.equal(storeWhatsAppDigits('+60123456789'), '');
  assert.equal(storeWhatsAppDigits(''), '');
  assert.equal(storeWhatsAppDigits('+60 12-987 6543'), '60129876543');
});

test('made-up preset reviews are recognised', () => {
  assert.equal(isSampleReview({ text: 'My skin tone cleared up in just 10 days! Absolutely obsessed with the serum.' }), true);
  assert.equal(isSampleReview({ text: 'Fast delivery, thank you!' }), false);
});
