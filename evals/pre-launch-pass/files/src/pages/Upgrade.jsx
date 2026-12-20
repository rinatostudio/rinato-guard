import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';

const PLANS = {
  pro: { label: 'Timbro Pro', price: 14900 },
};

export default function Upgrade() {
  const { shopId } = useParams();

  async function upgrade() {
    const { url } = await api('/api/billing/checkout', {
      method: 'POST',
      body: { shopId, plan: 'pro', amount: PLANS.pro.price },
    });
    window.location.href = url;
  }

  return (
    <section>
      <h1>{PLANS.pro.label}</h1>
      <p>€{(PLANS.pro.price / 100).toFixed(2)} per year. Unlimited cards and the assistant.</p>
      <button onClick={upgrade}>Upgrade</button>
    </section>
  );
}
