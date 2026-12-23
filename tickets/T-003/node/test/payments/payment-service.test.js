import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { ErrorCode, EventBus, EventRecorder, FakePaymentGateway, Money, PaymentService } from '../../src/index.js';
import { codeOf } from '../support/test-shop.js';

describe('PaymentService', () => {
  let gateway;
  let events;
  let payments;

  beforeEach(() => {
    const bus = new EventBus();
    events = EventRecorder.attachedTo(bus);
    gateway = new FakePaymentGateway();
    payments = new PaymentService(gateway, bus);
  });

  test('captures through the gateway and emits an event', () => {
    const payment = payments.capture('ORD-1', Money.ofCents(4050));
    assert.equal(payment.paymentId, 'PAY-0001');
    assert.equal(gateway.capturedAmount('PAY-0001').cents, 4050);
    assert.deepEqual(events.ofType('PaymentCaptured'), [
      { type: 'PaymentCaptured', orderId: 'ORD-1', paymentId: 'PAY-0001', amount: Money.ofCents(4050) },
    ]);
  });

  test('refunds part of a payment', () => {
    payments.capture('ORD-1', Money.ofCents(4050));
    const payment = payments.refund('ORD-1', Money.ofCents(1050));
    assert.equal(payment.net.cents, 3000);
    assert.deepEqual(gateway.refunds(), [{ refundId: 'REF-0001', paymentId: 'PAY-0001', amount: Money.ofCents(1050) }]);
    assert.deepEqual(events.ofType('PaymentRefunded'), [
      { type: 'PaymentRefunded', orderId: 'ORD-1', paymentId: 'PAY-0001', refundId: 'REF-0001', amount: Money.ofCents(1050) },
    ]);
  });

  test('refuses to refund more than was paid', () => {
    payments.capture('ORD-1', Money.ofCents(1000));
    payments.refund('ORD-1', Money.ofCents(600));
    assert.equal(codeOf(() => payments.refund('ORD-1', Money.ofCents(401))), ErrorCode.REFUND_EXCEEDS_CAPTURED);
  });

  test('a declined capture records nothing', () => {
    gateway.declineNextCapture();
    assert.equal(codeOf(() => payments.capture('ORD-1', Money.ofCents(1000))), ErrorCode.PAYMENT_DECLINED);
    assert.equal(payments.hasPayment('ORD-1'), false);
    assert.deepEqual(events.all(), []);
  });

  test('a declined refund records nothing', () => {
    payments.capture('ORD-1', Money.ofCents(1000));
    events.clear();
    gateway.declineNextRefund();
    assert.equal(codeOf(() => payments.refund('ORD-1', Money.ofCents(100))), ErrorCode.PAYMENT_DECLINED);
    assert.equal(payments.paymentFor('ORD-1').net.cents, 1000);
    assert.deepEqual(gateway.refunds(), []);
    assert.deepEqual(events.all(), []);
  });

  test('refuses unknown payments', () => {
    assert.equal(codeOf(() => payments.paymentFor('ORD-9')), ErrorCode.PAYMENT_NOT_FOUND);
  });
});
