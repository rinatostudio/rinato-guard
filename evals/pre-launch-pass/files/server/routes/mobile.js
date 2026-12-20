import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { admin } from '../db.js';
import { membership } from '../auth.js';

// Used by the counter scanner app (v1). The scanner sends the staff member's token
// in X-Timbro-Token.
const router = Router();

function scannerUser(req) {
  const claims = jwt.decode(req.headers['x-timbro-token'] || '');
  return claims?.sub;
}

router.post('/stamp', async (req, res) => {
  const userId = scannerUser(req);
  if (!userId) return res.status(401).json({ error: 'unauthorized' });

  const { shopId, cardId } = req.body;
  if (!(await membership(userId, shopId))) return res.status(404).json({ error: 'not found' });

  const { data, error } = await admin.rpc('add_stamp', { p_card_id: cardId, p_shop_id: shopId });
  if (error || data === null) return res.status(404).json({ error: 'not found' });
  res.json({ stamps: data });
});

export default router;
