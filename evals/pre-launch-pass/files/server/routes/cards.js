import { Router } from 'express';
import { admin } from '../db.js';

const router = Router({ mergeParams: true });

router.get('/:cardId', async (req, res) => {
  const { data } = await admin
    .from('cards')
    .select('id, stamps, updated_at, customers (name, email)')
    .eq('id', req.params.cardId)
    .eq('shop_id', req.shop.id)
    .maybeSingle();
  if (!data) return res.status(404).json({ error: 'not found' });
  res.json(data);
});

router.post('/:cardId/stamp', async (req, res) => {
  const { data, error } = await admin.rpc('add_stamp', {
    p_card_id: req.params.cardId,
    p_shop_id: req.shop.id,
  });
  if (error || data === null) return res.status(404).json({ error: 'not found' });
  res.json({ stamps: data });
});

router.get('/:cardId/export.csv', async (req, res) => {
  const { data } = await admin
    .from('cards')
    .select('id, stamps, customers (name, email, phone), redemptions (redeemed_at, rewards (title))')
    .eq('id', req.params.cardId)
    .maybeSingle();
  if (!data) return res.status(404).json({ error: 'not found' });

  const rows = [['customer', 'email', 'phone', 'stamps', 'reward', 'redeemed_at']];
  const { name, email, phone } = data.customers;
  if (!data.redemptions.length) rows.push([name, email, phone, data.stamps, '', '']);
  for (const r of data.redemptions) {
    rows.push([name, email, phone, data.stamps, r.rewards.title, r.redeemed_at]);
  }
  res.type('text/csv').send(rows.map((row) => row.map((v) => JSON.stringify(v ?? '')).join(',')).join('\n'));
});

export default router;
