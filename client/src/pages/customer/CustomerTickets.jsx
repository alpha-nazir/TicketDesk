// client/src/pages/customer/CustomerTickets.jsx
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../../components/Badges';

const STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export default function CustomerTickets() {
  const [data, setData] = useState({ tickets: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ q: '', status: '', priority: '' });
  const [search, setSearch] = useState('');

  // Debounce the search box
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => ({ ...f, q: search }));
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setLoading(true);
    setError('');
    const params = { page, limit: 10 };
    Object.entries(filters).forEach(([k, v]) => v && (params[k] = v));

    api
      .get('/tickets', { params })
      .then((res) => setData(res.data))
      .catch(() => setError('Could not load tickets'))
      .finally(() => setLoading(false));
  }, [page, filters]);

  const setFilter = (key) => (e) => {
    setFilters((f) => ({ ...f, [key]: e.target.value }));
    setPage(1);
  };

  return (
    <Layout>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">My Tickets</h1>
        <Link to="/customer/new" className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-indigo-700">
          + New Ticket
        </Link>
      </div>

      <div className="bg-white rounded-xl shadow-sm border p-4 mb-4 flex flex-wrap gap-3">
        <input
          placeholder="Search tickets..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-[200px] border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <select value={filters.status} onChange={setFilter('status')} className="border rounded-lg px-3 py-2 text-sm">
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>
        <select value={filters.priority} onChange={setFilter('priority')} className="border rounded-lg px-3 py-2 text-sm">
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
        {loading ? (
          <p className="p-6 text-gray-500">Loading...</p>
        ) : error ? (
          <p className="p-6 text-red-600">{error}</p>
        ) : data.tickets.length === 0 ? (
          <p className="p-6 text-gray-500">No tickets found.</p>
        ) : (
          <ul className="divide-y">
            {data.tickets.map((t) => (
              <li key={t.id}>
                <Link to={`/customer/tickets/${t.id}`} className="block px-4 py-3 hover:bg-gray-50">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        <span className="text-gray-400 mr-2">#{t.ticket_no}</span>
                        {t.subject}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        {t.category || 'Uncategorized'} · {new Date(t.created_at).toLocaleString()}
                        {t.agent_name && ` · Agent: ${t.agent_name}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {t.is_overdue && <OverdueBadge />}
                      <PriorityBadge priority={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {data.totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 text-sm">
          <span className="text-gray-500">
            Page {data.page} of {data.totalPages} · {data.total} tickets
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="border rounded-lg px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="border rounded-lg px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </Layout>
  );
}