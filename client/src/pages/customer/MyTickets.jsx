// client/src/pages/customer/MyTickets.jsx
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { PriorityBadge, StatusBadge, formatDate } from '../../components/Badges';

const STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export default function MyTickets() {
  const [tickets, setTickets] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [filters, setFilters] = useState({ q: '', status: '', priority: '' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Debounce the search box
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => ({ ...f, q: search }));
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = { page, limit: 8 };
    if (filters.q) params.q = filters.q;
    if (filters.status) params.status = filters.status;
    if (filters.priority) params.priority = filters.priority;

    api
      .get('/tickets', { params })
      .then((res) => {
        if (cancelled) return;
        setTickets(res.data.tickets);
        setMeta({ page: res.data.page, totalPages: res.data.totalPages, total: res.data.total });
      })
      .catch(() => !cancelled && setError('Could not load tickets'))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [filters, page]);

  const setFilter = (k) => (e) => {
    setFilters({ ...filters, [k]: e.target.value });
    setPage(1);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">My Tickets</h1>
        <Link to="/customer/new" className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700">
          + New Ticket
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 mb-4">
        <input
          placeholder="Search tickets..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <select value={filters.status} onChange={setFilter('status')} className="border rounded-lg px-3 py-2 bg-white">
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <select value={filters.priority} onChange={setFilter('priority')} className="border rounded-lg px-3 py-2 bg-white">
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {error && <div className="mb-4 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}

      <div className="bg-white rounded-xl shadow-sm border divide-y">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : tickets.length === 0 ? (
          <div className="p-8 text-center text-gray-500">No tickets found.</div>
        ) : (
          tickets.map((t) => (
            <Link key={t.id} to={`/customer/tickets/${t.id}`} className="block p-4 hover:bg-gray-50">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">
                    <span className="text-gray-400 mr-2">#{t.ticket_no}</span>
                    {t.subject}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {formatDate(t.created_at)}
                    {t.category && <> · {t.category}</>}
                    {t.agent_name && <> · Agent: {t.agent_name}</>}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <StatusBadge status={t.status} />
                  <PriorityBadge priority={t.priority} />
                  {t.is_overdue && <span className="text-xs text-red-600 font-medium">Overdue</span>}
                </div>
              </div>
            </Link>
          ))
        )}
      </div>

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 text-sm">
          <span className="text-gray-500">{meta.total} tickets</span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 border rounded-lg bg-white disabled:opacity-40"
            >
              Prev
            </button>
            <span>
              {meta.page} / {meta.totalPages}
            </span>
            <button
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 border rounded-lg bg-white disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}