import { Router } from 'express';
import { admin } from '../db.js';
import { requireCustomer } from '../auth.js';

const router = Router();
router.use(requireCustomer);

router.get('/cards', async (req, res) => {
  const { data } = await admin
    .from('cards')
    .select('id, stamps, shops (name, logo_url, stamps_required), customers!inner (email)')
    .eq('customers.email', req.customer.email);
  res.json(data.map(({ customers, ...card }) => card));
});

router.post('/cards/:cardId/redeem', async (req, res) => {
  const { data: card } = await admin
    .from('cards')
    .select('id, shop_id, stamps, customers!inner (email)')
    .eq('id', req.params.cardId)
    .eq('customers.email', req.customer.email)
    .maybeSingle();
  if (!card) return res.status(404).json({ error: 'not found' });

  const { data: reward } = await admin
    .from('rewards')
    .select('id, title, stamps_cost')
    .eq('id', req.body.rewardId)
    .eq('shop_id', card.shop_id)
    .maybeSingle();
  if (!reward) return res.status(404).json({ error: 'not found' });

  if (card.stamps < reward.stamps_cost) {
    return res.status(409).json({ error: 'not enough stamps' });
  }

  await admin.from('redemptions').insert({ card_id: card.id, reward_id: reward.id });
  await admin
    .from('cards')
    .update({ stamps: card.stamps - reward.stamps_cost, updated_at: new Date().toISOString() })
    .eq('id', card.id);

  res.json({ redeemed: reward.title, stamps: card.stamps - reward.stamps_cost });
});

export default router;
