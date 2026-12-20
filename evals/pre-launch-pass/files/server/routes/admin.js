import { Router } from 'express';
import { admin } from '../db.js';

const router = Router();

router.get('/stats', async (req, res) => {
  const [shops, customers, cards] = await Promise.all([
    admin.from('shops').select('*', { count: 'exact', head: true }),
    admin.from('customers').select('*', { count: 'exact', head: true }),
    admin.from('cards').select('*', { count: 'exact', head: true }),
  ]);
  res.json({ shops: shops.count, customers: customers.count, cards: cards.count });
});

router.get('/shops', async (req, res) => {
  const { data } = await admin
    .from('shops')
    .select('id, name, plan, owner_id, created_at')
    .order('created_at', { ascending: false });
  res.json(data);
});

router.post('/shops/:shopId/plan', async (req, res) => {
  const plan = ['free', 'pro'].includes(req.body.plan) ? req.body.plan : 'free';
  await admin.from('shops').update({ plan }).eq('id', req.params.shopId);
  res.json({ ok: true });
});

export default router;
