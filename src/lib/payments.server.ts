import { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Json } from '@/integrations/supabase/types';
import { createStripeClient, type StripeEnv } from './stripe.server';
import { cardFeeMinor } from './card-fee';

export type SettleState = 'paid' | 'open' | 'pending' | 'expired' | 'unknown';

async function run(call: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await call;
  if (error) throw new Error(error.message);
}

export const closePayment = (intentId: string, env: StripeEnv, status: 'failed' | 'expired') =>
  run(supabaseAdmin.rpc('sanaa_payment_close', { p_intent: intentId, p_environment: env, p_status: status }));

/** Reads the session from the provider (never trusts the caller) and records it. Safe to repeat. */
export async function settleCheckoutSession(sessionId: string, env: StripeEnv, eventId: string, eventType: string): Promise<SettleState> {
  const stripe = createStripeClient(env);
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['payment_intent.latest_charge.balance_transaction'],
  });
  const { orderId, intentId } = session.metadata ?? {};
  if (!orderId || !intentId) return 'unknown';
  if (session.status === 'expired') {
    await closePayment(intentId, env, 'expired');
    return 'expired';
  }
  if (session.status === 'open') return 'open';
  const payment = session.payment_intent;
  if (session.payment_status !== 'paid' || !payment || typeof payment === 'string') return 'pending';
  const record: Json = {
    intentId, orderId, environment: env, eventId, eventType, paymentId: payment.id,
    amountMinor: session.amount_total, currency: session.currency, feeMinor: cardFeeMinor(payment.latest_charge),
  };
  await run(supabaseAdmin.rpc('sanaa_payment_record', { p: record }));
  return 'paid';
}

export async function recordCardFee(chargeId: string, env: StripeEnv) {
  const stripe = createStripeClient(env);
  const charge = await stripe.charges.retrieve(chargeId, { expand: ['balance_transaction'] });
  const fee = cardFeeMinor(charge);
  const payment = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
  if (fee === null || !payment) return;
  await run(supabaseAdmin.rpc('sanaa_payment_set_fee', { p_payment: payment, p_environment: env, p_fee: fee }));
}

export async function recordCardFeeForPayment(paymentId: string, env: StripeEnv) {
  const stripe = createStripeClient(env);
  const payment = await stripe.paymentIntents.retrieve(paymentId);
  const charge = typeof payment.latest_charge === 'string' ? payment.latest_charge : payment.latest_charge?.id;
  if (charge) await recordCardFee(charge, env);
}

export const markRefunded = (paymentId: string, env: StripeEnv) =>
  run(supabaseAdmin.rpc('sanaa_payment_refunded', { p_payment: paymentId, p_environment: env }));
