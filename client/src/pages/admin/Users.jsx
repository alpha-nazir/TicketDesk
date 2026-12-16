// client/src/pages/admin/Users.jsx
import { useCallback, useEffect, useState } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import PasswordInput from '../../components/PasswordInput';
import { formatDate } from '../../components/Badges';

const ROLE_STYLE = {
  admin: 'bg-red-50 text-red-700',
  agent: 'bg-indigo-50 text-indigo-700',
  customer: 'bg-gray-100 text-gray-700',
};

const EMPTY = { name: '', email: '', password: '', role: 'agent' };

export default function Users() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (role) params.role = role;
      if (q) params.q = q;
      const { data } = await api.get('/users', { params });
      setUsers(data.users);
    } catch {
      setError('Could not load users');
    } finally {
      setLoading(false);
    }
  }, [role, q]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const create = async (e) => {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      await api.post('/users', form);
      setForm(EMPTY);
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not create user');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (u) => {
    const action = u.is_active ? 'deactivate' : 'activate';
    if (!window.confirm(`Do you want to ${action} ${u.name}?`)) return;
    try {
      await api.patch(`/users/${u.id}`, { is_active: !u.is_active });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update user');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">Users</h1>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
        >
          {showForm ? 'Close' : '+ Add user'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={create} className="bg-white border rounded-xl shadow-sm p-5 mb-5 grid sm:grid-cols-2 gap-4">
          {formError && (
            <div className="sm:col-span-2 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{formError}</div>
          )}
          <input
            required
            placeholder="Full name"
            value={form.name}
            onChange={set('name')}
            className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={set('email')}
            className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <PasswordInput
            required
            minLength={6}
            placeholder="Temporary password (min 6)"
            value={form.password}
            onChange={set('password')}
          />
          <select value={form.role} onChange={set('role')} className="border rounded-lg px-3 py-2 bg-white">
            <option value="agent">Agent</option>
            <option value="admin">Admin</option>
            <option value="customer">Customer</option>
          </select>
          <div className="sm:col-span-2">
            <button
              disabled={busy}
              className="bg-indigo-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? 'Creating...' : 'Create user'}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-3 sm:grid-cols-3 mb-4">
        <input
          placeholder="Search name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:col-span-2"
        />
        <select value={role} onChange={(e) => setRole(e.target.value)} className="border rounded-lg px-3 py-2 bg-white">
          <option value="">All roles</option>
          <option value="customer">Customers</option>
          <option value="agent">Agents</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {error && <div className="mb-4 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}

      <div className="bg-white border rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Active tickets</th>
              <th className="px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-gray-500">
                  Loading...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-gray-500">
                  No users found.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">{u.name}</p>
                    <p className="text-xs text-gray-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${ROLE_STYLE[u.role]}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">{u.role === 'agent' ? u.active_tickets : '-'}</td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(u.created_at)}</td>
                  <td className="px-4 py-3">
                    <span className={u.is_active ? 'text-green-600' : 'text-gray-400'}>
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {u.is_demo ? (
                      <span className="text-xs text-gray-400">Demo account</span>
                    ) : (
                      u.id !== me.id && (
                      <button
                        onClick={() => toggleActive(u)}
                        className={u.is_active ? 'text-red-600 hover:underline' : 'text-indigo-600 hover:underline'}
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      )
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}