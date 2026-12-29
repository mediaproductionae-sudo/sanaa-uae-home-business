import { createFileRoute } from '@tanstack/react-router';
import { verifyWebhook, type StripeEnv } from '@/lib/stripe.server';

async function handle(event: { id: string; type: string; data: { object: any } }, env: StripeEnv) {
  const payments = await import('@/lib/payments.server');
  const object = event.data.object;
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await payments.settleCheckoutSession(object.id, env, event.id, event.type);
      break;
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired':
      if (object.metadata?.intentId) {
        await payments.closePayment(object.metadata.intentId, env, event.type.endsWith('expired') ? 'expired' : 'failed');
      }
      break;
    case 'charge.updated':
      await payments.recordCardFee(object.id, env);
      break;
    case 'charge.refunded': {
      const paymentId = typeof object.payment_intent === 'string' ? object.payment_intent : object.payment_intent?.id;
      if (paymentId) await payments.markRefunded(paymentId, env);
      break;
    }
    default:
      console.log('Unhandled payment event:', event.type);
  }
}

// Public on purpose: the provider has no session. Every request must carry a valid signature.
export const Route = createFileRoute('/api/public/payments/webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const env = new URL(request.url).searchParams.get('env');
        if (env !== 'sandbox' && env !== 'live') return Response.json({ received: true, ignored: 'invalid env' });
        let event;
        try {
          event = await verifyWebhook(request, env);
        } catch (error) {
          console.error('Webhook signature rejected:', error);
          return new Response('Invalid signature', { status: 400 });
        }
        try {
          await handle(event, env);
          return Response.json({ received: true });
        } catch (error) {
          console.error('Webhook processing failed:', error);
          return new Response('Processing failed', { status: 500 });
        }
      },
    },
  },
});
