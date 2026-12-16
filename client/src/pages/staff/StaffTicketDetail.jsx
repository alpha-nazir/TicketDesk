// client/src/pages/staff/StaffTicketDetail.jsx  (used by agent and admin)
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../../api/axios';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../components/Badges';

const STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export default function StaffTicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const base = `/${user.role}`;

  const [ticket, setTicket] = useState(null);
  const [history, setHistory] = useState([]);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState('');
  const [internal, setInternal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [agents, setAgents] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const bottomRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [t, m] = await Promise.all([api.get(`/tickets/${id}`), api.get(`/tickets/${id}/messages`)]);
      setTicket(t.data.ticket);
      setHistory(t.data.history);
      setMessages(m.data.messages);
    } catch (err) {
      if (err.response?.status === 404) setNotFound(true);
      else setError('Could not load ticket');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Admin needs the agent list for the assign dropdown
  useEffect(() => {
    if (user.role !== 'admin') return;
    api
      .get('/users', { params: { role: 'agent' } })
      .then((res) => setAgents(res.data.users.filter((a) => a.is_active)))
      .catch(() => {});
  }, [user.role]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const update = async (patch) => {
    setUpdating(true);
    setError('');
    try {
      await api.patch(`/tickets/${id}`, patch);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update ticket');
    } finally {
      setUpdating(false);
    }
  };

  const assign = async (agentId) => {
    if (!agentId) return;
    setAssigning(true);
    setError('');
    try {
      await api.patch(`/tickets/${id}/assign`, { agent_id: agentId });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not assign ticket');
    } finally {
      setAssigning(false);
    }
  };

  const suggestReply = async () => {
    if (reply.trim() && !window.confirm('Replace your current draft with an AI suggestion?')) return;
    setSuggesting(true);
    setError('');
    try {
      const { data } = await api.post('/ai/suggest-reply', { ticket_id: id });
      setInternal(false);
      setReply(data.suggestion);
    } catch (err) {
      setError(err.response?.data?.message || 'AI suggestion failed');
    } finally {
      setSuggesting(false);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setSending(true);
    setError('');
    try {
      await api.post(`/tickets/${id}/messages`, { body: reply.trim(), is_internal: internal });
      setReply('');
      setInternal(false);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send');
    } finally {
      setSending(false);
    }
  };

  if (loading) return <div className="text-gray-500">Loading...</div>;
  if (notFound)
    return (
      <div>
        <p className="text-gray-700 mb-3">Ticket not found (or not assigned to you).</p>
        <Link to={base} className="text-indigo-600">
          Back to tickets
        </Link>
      </div>
    );
  if (!ticket) return <div className="text-red-600">{error}</div>;

  const closed = ticket.status === 'closed';

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      {/* Left: ticket + conversation */}
      <div className="lg:col-span-2 space-y-4">
        <Link to={base} className="text-sm text-indigo-600">
          ← Back to tickets
        </Link>

        <div className="bg-white border rounded-xl shadow-sm p-5">
          <h1 className="text-lg font-semibold">
            <span className="text-gray-400 mr-2">#{ticket.ticket_no}</span>
            {ticket.subject}
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            {ticket.customer_name} ({ticket.customer_email}) · Opened {formatDate(ticket.created_at)}
          </p>
          <p className="mt-4 whitespace-pre-wrap text-gray-800">{ticket.description}</p>
        </div>

        <div className="bg-white border rounded-xl shadow-sm p-5">
          <h2 className="font-semibold mb-4">Conversation</h2>

          {messages.length === 0 ? (
            <p className="text-sm text-gray-500">No messages yet.</p>
          ) : (
            <div className="space-y-3">
              {messages.map((m) => {
                const fromCustomer = m.sender_role === 'customer';
                const style = m.is_internal
                  ? 'bg-yellow-50 border border-yellow-300 text-gray-800'
                  : fromCustomer
                  ? 'bg-gray-100'
                  : 'bg-indigo-600 text-white';
                const meta = m.is_internal
                  ? 'text-yellow-700'
                  : fromCustomer
                  ? 'text-gray-500'
                  : 'text-indigo-100';
                return (
                  <div key={m.id} className={`flex ${fromCustomer ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[85%] rounded-xl px-4 py-2 ${style}`}>
                      <p className={`text-xs mb-1 ${meta}`}>
                        {m.is_internal && <strong>Internal note · </strong>}
                        {m.sender_name} · {formatDate(m.created_at)}
                      </p>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}

          {error && <div className="mt-4 rounded bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}

          {closed ? (
            <p className="mt-4 text-sm text-gray-500">This ticket is closed.</p>
          ) : (
            <form onSubmit={send} className="mt-4">
              <button
                type="button"
                onClick={suggestReply}
                disabled={suggesting}
                className="mb-2 text-sm text-indigo-600 hover:underline disabled:opacity-50"
              >
                {suggesting ? 'Thinking...' : '\u2728 Suggest reply with AI'}
              </button>
              <textarea
                rows={3}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder={internal ? 'Write an internal note (customer cannot see this)...' : 'Write a reply to the customer...'}
                className={`w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 ${
                  internal ? 'bg-yellow-50 focus:ring-yellow-400' : 'focus:ring-indigo-500'
                }`}
              />
              <div className="flex items-center justify-between mt-2">
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                  Internal note
                </label>
                <button
                  disabled={sending || !reply.trim()}
                  className="bg-indigo-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  {sending ? 'Sending...' : internal ? 'Add note' : 'Send reply'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Right: controls + history */}
      <div className="space-y-4">
        <div className="bg-white border rounded-xl shadow-sm p-5 text-sm space-y-4">
          <h2 className="font-semibold">Manage ticket</h2>

          <div>
            <label className="block text-gray-500 mb-1">Status</label>
            <select
              value={ticket.status}
              disabled={updating}
              onChange={(e) => update({ status: e.target.value })}
              className="w-full border rounded-lg px-3 py-2 bg-white capitalize"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-gray-500 mb-1">Priority</label>
            <select
              value={ticket.priority}
              disabled={updating}
              onChange={(e) => update({ priority: e.target.value })}
              className="w-full border rounded-lg px-3 py-2 bg-white capitalize"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">Changing priority resets the SLA due time.</p>
          </div>

          <div className="flex justify-between">
            <span className="text-gray-500">Category</span>
            <span>{ticket.category || '-'}</span>
          </div>
          {user.role === 'admin' ? (
            <div>
              <label className="block text-gray-500 mb-1">Assigned to</label>
              <select
                value={ticket.assigned_to || ''}
                disabled={assigning}
                onChange={(e) => assign(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 bg-white"
              >
                <option value="" disabled>
                  Unassigned
                </option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.active_tickets} active)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex justify-between">
              <span className="text-gray-500">Assigned to</span>
              <span>{ticket.agent_name || 'Unassigned'}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-gray-500">SLA due</span>
            <span
              className={
                ticket.due_at && new Date(ticket.due_at) < new Date() && !['resolved', 'closed'].includes(ticket.status)
                  ? 'text-red-600 font-medium'
                  : ''
              }
            >
              {ticket.due_at ? formatDate(ticket.due_at) : '-'}
            </span>
          </div>
        </div>

        {(ticket.ai_category || ticket.ai_priority) && (
          <div className="bg-white border rounded-xl shadow-sm p-5 text-sm space-y-2">
            <h2 className="font-semibold">AI triage</h2>
            {ticket.ai_category && (
              <div className="flex justify-between">
                <span className="text-gray-500">Suggested category</span>
                <span>{ticket.ai_category}</span>
              </div>
            )}
            {ticket.ai_priority && (
              <div className="flex justify-between">
                <span className="text-gray-500">Suggested priority</span>
                <span className="capitalize">{ticket.ai_priority}</span>
              </div>
            )}
            {ticket.ai_priority && ticket.ai_priority !== ticket.priority && (
              <button
                onClick={() => update({ priority: ticket.ai_priority })}
                disabled={updating}
                className="text-indigo-600 hover:underline disabled:opacity-50"
              >
                Apply suggested priority
              </button>
            )}
          </div>
        )}

        <div className="bg-white border rounded-xl shadow-sm p-5 text-sm">
          <h2 className="font-semibold mb-3">History</h2>
          <ul className="space-y-3">
            {history.map((h, i) => (
              <li key={i} className="border-l-2 border-indigo-200 pl-3">
                <p className="capitalize">
                  {h.action.replace(/_/g, ' ')}
                  {h.new_value && h.action !== 'assigned' && <>: {h.new_value.replace(/_/g, ' ')}</>}
                </p>
                <p className="text-xs text-gray-500">
                  {h.actor || 'System'} · {formatDate(h.created_at)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}