// client/src/pages/staff/StaffTickets.jsx  (used by agent and admin)
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { PriorityBadge, StatusBadge, formatDate } from '../../components/Badges';

const STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const EMPTY_FILTERS = { q: '', status: '', priority: '', overdue: '', assigned: '', category_id: '', sort: '' };

export default function StaffTickets() {
  const { user } = useAuth();
  const base = `/${user.role}`;

  const [stats, setStats] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [categories, setCategories] = useState([]);
  const [agents, setAgents] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/tickets/stats/summary')
      .then((res) => setStats(res.data.stats))
      .catch(() => {});
  }, []);

  // Dropdown data for filters
  useEffect(() => {
    api
      .get('/categories')
      .then((res) => setCategories(res.data.categories))
      .catch(() => {});
    if (user.role === 'admin') {
      api
        .get('/users', { params: { role: 'agent' } })
        .then((res) => setAgents(res.data.users))
        .catch(() => {});
    }
  }, [user.role]);

  // Debounce search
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
    const params = { page, limit: 10 };
    Object.entries(filters).forEach(([k, v]) => v && (params[k] = v));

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

  // Clicking a stat card applies that filter
  const applyCard = (patch) => {
    setFilters({ ...filters, status: '', overdue: '', ...patch });
    setPage(1);
  };

  const cards = stats
    ? [
        { label: 'Open', value: stats.open, patch: { status: 'open' }, color: 'text-blue-700' },
        { label: 'In progress', value: stats.in_progress, patch: { status: 'in_progress' }, color: 'text-amber-700' },
        { label: 'Waiting customer', value: stats.waiting_customer, patch: { status: 'waiting_customer' }, color: 'text-purple-700' },
        { label: 'Overdue', value: stats.overdue, patch: { overdue: 'true' }, color: 'text-red-700' },
        { label: 'Resolved', value: stats.resolved, patch: { status: 'resolved' }, color: 'text-green-700' },
      ]
    : [];

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">{user.role === 'admin' ? 'All Tickets' : 'My Assigned Tickets'}</h1>
        <button
          onClick={() => {
            setSearch('');
            setFilters(EMPTY_FILTERS);
            setPage(1);
          }}
          className="text-sm text-indigo-600 hover:underline"
        >
          Clear filters
        </button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
          {cards.map((c) => (
            <button
              key={c.label}
              onClick={() => applyCard(c.patch)}
              className="bg-white border rounded-xl shadow-sm p-4 text-left hover:border-indigo-300"
            >
              <p className="text-xs text-gray-500">{c.label}</p>
              <p className={`text-2xl font-bold ${c.color}`}>{c.value}</p>
            </button>
          ))}
        </div>
      )}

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

      <div className="grid gap-3 sm:grid-cols-3 mb-4">
        <select value={filters.category_id} onChange={setFilter('category_id')} className="border rounded-lg px-3 py-2 bg-white">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        {user.role === 'admin' ? (
          <select value={filters.assigned} onChange={setFilter('assigned')} className="border rounded-lg px-3 py-2 bg-white">
            <option value="">All agents</option>
            <option value="unassigned">Unassigned</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        ) : (
          <div />
        )}

        <select value={filters.sort} onChange={setFilter('sort')} className="border rounded-lg px-3 py-2 bg-white">
          <option value="">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="due">Due soonest</option>
          <option value="priority">Highest priority</option>
        </select>
      </div>

      {filters.overdue === 'true' && (
        <p className="text-sm text-red-600 mb-3">Showing overdue tickets only</p>
      )}
      {error && <div className="mb-4 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}

      <div className="bg-white rounded-xl shadow-sm border divide-y">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : tickets.length === 0 ? (
          <div className="p-8 text-center text-gray-500">No tickets found.</div>
        ) : (
          tickets.map((t) => (
            <Link key={t.id} to={`${base}/tickets/${t.id}`} className="block p-4 hover:bg-gray-50">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">
                    <span className="text-gray-400 mr-2">#{t.ticket_no}</span>
                    {t.subject}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {t.customer_name} · {formatDate(t.created_at)}
                    {t.category && <> · {t.category}</>}
                    {user.role === 'admin' && <> · {t.agent_name ? `Agent: ${t.agent_name}` : 'Unassigned'}</>}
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