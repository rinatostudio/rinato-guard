import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

export default function Customers() {
  const { shopId } = useParams();
  const [rows, setRows] = useState([]);

  useEffect(() => {
    supabase
      .from('shop_customer_stats')
      .select('*')
      .eq('shop_id', shopId)
      .order('last_visit', { ascending: false })
      .then(({ data }) => setRows(data ?? []));
  }, [shopId]);

  return (
    <table>
      <thead>
        <tr>
          <th>Customer</th>
          <th>Email</th>
          <th>Stamps</th>
          <th>Rewards claimed</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.customer_id}>
            <td>{row.name}</td>
            <td>{row.email}</td>
            <td>{row.stamps}</td>
            <td>{row.rewards_claimed}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
