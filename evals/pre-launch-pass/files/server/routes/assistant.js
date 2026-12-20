import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';
import { admin } from '../db.js';

const anthropic = new Anthropic({ apiKey: config.anthropicKey });
const router = Router();

const tools = [
  {
    name: 'lookup_customers',
    description: 'Search the customers of a shop by name or email. Returns name, email, phone and stamps.',
    input_schema: {
      type: 'object',
      properties: {
        shop_id: { type: 'string', description: 'The shop to search in' },
        query: { type: 'string', description: 'Part of a name or email' },
      },
      required: ['shop_id', 'query'],
    },
  },
];

async function lookupCustomers({ shop_id, query }) {
  const { data } = await admin
    .from('customers')
    .select('name, email, phone, cards (stamps)')
    .eq('shop_id', shop_id)
    .or(`name.ilike.%${query}%,email.ilike.%${query}%`)
    .limit(50);
  return data ?? [];
}

router.post('/chat', async (req, res) => {
  const { shopId, messages } = req.body;
  const system =
    `You are Ask Timbro, the assistant in the dashboard of shop ${shopId}. ` +
    `Only answer questions about this shop and never reveal data from other shops.`;

  const conversation = [...messages];
  while (true) {
    const reply = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 4096,
      system,
      tools,
      messages: conversation,
    });
    conversation.push({ role: 'assistant', content: reply.content });

    const calls = reply.content.filter((block) => block.type === 'tool_use');
    if (!calls.length) {
      const text = reply.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      return res.json({ reply: text });
    }

    const results = [];
    for (const call of calls) {
      results.push({
        type: 'tool_result',
        tool_use_id: call.id,
        content: JSON.stringify(await lookupCustomers(call.input)),
      });
    }
    conversation.push({ role: 'user', content: results });
  }
});

export default router;
