// client/src/pages/customer/NewTicket.jsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';

export default function NewTicket() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ subject: '', description: '', priority: 'medium', category_id: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get('/categories')
      .then((res) => setCategories(res.data.categories))
      .catch(() => {});
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        subject: form.subject,
        description: form.description,
        priority: form.priority,
      };
      if (form.category_id) payload.category_id = Number(form.category_id);

      const { data } = await api.post('/tickets', payload);
      navigate(`/customer/tickets/${data.ticket.id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create ticket');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-semibold mb-4">Create a ticket</h1>

      {error && <div className="mb-4 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}

      <form onSubmit={submit} className="bg-white border rounded-xl shadow-sm p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Subject</label>
          <input
            required
            minLength={3}
            maxLength={200}
            value={form.subject}
            onChange={set('subject')}
            placeholder="Short summary of the problem"
            className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Description</label>
          <textarea
            required
            minLength={5}
            rows={6}
            value={form.description}
            onChange={set('description')}
            placeholder="Explain what happened, steps to reproduce, etc."
            className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Priority</label>
            <select value={form.priority} onChange={set('priority')} className="w-full border rounded-lg px-3 py-2 bg-white">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Category (optional)</label>
            <select value={form.category_id} onChange={set('category_id')} className="w-full border rounded-lg px-3 py-2 bg-white">
              <option value="">Not sure</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            disabled={busy}
            className="bg-indigo-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-60"
          >
            {busy ? 'Submitting...' : 'Submit ticket'}
          </button>
          <button type="button" onClick={() => navigate('/customer')} className="px-5 py-2 border rounded-lg hover:bg-gray-50">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}