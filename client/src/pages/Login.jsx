// client/src/pages/Login.jsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homeFor } from '../routes/ProtectedRoute';
import PasswordInput from '../components/PasswordInput';

const DEMO = [
  { label: 'Customer', email: 'customer@demo.com' },
  { label: 'Agent', email: 'agent@demo.com' },
  { label: 'Admin', email: 'admin@demo.com' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e, creds) => {
    e?.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(creds?.email ?? email, creds?.password ?? password);
      navigate(homeFor(user.role), { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow p-8">
        <h1 className="text-2xl font-bold mb-1">TicketDesk</h1>
        <p className="text-gray-500 mb-6">Sign in to your account</p>

        {error && <div className="mb-4 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}

        <form onSubmit={submit} className="space-y-4">
          <input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <PasswordInput
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            disabled={busy}
            className="w-full bg-indigo-600 text-white rounded-lg py-2 font-medium hover:bg-indigo-700 disabled:opacity-60"
          >
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="mt-6">
          <p className="text-xs text-gray-500 mb-2">Try a demo account (one click):</p>
          <div className="flex gap-2">
            {DEMO.map((d) => (
              <button
                key={d.label}
                type="button"
                disabled={busy}
                onClick={() => submit(null, { email: d.email, password: 'Demo@123' })}
                className="flex-1 border rounded-lg py-2 text-sm hover:bg-gray-50"
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-6 text-sm text-gray-600">
          New customer?{' '}
          <Link to="/register" className="text-indigo-600 font-medium">
            Create account
          </Link>
        </p>
      </div>
    </div>
  );
}