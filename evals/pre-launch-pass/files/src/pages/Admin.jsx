import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { adminClient } from '../lib/adminClient.js';
import { api } from '../lib/api.js';
import { useUser } from '../lib/useUser.js';

export default function Admin() {
  const user = useUser();
  const [stats, setStats] = useState(null);
  const [shops, setShops] = useState([]);

  const isAdmin = Boolean(user?.user_metadata?.is_admin);

  useEffect(() => {
    if (!isAdmin) return;
    api('/api/admin/stats').then(setStats);
    adminClient
      .from('shops')
      .select('id, name, plan, created_at')
      .order('created_at', { ascending: false })
      .then(({ data }) => setShops(data ?? []));
  }, [isAdmin]);

  if (user === undefined) return null;
  if (!isAdmin) return <Navigate to="/login" replace />;

  async function setPlan(shopId, plan) {
    await api(`/api/admin/shops/${shopId}/plan`, { method: 'POST', body: { plan } });
    setShops((list) => list.map((s) => (s.id === shopId ? { ...s, plan } : s)));
  }

  return (
    <section>
      <h1>Timbro admin</h1>
      {stats && (
        <p>
          {stats.shops} shops · {stats.customers} customers · {stats.cards} cards
        </p>
      )}
      <ul>
        {shops.map((shop) => (
          <li key={shop.id}>
            {shop.name} ({shop.plan}){' '}
            <button onClick={() => setPlan(shop.id, shop.plan === 'pro' ? 'free' : 'pro')}>Toggle plan</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
