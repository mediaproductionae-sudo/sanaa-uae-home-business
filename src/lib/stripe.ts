import { loadStripe, type Stripe } from '@stripe/stripe-js';

type StripeEnv = 'sandbox' | 'live';

const clientToken = import.meta.env['VITE_PAYMENTS_CLIENT_TOKEN'] as string | undefined;

/** Environment from the token prefix; null means payments are not available in this build (never assume live). */
export function paymentsEnvironment(): StripeEnv | null {
  if (clientToken?.startsWith('pk_test_')) return 'sandbox';
  if (clientToken?.startsWith('pk_live_')) return 'live';
  return null;
}

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!paymentsEnvironment()) throw new Error('Payments are not configured for this build.');
  stripePromise ??= loadStripe(clientToken as string);
  return stripePromise;
}
