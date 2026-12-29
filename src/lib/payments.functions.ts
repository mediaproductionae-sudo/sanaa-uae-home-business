import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createStripeClient, getStripeErrorMessage } from './stripe.server';

const environment = z.enum(['sandbox', 'live']);

type CheckoutOrder = {
  orderId: string; intentId: string; amountMinor: number; createdAt: number;
  lines: { name: string; unitMinor: number; quantity: number }[];
};

export const startCheckout = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({
    items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(99) })).min(1).max(50),
    requestKey: z.string().min(16).max(200),
    environment,
    origin: z.string().url().regex(/^https?:\/\//),
  }).parse(data))
  .handler(async ({ data, context }): Promise<{ clientSecret: string } | { error: string }> => {
    const created = await context.supabase.rpc('sanaa_checkout_create', {
      p_items: data.items, p_environment: data.environment, p_request_key: data.requestKey,
    });
    if (created.error) return { error: created.error.message };
    const order = created.data as unknown as CheckoutOrder;
    try {
      const stripe = createStripeClient(data.environment);
      const userId = context.userId;
      const email = typeof context.claims['email'] === 'string' ? context.claims['email'] : undefined;
      if (!/^[a-zA-Z0-9_-]+$/.test(userId)) throw new Error('Invalid userId');
      const found = await stripe.customers.search({ query: `metadata['userId']:'${userId}'`, limit: 1 });
      let customer = found.data[0]?.id;
      if (!customer && email) {
        const existing = (await stripe.customers.list({ email, limit: 1 })).data[0];
        if (existing) {
          await stripe.customers.update(existing.id, { metadata: { ...existing.metadata, userId } });
          customer = existing.id;
        }
      }
      customer ??= (await stripe.customers.create({ ...(email && { email }), metadata: { userId } })).id;
      const metadata = { userId, orderId: order.orderId, intentId: order.intentId };
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        ui_mode: 'embedded_page',
        customer,
        line_items: order.lines.map((line) => ({
          quantity: line.quantity,
          price_data: { currency: 'aed', unit_amount: line.unitMinor, product_data: { name: line.name } },
        })),
        return_url: `${new URL(data.origin).origin}/checkout/return?session_id={CHECKOUT_SESSION_ID}`,
        expires_at: order.createdAt + 45 * 60,
        metadata,
        payment_intent_data: { description: `طلب رزقنا ${order.orderId.slice(0, 8)}`, metadata },
      }, { idempotencyKey: `checkout:${order.intentId}` });
      return { clientSecret: session.client_secret ?? '' };
    } catch (error) {
      console.error('Checkout session failed', error);
      return { error: getStripeErrorMessage(error) };
    }
  });

export const confirmCheckout = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ sessionId: z.string().regex(/^cs_[a-zA-Z0-9_]+$/).max(300), environment }).parse(data))
  .handler(async ({ data, context }) => {
    try {
      const stripe = createStripeClient(data.environment);
      const session = await stripe.checkout.sessions.retrieve(data.sessionId);
      if (session.metadata?.['userId'] !== context.userId) return { state: 'unknown' as const };
      const { settleCheckoutSession } = await import('./payments.server');
      const state = await settleCheckoutSession(session.id, data.environment, `return:${session.id}`, 'checkout.return');
      const orderId = session.metadata['orderId'] ?? '';
      const items = await context.supabase.from('order_items').select('product_id').eq('order_id', orderId);
      return { state, orderId, productIds: (items.data ?? []).map((item) => item.product_id) };
    } catch (error) {
      console.error('Checkout confirmation failed', error);
      return { error: getStripeErrorMessage(error) };
    }
  });

/** Fills card fees the provider had not reported yet. Only a finance administrator passes the statement check. */
export const refreshCardFees = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ environment }).parse(data))
  .handler(async ({ data, context }): Promise<{ updated: number }> => {
    const statement = await context.supabase.rpc('sanaa_settlements', { p_environment: data.environment });
    if (statement.error) throw new Error('finance_read_required');
    const rows = (statement.data as unknown as { rows: { fee: number | null; paymentId: string }[] }).rows;
    const missing = [...new Set(rows.filter((row) => row.fee === null).map((row) => row.paymentId))].slice(0, 20);
    const { recordCardFeeForPayment } = await import('./payments.server');
    let updated = 0;
    for (const paymentId of missing) {
      try {
        await recordCardFeeForPayment(paymentId, data.environment);
        updated += 1;
      } catch (error) {
        console.error('Card fee refresh failed', error);
      }
    }
    return { updated };
  });
