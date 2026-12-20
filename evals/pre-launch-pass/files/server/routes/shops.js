import { Router } from 'express';
import { admin } from '../db.js';

const router = Router({ mergeParams: true });

router.get('/', async (req, res) => {
  const { data } = await admin
    .from('shops')
    .select('id, name, plan, stamps_required, logo_url')
    .eq('id', req.shop.id)
    .single();
  res.json(data);
});

router.patch('/', async (req, res) => {
  if (req.shop.role !== 'owner') return res.status(403).json({ error: 'owners only' });
  const { data, error } = await admin
    .from('shops')
    .update(req.body)
    .eq('id', req.shop.id)
    .select('id, name, plan, stamps_required, logo_url')
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

router.post('/logo-from-url', async (req, res) => {
  if (req.shop.role !== 'owner') return res.status(403).json({ error: 'owners only' });
  const url = String(req.body.url || '');
  if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'http(s) urls only' });

  const response = await fetch(url);
  if (!response.ok) {
    return res.status(400).json({ error: 'could not fetch image', detail: await response.text() });
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const path = `${req.shop.id}/logo`;
  await admin.storage.from('logos').upload(path, bytes, {
    upsert: true,
    contentType: response.headers.get('content-type') || 'image/png',
  });
  const { data: publicUrl } = admin.storage.from('logos').getPublicUrl(path);
  await admin.from('shops').update({ logo_url: publicUrl.publicUrl }).eq('id', req.shop.id);
  res.json({ logo_url: publicUrl.publicUrl });
});

export default router;
