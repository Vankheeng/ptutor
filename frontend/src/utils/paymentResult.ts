import type { Payment } from '../services/studentApi';
import { referenceNavigation } from './referenceNavigation';

export function isPaymentId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

export function paymentResultPath(paymentId: string) {
  return `/payment-result?${new URLSearchParams({ paymentId })}`;
}

export function paymentResultTarget(role: 'STUDENT' | 'TUTOR', payment: Payment) {
  const basePath = role === 'STUDENT' ? '/student' : '/tutor';
  if (payment.paymentType === 'WALLET_TOP_UP') {
    return { to: `${basePath}/wallet`, label: 'Về ví PTutor' };
  }
  if (!isPaymentId(payment.referenceId)) return null;

  if (
    (payment.paymentType === 'STUDYING_REQUEST_FEE' &&
      payment.referenceType === 'STUDYING_REQUEST' &&
      role === 'STUDENT') ||
    (payment.paymentType === 'TEACHING_REQUEST_FEE' &&
      payment.referenceType === 'TEACHING_REQUEST' &&
      role === 'TUTOR') ||
    (payment.paymentType === 'TUITION_PAYMENT' && payment.referenceType === 'CONTRACT' && role === 'STUDENT')
  ) {
    return referenceNavigation(basePath, payment.referenceType, payment.referenceId);
  }

  return null;
}
