import { Router } from 'express';
import Stripe from 'stripe';
import { config } from '../config.js';
import { admin } from '../db.js';
import { membership } from '../auth.js';

const stripe = new Stripe(config.stripeSecretKey);
const router = Router();

router.post('/checkout', async (req, res) => {
  const { shopId, plan, amount } = req.body;
  const member = await membership(req.user.id, shopId);
  if (member?.role !== 'owner') return res.status(404).json({ error: 'not found' });
  if (plan !== 'pro') return res.status(400).json({ error: 'unknown plan' });

  const { data: order } = await admin
    .from('orders')
    .insert({ shop_id: shopId, plan, amount_cents: amount })
    .select('id')
    .single();

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: amount,
          product_data: { name: 'Timbro Pro, one year' },
        },
      },
    ],
    metadata: { order_id: order.id },
    success_url: `${config.appUrl}/upgrade/done`,
    cancel_url: `${config.appUrl}/upgrade`,
  });

  await admin.from('orders').update({ stripe_session_id: session.id }).eq('id', order.id);
  res.json({ url: session.url });
});

export async function stripeWebhook(req, res) {
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      config.stripeWebhookSecret,
    );
  } catch {
    return res.status(400).send('bad signature');
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const { data: order } = await admin
      .from('orders')
      .select('id, shop_id, plan')
      .eq('id', session.metadata.order_id)
      .maybeSingle();
    if (order) {
      await admin.from('orders').update({ status: 'paid' }).eq('id', order.id);
      await admin.from('shops').update({ plan: order.plan }).eq('id', order.shop_id);
    }
  }
  res.json({ received: true });
}

export default router;
